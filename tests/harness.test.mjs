import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { configure, harness, install, project, read, write } from "./helpers.mjs";

function installed(t) {
  const root = project(t);
  assert.equal(install(root).code, 0);
  return root;
}
const node = (code) => ({ argv: [process.execPath, "-e", code] });

test("verify: nothing configured is NOT VERIFIED, never a pass", (t) => {
  const root = installed(t);
  write(root, "package.json", '{"scripts":{"test":"echo \\"Error: no test specified\\" && exit 1","lint":"eslint"}}');
  const result = harness(root, "verify");
  assert.equal(result.code, 2);
  assert.match(result.output, /"lint"/);
  assert.doesNotMatch(result.output, /"test"/);
});

test("verify: runs every check and fails when one fails", (t) => {
  const root = installed(t);
  configure(root, (config) => {
    config.verify = {
      default: ["bad", "good"],
      checks: { bad: node("process.exit(7)"), good: node("console.log('ran good')"), gone: { argv: ["no-such-program-x"] } },
    };
  });
  const all = harness(root, "verify");
  assert.equal(all.code, 1);
  assert.match(all.output, /ran good/);
  assert.match(all.output, /exit code 7/);
  assert.equal(harness(root, "verify", "good").code, 0);
  assert.equal(harness(root, "verify", "gone").code, 1);
  assert.equal(harness(root, "verify", "good", "missing").code, 2);
});

test("verify: refuses to call itself and to leave the project", (t) => {
  const root = installed(t);
  configure(root, (config) => {
    config.verify = {
      default: [],
      checks: {
        loop: { argv: [process.execPath, ".agent-harness/harness.mjs", "verify", "loop"] },
        outside: { ...node(""), cwd: ".." },
      },
    };
  });
  const loop = harness(root, "verify", "loop");
  assert.equal(loop.code, 1);
  assert.match(loop.output, /recursion/);
  assert.equal(harness(root, "verify", "outside").code, 1);
});

test("check: finds broken links and anchors but ignores code", (t) => {
  const root = installed(t);
  write(
    root,
    ".project/a.md",
    "# Über Café\n[ok](#über-café) [ok](b.html#x) [web](https://example.com)\n`[code](nope.md)`\n```\n[code](nope.md)\n```\n",
  );
  write(root, ".project/b.html", '<p id="x"></p><a href="a.md">a</a><!-- <a href="nope"> -->');
  assert.equal(harness(root, "check").code, 0);
  write(root, ".project/a.md", "[x](nope.md)\n[y](b.html#z)\n[z](../../out.md)\n");
  const result = harness(root, "check");
  assert.equal(result.code, 1);
  assert.match(result.output, /a\.md:1: broken link/);
  assert.match(result.output, /a\.md:2: missing anchor/);
  assert.match(result.output, /a\.md:3: link leaves/);
});

test("check: enforces budgets, entrypoints and generated files", (t) => {
  const root = installed(t);
  write(root, ".project/state.md", "x".repeat(8193));
  write(root, "CLAUDE.md", "Read AGENTS.md first.\n");
  write(root, ".codex/agents/developer.toml", "edited");
  const { code, output } = harness(root, "check");
  assert.equal(code, 1);
  assert.match(output, /over the 8192 limit/);
  assert.match(output, /needs a line with @AGENTS\.md/);
  assert.match(output, /developer\.toml: generated file was edited by hand/);
});

test("task: lists open work and blocks on unfinished prerequisites", (t) => {
  const root = installed(t);
  const task = (id, status, depends = "") =>
    write(root, `.project/tasks/${id}.md`, `---\nid: ${id}\ntitle: ${id}\nstatus: ${status}\ndepends: [${depends}]\n---\n`);
  task("A", "review");
  task("B", "todo", "A");
  assert.match(harness(root, "task").output, /B · todo/);
  const blocked = harness(root, "task", "B");
  assert.equal(blocked.code, 1);
  assert.match(blocked.output, /prerequisite A: review/);
  task("A", "done");
  assert.equal(harness(root, "task", "B").code, 0);
  task("C", "finished", "Z");
  const { output } = harness(root, "check");
  assert.match(output, /status must be/);
  assert.match(output, /prerequisite Z does not exist/);
});

test("sync: project skills and roles are added or replace core ones", (t) => {
  const root = installed(t);
  write(root, ".project/skills/deploy/SKILL.md", "---\nname: deploy\ndescription: >\n  Deploy\n  internally\n---\nbody\n");
  const binary = Buffer.from([0, 255, 13, 10, 200]);
  write(root, ".project/skills/deploy/logo.png", binary);
  write(
    root,
    ".project/roles/developer.md",
    '---\nname: developer\ndescription: Project "specific" role\naccess: write\nskills: [deploy]\n---\nC:\\x """ y\n',
  );
  configure(root, (config) => (config.models = { claude: { developer: "sonnet" } }));
  assert.equal(harness(root, "sync").code, 0);
  assert.equal(harness(root, "check").code, 0);
  for (const base of [".claude", ".agents"]) {
    assert.deepEqual(readFileSync(join(root, base, "skills/deploy/logo.png")), binary);
  }
  const claude = read(root, ".claude/agents/developer.md");
  assert.match(claude, /model: "sonnet"/);
  assert.match(claude, /description: "Project \\"specific\\" role"/);
  const codex = read(root, ".codex/agents/developer.toml");
  assert.match(codex, /C:\\\\x ""\\" y/);
  assert.doesNotMatch(codex, /^model/m);
});

test("sync: rejects invalid skills and roles without writing", (t) => {
  const root = installed(t);
  write(root, ".project/skills/pack/skills/inner/SKILL.md", "---\nname: inner\ndescription: x\n---\n");
  assert.match(harness(root, "sync").output, /SKILL\.md must be directly inside/);
  assert.equal(existsSync(join(root, ".claude/skills/pack")), false);
});

test("sync: hand-edited output needs --force and is backed up", (t) => {
  const root = installed(t);
  write(root, ".claude/skills/review/SKILL.md", "mine");
  assert.equal(harness(root, "sync").code, 1);
  assert.equal(read(root, ".claude/skills/review/SKILL.md"), "mine");
  assert.equal(harness(root, "sync", "--force").code, 0);
  assert.match(read(root, ".claude/skills/review/SKILL.md"), /name: review/);
});

test("run-dir ignores itself in git and rejects unsafe names", (t) => {
  const root = installed(t);
  const { code, output } = harness(root, "run-dir", "audit");
  assert.equal(code, 0);
  assert.equal(existsSync(join(root, output.trim())), true);
  assert.equal(read(root, ".cache/agent-runs/.gitignore"), "*\n");
  assert.equal(harness(root, "run-dir", "../x").code, 1);
});

test("unknown commands and options fail", (t) => {
  const root = installed(t);
  assert.equal(harness(root, "deploy").code, 1);
  assert.equal(harness(root, "sync", "--now").code, 1);
  assert.equal(harness(root, "check", "x").code, 1);
});

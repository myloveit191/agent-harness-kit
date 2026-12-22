import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { REPO, configure, harness, install, project, read, shell, write } from "./helpers.mjs";

const posixOnly = { skip: process.platform === "win32" && "needs a POSIX shell or symlinks" };

for (const profile of ["lite", "product"]) {
  test(`installs ${profile} and passes its own check`, (t) => {
    const root = project(t);
    const result = install(root, "--profile", profile);
    assert.equal(result.code, 0, result.output);
    assert.equal(harness(root, "check").code, 0);
    assert.equal(existsSync(join(root, ".project/memory-map.md")), profile === "product");
    assert.equal(JSON.parse(read(root, ".project/harness.json")).profile, profile);
  });
}

test("dry run writes nothing", (t) => {
  const root = project(t);
  assert.equal(install(root, "--dry-run").code, 0);
  assert.deepEqual(readdirSync(root), []);
});

test("existing project files are never overwritten, even with --force", (t) => {
  const root = project(t);
  write(root, "AGENTS.md", "mine\n");
  const result = install(root, "--force");
  assert.equal(result.code, 1);
  assert.match(result.output, /AGENTS\.md: must refer to/);
  assert.equal(read(root, "AGENTS.md"), "mine\n");
});

test("reinstall is a no-op and does not recreate deleted seed files", (t) => {
  const root = project(t);
  install(root);
  write(root, ".project/state.md", "edited\n");
  rmSync(join(root, ".project/tasks/T-001.md"));
  const result = install(root);
  assert.equal(result.code, 0, result.output);
  assert.equal(read(root, ".project/state.md"), "edited\n");
  assert.equal(existsSync(join(root, ".project/tasks/T-001.md")), false);
});

test("a local edit to a core file blocks the upgrade; --force backs it up", (t) => {
  const root = project(t);
  install(root);
  write(root, ".agent-harness/rules.md", "local\n");
  assert.equal(harness(root, "check").code, 1);
  assert.equal(install(root).code, 1);
  assert.equal(read(root, ".agent-harness/rules.md"), "local\n");
  assert.equal(install(root, "--force").code, 0);
  const [stamp] = readdirSync(join(root, ".agent-harness-backup"));
  assert.equal(read(root, `.agent-harness-backup/${stamp}/.agent-harness/rules.md`), "local\n");
});

test("upgrade updates changed files, removes dropped ones, keeps edited ones", (t) => {
  const root = project(t);
  const source = project(t);
  for (const name of ["core", "installer", "profiles", "VERSION"]) {
    cpSync(join(REPO, name), join(source, name), { recursive: true });
  }
  write(source, "core/dropped.md", "x\n");
  write(source, "core/edited.md", "x\n");
  const run = () => shell(process.execPath, [join(source, "installer/install.mjs"), "--target", root, "--yes"]);
  assert.equal(run().code, 0);
  write(root, ".agent-harness/edited.md", "local\n");
  for (const name of ["dropped.md", "edited.md"]) rmSync(join(source, "core", name));
  write(source, "core/rules.md", "# new rules\n");
  write(source, "VERSION", "9.9.9\n");
  const result = run();
  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /→ 9\.9\.9/);
  assert.equal(read(root, ".agent-harness/rules.md"), "# new rules\n");
  assert.equal(existsSync(join(root, ".agent-harness/dropped.md")), false);
  assert.equal(read(root, ".agent-harness/edited.md"), "local\n");
});

test("CRLF checkouts are not reported as modified", (t) => {
  const root = project(t);
  install(root);
  write(root, ".agent-harness/rules.md", read(root, ".agent-harness/rules.md").replace(/\n/g, "\r\n"));
  assert.equal(harness(root, "check").code, 0);
});

test("an unknown .agent-harness folder is refused without writing", (t) => {
  const root = project(t);
  write(root, ".agent-harness/agent-harness.json", "{}");
  const result = install(root, "--force");
  assert.equal(result.code, 1);
  assert.deepEqual(readdirSync(root), [".agent-harness"]);
});

test("refuses to write through a symlink that leaves the project", posixOnly, (t) => {
  const root = project(t);
  const outside = project(t);
  symlinkSync(outside, join(root, ".claude"));
  assert.equal(install(root).code, 1);
  assert.deepEqual(readdirSync(outside), []);
});

test("clients can be limited and later removed", (t) => {
  const root = project(t);
  assert.equal(install(root, "--clients", "claude,codex").code, 0);
  assert.equal(existsSync(join(root, ".agents/agents")), false);
  configure(root, (config) => (config.clients = ["codex"]));
  assert.equal(harness(root, "check").code, 1);
  assert.equal(harness(root, "sync").code, 0);
  assert.equal(existsSync(join(root, ".claude")), false);
  assert.equal(existsSync(join(root, ".agents/skills/review/SKILL.md")), true);
});

test("bad arguments fail with a clear message", (t) => {
  const root = project(t);
  assert.match(install(root, "--profile", "huge").output, /Profile must be/);
  assert.match(install(root, "--clients", "nope").output, /Unsupported client/);
  assert.match(install(root, "--pack").output, /Invalid argument/);
  assert.deepEqual(readdirSync(root), []);
});

test("install.sh works from a checkout and from a piped download", posixOnly, (t) => {
  const local = project(t);
  assert.equal(shell("bash", [join(REPO, "install.sh"), "--target", local, "--yes"]).code, 0);

  const remote = project(t);
  const piped = project(t);
  mkdirSync(join(remote, "archive"), { recursive: true });
  mkdirSync(join(remote, "src"));
  for (const name of ["core", "installer", "profiles", "VERSION"]) {
    cpSync(join(REPO, name), join(remote, "src", name), { recursive: true });
  }
  shell("tar", ["-czf", join(remote, "archive/main.tar.gz"), "-C", remote, "src"]);
  const result = shell("bash", ["-s", "--", "--target", piped, "--yes"], {
    input: read(REPO, "install.sh"),
    env: { ...process.env, AGENT_HARNESS_REPO: `file://${encodeURI(remote)}`, AGENT_HARNESS_REF: "main" },
  });
  assert.equal(result.code, 0, result.output);
  assert.equal(harness(piped, "check").code, 0);
});

test("an upgrade points out hooks only while the project has not chosen", (t) => {
  const root = project(t);
  assert.doesNotMatch(install(root).output, /end-of-turn reminder/);
  configure(root, (config) => delete config.hooks);
  harness(root, "sync");
  assert.match(install(root).output, /"hooks": true/);
  configure(root, (config) => (config.hooks = false));
  assert.doesNotMatch(install(root).output, /end-of-turn reminder/);
});

test("the install scripts and both READMEs name the current version", () => {
  const tag = `v${read(REPO, "VERSION").trim()}`;
  for (const path of ["install.sh", "install.ps1", "README.md", "README.vi.md"]) {
    const versions = read(REPO, path).match(/\bv\d+\.\d+\.\d+(?:-[\w.]+)?/g) ?? [];
    assert.ok(versions.length > 0, `${path} names no version`);
    assert.deepEqual([...new Set(versions)], [tag], path);
  }
});

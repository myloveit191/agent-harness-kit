import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { configure, harness, install, project, read, shell, write } from "./helpers.mjs";

const PASS = [process.execPath, "-e", ""];
const FAIL = [process.execPath, "-e", "process.exit(1)"];

function repository(t, checks = { test: { argv: PASS } }) {
  const root = project(t);
  const git = (...args) => assert.equal(shell("git", args, { cwd: root }).code, 0);
  git("init", "-q");
  assert.equal(install(root).code, 0);
  configure(root, (config) => (config.verify = { default: Object.keys(checks), checks }));
  write(root, "app.js", "1\n");
  git("add", "-A");
  git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "x");
  return root;
}

function hook(root, client, event, input) {
  const result = shell(process.execPath, [join(root, ".agent-harness/harness.mjs"), "hook", client, event], {
    cwd: root,
    input: typeof input === "string" ? input : JSON.stringify(input),
  });
  assert.equal(result.code, 0, result.output);
  return result.output.trim();
}
const claude = (root, event, extra = {}) => hook(root, "claude", event, { session_id: "s", ...extra });
const blocked = (output) => (output ? JSON.parse(output).decision === "block" : false);

test("hook: silent when the turn changed no code, even if old changes are unverified", (t) => {
  const root = repository(t);
  write(root, "app.js", "unverified before the turn\n");
  claude(root, "start");
  write(root, ".project/state.md", "notes\n");
  write(root, "README.md", "docs\n");
  assert.equal(claude(root, "stop"), "");
});

test("hook: reminds once per turn about unverified code", (t) => {
  const root = repository(t);
  claude(root, "start");
  write(root, "new.js", "2\n");
  const output = claude(root, "stop");
  assert.ok(blocked(output));
  assert.match(output, /NOT VERIFIED/);
  assert.equal(claude(root, "stop"), "");
  claude(root, "start");
  assert.equal(claude(root, "stop"), "");
  write(root, "new.js", "3\n");
  assert.ok(blocked(claude(root, "stop")));
});

test("hook: accepts a passing verify of exactly this code, also after a commit", (t) => {
  const root = repository(t);
  claude(root, "start");
  write(root, "app.js", "2\n");
  assert.equal(harness(root, "verify").code, 0);
  shell("git", ["add", "-A"], { cwd: root });
  shell("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "y"], { cwd: root });
  assert.equal(claude(root, "stop"), "");
  claude(root, "start");
  write(root, "app.js", "3\n");
  assert.equal(harness(root, "verify").code, 0);
  write(root, "app.js", "4\n");
  assert.ok(blocked(claude(root, "stop")));
});

test("hook: a failed or partial verify is not enough", (t) => {
  const root = repository(t, { good: { argv: PASS }, bad: { argv: FAIL } });
  claude(root, "start");
  write(root, "app.js", "2\n");
  harness(root, "verify", "good");
  assert.match(claude(root, "stop"), /has not been verified/);
  claude(root, "start");
  write(root, "app.js", "3\n");
  harness(root, "verify");
  assert.match(claude(root, "stop"), /FAILED/);
});

test("hook: weakening the checks invalidates an earlier pass", (t) => {
  const root = repository(t);
  claude(root, "start");
  write(root, "app.js", "2\n");
  harness(root, "verify");
  configure(root, (config) => (config.verify.checks.test.argv = [process.execPath, "-e", "0"]));
  assert.ok(blocked(claude(root, "stop")));
});

test("hook: without configured checks it reminds once per session", (t) => {
  const root = repository(t, {});
  claude(root, "start");
  write(root, "app.js", "2\n");
  assert.match(claude(root, "stop"), /no checks/);
  assert.equal(claude(root, "stop"), "");
  claude(root, "start");
  write(root, "app.js", "3\n");
  assert.equal(claude(root, "stop"), "");
});

test("hook: never traps the agent on bad input, no Git, or a running continuation", (t) => {
  const root = repository(t);
  assert.equal(hook(root, "antigravity", "stop", "not json").includes('"decision"'), false);
  claude(root, "start");
  write(root, "app.js", "2\n");
  assert.equal(claude(root, "stop", { stop_hook_active: true }), "");
  const plain = project(t);
  install(plain);
  claude(plain, "start");
  write(plain, "app.js", "2\n");
  assert.equal(claude(plain, "stop"), "");
});

test("hook: Antigravity protocol, with subagents and aborted turns left alone", (t) => {
  const root = repository(t);
  const call = (event, extra = {}) =>
    JSON.parse(hook(root, "antigravity", event, { conversationId: "c", rootConversationId: "c", ...extra }));
  call("start");
  write(root, "app.js", "2\n");
  call("start");
  assert.deepEqual(call("stop", { terminationReason: "USER_CANCELED" }), {});
  assert.deepEqual(call("stop", { conversationId: "child" }), {});
  assert.equal(call("stop", { terminationReason: "NO_TOOL_CALL", fullyIdle: true }).decision, "continue");
  assert.deepEqual(call("stop", { continuationActive: true }), {});
});

test("hook: the Codex command finds the harness from a subfolder", (t) => {
  const root = repository(t);
  write(root, "deep/er/x.js", "1\n");
  const [{ hooks }] = JSON.parse(read(root, ".codex/hooks.json")).hooks.UserPromptSubmit;
  const input = JSON.stringify({ session_id: "s" });
  const result = shell(hooks[0].command, [], { cwd: join(root, "deep/er"), input, shell: true });
  assert.equal(result.code, 0, result.output);
  assert.ok(readdirSync(join(root, ".cache/agent-harness")).some((name) => name.startsWith("session-")));
});

test("hook: checking the state leaves the Git index and objects alone", (t) => {
  const root = repository(t);
  write(root, "untracked.js", "x\n");
  const snapshot = () =>
    shell("git", ["status", "--porcelain"], { cwd: root }).output + shell("git", ["count-objects"], { cwd: root }).output;
  const before = snapshot();
  claude(root, "start");
  claude(root, "stop");
  assert.equal(snapshot(), before);
});

test("hook settings are merged, kept in sync, and removable", (t) => {
  const root = project(t);
  const mine = { permissions: { allow: ["Bash(ls)"] }, hooks: { Stop: [{ hooks: [{ type: "command", command: "mine" }] }] } };
  write(root, ".claude/settings.json", JSON.stringify(mine));
  assert.equal(install(root).code, 0);
  const merged = JSON.parse(read(root, ".claude/settings.json"));
  assert.deepEqual(merged.permissions, mine.permissions);
  assert.equal(merged.hooks.Stop.length, 2);
  assert.equal(merged.hooks.Stop[0].hooks[0].command, "mine");
  assert.equal(harness(root, "sync").code, 0);
  assert.equal(JSON.parse(read(root, ".claude/settings.json")).hooks.Stop.length, 2);

  configure(root, (config) => (config.hooks = false));
  assert.match(harness(root, "check").output, /hooks do not match/);
  assert.equal(harness(root, "sync").code, 0);
  assert.deepEqual(JSON.parse(read(root, ".claude/settings.json")), mine);
  assert.equal(existsSync(join(root, ".codex/hooks.json")), false);
  assert.equal(existsSync(join(root, ".agents/hooks.json")), false);
});

test("an unreadable client settings file stops the install before any write", (t) => {
  const root = project(t);
  write(root, ".claude/settings.json", "{ // comment\n}");
  const result = install(root);
  assert.equal(result.code, 1);
  assert.match(result.output, /not valid JSON/);
  assert.equal(existsSync(join(root, ".agent-harness")), false);
});

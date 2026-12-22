import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function project(t) {
  const root = mkdtempSync(join(tmpdir(), "agent harness "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function run(program, args, options = {}) {
  const result = spawnSync(program, args, { encoding: "utf8", ...options });
  return { code: result.status, output: `${result.stdout}${result.stderr}` };
}

export const install = (root, ...args) =>
  run(process.execPath, [join(REPO, "installer/install.mjs"), "--target", root, "--yes", ...args]);
export const harness = (root, ...args) =>
  run(process.execPath, [join(root, ".agent-harness/harness.mjs"), ...args], { cwd: root });
export const shell = run;

export function write(root, path, content) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}
export const read = (root, path) => readFileSync(join(root, path), "utf8");
export function configure(root, change) {
  const config = JSON.parse(read(root, ".project/harness.json"));
  change(config);
  write(root, ".project/harness.json", JSON.stringify(config));
}

// Local state under .cache/agent-harness/: what `verify` last proved, and what
// each agent session has already been told. Never committed.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { insideRoot } from "./util.mjs";

const STATE_DIR = ".cache/agent-harness";
const WEEK = 7 * 24 * 60 * 60 * 1000;
// Records and harness files do not change how the application behaves.
const NOT_CODE = [".project/", ".agent-harness/", ".agents/", ".claude/", ".codex/", "*.md"];

function isIgnored(path, patterns) {
  return patterns.some((pattern) => {
    if (pattern.endsWith("/")) return path.startsWith(pattern);
    if (pattern.startsWith("*.")) return path.endsWith(pattern.slice(1));
    return path === pattern;
  });
}

/**
 * Identifies the code in the working tree: tracked and untracked files, without
 * git-ignored ones. Committing does not change it. Returns null when it cannot
 * be determined, for example outside Git. The real index is never touched.
 */
export function fingerprint(root, config) {
  let temporary;
  try {
    temporary = mkdtempSync(join(tmpdir(), "agent-harness-"));
    const git = (args, env = {}) => {
      const result = spawnSync("git", args, {
        cwd: root,
        env: { ...process.env, ...env },
        encoding: "utf8",
        maxBuffer: 256 * 1024 * 1024,
        timeout: 20_000,
      });
      if (result.status !== 0) throw new Error(result.stderr || "git failed");
      return result.stdout;
    };
    const [index, objects] = git(["rev-parse", "--git-path", "index", "--git-path", "objects"])
      .trim()
      .split(/\r?\n/)
      .map((path) => resolve(root, path));
    const env = {
      GIT_INDEX_FILE: join(temporary, "index"),
      GIT_OBJECT_DIRECTORY: join(temporary, "objects"),
      GIT_ALTERNATE_OBJECT_DIRECTORIES: objects,
    };
    mkdirSync(env.GIT_OBJECT_DIRECTORY);
    if (existsSync(index)) {
      copyFileSync(index, env.GIT_INDEX_FILE);
      // Git compares file times with the index time to notice edits made within
      // the same moment. A copy with a newer time would hide them.
      const time = Math.floor(statSync(index).mtimeMs / 1000);
      utimesSync(env.GIT_INDEX_FILE, time, time);
    }
    git(["add", "--all", "--", "."], env);
    const patterns = [...NOT_CODE, ...(config.verify?.ignore ?? [])];
    const files = git(["ls-files", "--stage", "-z"], env)
      .split("\0")
      .filter((line) => line && !isIgnored(line.slice(line.indexOf("\t") + 1), patterns));
    const { default: selected = [], checks = {} } = config.verify ?? {};
    return createHash("sha256").update(JSON.stringify([files, selected, checks])).digest("hex");
  } catch {
    return null;
  } finally {
    if (temporary) rmSync(temporary, { recursive: true, force: true });
  }
}

function read(root, name) {
  try {
    return JSON.parse(readFileSync(join(root, STATE_DIR, name), "utf8"));
  } catch {
    return null;
  }
}

function write(root, name, value) {
  const directory = insideRoot(root, STATE_DIR);
  mkdirSync(directory, { recursive: true });
  if (!existsSync(join(directory, ".gitignore"))) writeFileSync(join(directory, ".gitignore"), "*\n");
  writeFileSync(join(directory, name), `${JSON.stringify(value)}\n`);
}

/** Results are merged only while the code stays the same. */
export function recordVerification(root, code, results) {
  const previous = read(root, "verify.json");
  const known = previous?.code === code ? previous.results : {};
  write(root, "verify.json", { code, results: { ...known, ...results } });
}

/** "passed", "failed" or "missing", for the default checks on exactly this code. */
export function verificationOf(root, code, config) {
  const recorded = read(root, "verify.json");
  if (recorded?.code !== code) return "missing";
  const results = (config.verify?.default ?? []).map((id) => recorded.results[id]);
  if (results.includes(false)) return "failed";
  return results.every((passed) => passed === true) ? "passed" : "missing";
}

const sessionFile = (id) => `session-${createHash("sha256").update(id).digest("hex").slice(0, 24)}.json`;

export const loadSession = (root, id) => read(root, sessionFile(id));

export function saveSession(root, id, session) {
  write(root, sessionFile(id), session);
  const directory = join(root, STATE_DIR);
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (name.startsWith("session-") && Date.now() - statSync(path).mtimeMs > WEEK) rmSync(path, { force: true });
  }
}

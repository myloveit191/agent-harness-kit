// Shared helpers. Node standard library only.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

export const CONFIG_PATH = ".project/harness.json";
export const LOCK_PATH = ".agent-harness/harness.lock.json";
export const CORE_DIR = ".agent-harness";
export const CLIENTS = ["claude", "codex", "antigravity"];

export class HarnessError extends Error {
  constructor(message, exitCode = 1) {
    super(message);
    this.exitCode = exitCode;
  }
}

/**
 * Hash of a string or Buffer. CRLF/LF differences are ignored for text so a
 * Windows checkout is not reported as "modified"; binary content is hashed raw.
 */
export function hashContent(content) {
  const buffer = Buffer.from(content);
  const normalized = buffer.includes(0) ? buffer : buffer.toString("utf8").replace(/\r\n/g, "\n");
  return createHash("sha256").update(normalized).digest("hex");
}

export function readText(path) {
  return readFileSync(path, "utf8");
}

export function readJson(root, path) {
  const absolute = join(root, path);
  if (!existsSync(absolute)) throw new HarnessError(`Cannot find ${path}.`);
  try {
    return JSON.parse(readText(absolute));
  } catch (error) {
    throw new HarnessError(`${path} is not valid JSON: ${error.message}`);
  }
}

/** Files below `directory`, as sorted POSIX paths relative to it. */
export function listFiles(directory) {
  if (!existsSync(directory)) return [];
  const found = [];
  const visit = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name === ".DS_Store") continue;
      const path = join(current, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (entry.isFile()) found.push(relative(directory, path).split(sep).join("/"));
    }
  };
  visit(directory);
  return found.sort();
}

/** Absolute path for a project path; rejects escapes, including via symlinks. */
export function insideRoot(root, path) {
  const realRoot = realpathSync(root);
  const target = resolve(realRoot, path);
  let existing = target;
  while (!existsSync(existing)) existing = dirname(existing);
  for (const candidate of [target, realpathSync(existing)]) {
    const rel = relative(realRoot, candidate);
    if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
      throw new HarnessError(`Path is outside the project: ${path}`);
    }
  }
  return target;
}

export function findRoot(start) {
  let current = resolve(start);
  for (;;) {
    if (existsSync(join(current, LOCK_PATH))) return current;
    const parent = dirname(current);
    if (parent === current) {
      throw new HarnessError(`Cannot find ${LOCK_PATH} in ${start} or above.`);
    }
    current = parent;
  }
}

function scalar(raw) {
  const value = raw.trim();
  if (/^".*"$/.test(value)) {
    try {
      return JSON.parse(value);
    } catch {
      return value.slice(1, -1);
    }
  }
  if (/^'.*'$/.test(value)) return value.slice(1, -1).replace(/''/g, "'");
  return value;
}

/**
 * Small frontmatter reader: `key: value`, `key: [a, b]`, and block text
 * (`>` or `|`). Nested keys are ignored. Returns null without frontmatter.
 */
export function parseFrontmatter(text) {
  const match = text.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/);
  if (!match) return null;
  const data = {};
  const lines = match[1].split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const pair = lines[index].match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (!pair) continue;
    const [, key, raw] = pair;
    if (/^[>|][+-]?$/.test(raw.trim())) {
      const block = [];
      while (index + 1 < lines.length && /^(\s+|$)/.test(lines[index + 1])) {
        index += 1;
        block.push(lines[index].trim());
      }
      data[key] = block.join(raw.trim()[0] === ">" ? " " : "\n").trim();
    } else if (/^\[.*\]$/.test(raw.trim())) {
      data[key] = raw.trim().slice(1, -1).split(",").map(scalar).filter((item) => item !== "");
    } else {
      data[key] = scalar(raw);
    }
  }
  return { data, body: match[2] };
}

export function readConfig(root) {
  const config = readJson(root, CONFIG_PATH);
  if (config.schemaVersion !== 1) {
    throw new HarnessError(`${CONFIG_PATH}: schemaVersion must be 1.`);
  }
  if (!Array.isArray(config.clients) || config.clients.length === 0) {
    throw new HarnessError(`${CONFIG_PATH}: clients must be a non-empty list.`);
  }
  const unknown = config.clients.filter((client) => !CLIENTS.includes(client));
  if (unknown.length > 0) {
    throw new HarnessError(`${CONFIG_PATH}: unsupported client: ${unknown.join(", ")}.`);
  }
  return config;
}

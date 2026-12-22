// Plan and apply managed files without losing local edits.
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { HarnessError, hashContent, insideRoot } from "./util.mjs";

function inspect(root, path) {
  const absolute = insideRoot(root, path);
  const stat = lstatSync(absolute, { throwIfNoEntry: false });
  if (!stat) return { state: "missing" };
  if (!stat.isFile()) return { state: "special" };
  return { state: "file", hash: hashContent(readFileSync(absolute)) };
}

/**
 * desired: Map path -> content. previous: path -> hash from the lock.
 * A file whose hash differs from both is a conflict: it was edited locally
 * or was never ours.
 */
export function planFiles(root, desired, previous = {}) {
  const plan = { create: [], update: [], remove: [], conflict: [], keep: [], same: [] };
  for (const [path, content] of desired) {
    const current = inspect(root, path);
    if (current.state === "missing") plan.create.push(path);
    else if (current.hash === hashContent(content)) plan.same.push(path);
    else if (current.hash && current.hash === previous[path]) plan.update.push(path);
    else plan.conflict.push(path);
  }
  for (const [path, hash] of Object.entries(previous)) {
    if (desired.has(path)) continue;
    const current = inspect(root, path);
    if (current.state === "missing") continue;
    if (current.hash === hash) plan.remove.push(path);
    else plan.keep.push(path);
  }
  return plan;
}

function removeEmptyParents(root, path) {
  let parent = dirname(path);
  while (parent !== ".") {
    const absolute = join(root, parent);
    if (!existsSync(absolute) || readdirSync(absolute).length > 0) return;
    rmdirSync(absolute);
    parent = dirname(parent);
  }
}

/** Conflicting files are copied to `backupDir` before being replaced. */
export function applyPlan(root, desired, plan, backupDir) {
  const directories = plan.conflict.filter((path) => lstatSync(insideRoot(root, path)).isDirectory());
  if (directories.length > 0) {
    throw new HarnessError(`Nothing was written: expected a file but found a directory: ${directories.join(", ")}.`);
  }
  for (const path of plan.conflict) {
    const absolute = insideRoot(root, path);
    const backup = insideRoot(root, `${backupDir}/${path}`);
    mkdirSync(dirname(backup), { recursive: true });
    copyFileSync(absolute, backup);
    rmSync(absolute);
  }
  for (const path of [...plan.create, ...plan.update, ...plan.conflict]) {
    const absolute = insideRoot(root, path);
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, desired.get(path));
  }
  for (const path of plan.remove) {
    rmSync(insideRoot(root, path));
    removeEmptyParents(root, path);
  }
}

export function hashesOf(desired) {
  return Object.fromEntries([...desired].map(([path, content]) => [path, hashContent(content)]).sort());
}

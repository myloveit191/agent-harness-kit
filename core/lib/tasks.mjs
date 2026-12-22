// One Markdown file per task in .project/tasks/. Frontmatter holds the state.
import { join } from "node:path";
import { HarnessError, listFiles, parseFrontmatter, readText } from "./util.mjs";

export const TASKS_DIR = ".project/tasks";
export const STATUSES = ["todo", "doing", "blocked", "review", "done", "deferred", "dropped"];
const CLOSED = new Set(["done", "dropped"]);

/** Returns { tasks: Map id -> task, problems: string[] }. */
export function loadTasks(root) {
  const tasks = new Map();
  const problems = [];
  for (const file of listFiles(join(root, TASKS_DIR))) {
    if (!file.endsWith(".md")) continue;
    const path = `${TASKS_DIR}/${file}`;
    const text = readText(join(root, path));
    const data = parseFrontmatter(text)?.data;
    const id = file.split("/").pop().slice(0, -3);
    if (!data || data.id !== id) {
      problems.push(`${path}: the frontmatter id must match the file name.`);
      continue;
    }
    if (tasks.has(id)) problems.push(`${path}: duplicate id ${id}.`);
    if (!data.title) problems.push(`${path}: title is missing.`);
    if (!STATUSES.includes(data.status)) {
      problems.push(`${path}: status must be one of ${STATUSES.join(", ")}.`);
    }
    if (data.depends !== undefined && !Array.isArray(data.depends)) {
      problems.push(`${path}: depends must be written as [A, B].`);
    }
    tasks.set(id, {
      id,
      path,
      text,
      title: data.title ?? "",
      status: data.status,
      role: data.role ?? "",
      depends: Array.isArray(data.depends) ? data.depends : [],
    });
  }
  for (const task of tasks.values()) {
    for (const id of task.depends) {
      if (!tasks.has(id)) problems.push(`${task.path}: prerequisite ${id} does not exist.`);
    }
  }
  return { tasks, problems };
}

/** Prints open tasks, or one task with its prerequisites. Exit 1 = not ready. */
export function showTask(root, id, log = console.log) {
  const { tasks } = loadTasks(root);
  if (!id) {
    const open = [...tasks.values()].filter(({ status }) => !CLOSED.has(status));
    for (const task of open) log(`${task.id} · ${task.status} · ${task.role || "-"} · ${task.title}`);
    if (open.length === 0) log("No open tasks.");
    return 0;
  }
  const task = tasks.get(id);
  if (!task) throw new HarnessError(`No task ${id} in ${TASKS_DIR}/.`);
  log(`File: ${task.path}\n\n${task.text.trim()}\n`);
  const blockers = [];
  if (["blocked", "deferred", "dropped", "done"].includes(task.status)) {
    blockers.push(`the task is ${task.status}`);
  }
  for (const dependency of task.depends) {
    const status = tasks.get(dependency)?.status ?? "missing";
    if (status !== "done") blockers.push(`prerequisite ${dependency}: ${status}`);
  }
  log(blockers.length === 0 ? "READY: prerequisites are done." : `NOT READY: ${blockers.join("; ")}.`);
  return blockers.length === 0 ? 0 : 1;
}

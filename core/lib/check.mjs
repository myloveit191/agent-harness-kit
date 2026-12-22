// Structural check of the harness and project records. It says nothing about
// whether the application works; that is `verify`.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { planFiles } from "./files.mjs";
import { generate } from "./generate.mjs";
import { planHooks } from "./hook-config.mjs";
import { checkLinks } from "./links.mjs";
import { loadTasks } from "./tasks.mjs";
import { CORE_DIR, LOCK_PATH, hashContent, listFiles, readConfig, readJson, readText } from "./util.mjs";

function lockedFileProblems(root, core) {
  return Object.entries(core).flatMap(([path, hash]) => {
    const absolute = join(root, path);
    if (!existsSync(absolute)) return [`${path}: core file is missing.`];
    if (hashContent(readFileSync(absolute)) === hash) return [];
    return [`${path}: core file was edited in place; move the change to .project/ so that it does not block upgrades.`];
  });
}

function entrypointProblems(root, clients) {
  const problems = [];
  const read = (path) => (existsSync(join(root, path)) ? readText(join(root, path)) : null);
  if (!read("AGENTS.md")?.includes(".agent-harness/rules.md")) {
    problems.push("AGENTS.md: must refer to .agent-harness/rules.md.");
  }
  const claude = read("CLAUDE.md");
  if (clients.includes("claude") && claude !== null && !/^@AGENTS\.md\s*$/m.test(claude)) {
    problems.push("CLAUDE.md: needs a line with @AGENTS.md; without it Claude Code may skip AGENTS.md.");
  }
  return problems;
}

export function check(root) {
  const config = readConfig(root);
  const lock = readJson(root, LOCK_PATH);
  const errors = [
    ...lockedFileProblems(root, lock.core),
    ...entrypointProblems(root, config.clients),
    ...loadTasks(root).problems,
  ];
  const warnings = [];

  const plan = planFiles(root, generate(root, join(root, CORE_DIR), config), lock.generated);
  for (const kind of ["create", "update", "remove", "conflict"]) {
    for (const path of plan[kind]) {
      errors.push(
        kind === "conflict"
          ? `${path}: generated file was edited by hand; edit its source, then run sync --force.`
          : `${path}: out of sync; run node .agent-harness/harness.mjs sync.`,
      );
    }
  }

  for (const path of planHooks(root, config).keys()) {
    errors.push(`${path}: hooks do not match .project/harness.json; run node .agent-harness/harness.mjs sync.`);
  }

  const documents = [
    ...["AGENTS.md", "CLAUDE.md"].filter((path) => existsSync(join(root, path))),
    ...[".project", CORE_DIR].flatMap((directory) =>
      listFiles(join(root, directory)).map((path) => `${directory}/${path}`),
    ),
  ].filter((path) => /\.(?:md|html?)$/i.test(path));
  errors.push(...checkLinks(root, documents));

  for (const [path, limit] of Object.entries(config.budgets ?? {})) {
    const absolute = join(root, path);
    if (!existsSync(absolute)) continue;
    const { size } = statSync(absolute);
    if (size > limit) errors.push(`${path}: ${size} bytes, over the ${limit} limit; shorten it or move details elsewhere.`);
    else if (size > limit * 0.8) warnings.push(`${path}: ${size}/${limit} bytes, close to the limit.`);
  }
  if (!config.verify?.default?.length) {
    warnings.push(".project/harness.json: no checks configured; verify will report NOT VERIFIED.");
  }
  return { errors, warnings, documents: documents.length };
}

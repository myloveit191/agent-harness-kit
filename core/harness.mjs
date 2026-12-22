#!/usr/bin/env node
// Project-side entrypoint: node .agent-harness/harness.mjs <command>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "./lib/check.mjs";
import { applyPlan, hashesOf, planFiles } from "./lib/files.mjs";
import { generate } from "./lib/generate.mjs";
import { applyHooks, planHooks } from "./lib/hook-config.mjs";
import { onTurnEnd, onTurnStart, stopOutput } from "./lib/stop-hook.mjs";
import { showTask } from "./lib/tasks.mjs";
import { CLIENTS, HarnessError, LOCK_PATH, findRoot, insideRoot, readConfig, readJson } from "./lib/util.mjs";
import { verify } from "./lib/verify.mjs";

const HELP = `Usage: node .agent-harness/harness.mjs <command>

  verify [id...]     Run the project's checks. 0 pass, 1 fail, 2 not verified.
  check              Validate harness files, links, tasks and size budgets.
  sync [--force]     Regenerate skills, roles and hooks for each agent client.
  task [id]          List open tasks, or show one with its prerequisites.
  run-dir <name>     Create a results folder for a multi-agent run.
  hook <client> <start|stop>   Called by the agent clients, not by hand.`;

const CORE = dirname(fileURLToPath(import.meta.url));

function timestamp() {
  return new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
}

function sync(root, force) {
  const lock = readJson(root, LOCK_PATH);
  const config = readConfig(root);
  const desired = generate(root, CORE, config);
  const hooks = planHooks(root, config);
  const plan = planFiles(root, desired, lock.generated);
  if (plan.conflict.length > 0 && !force) {
    throw new HarnessError(
      `Nothing was written. These files were edited by hand or already existed:\n  ${plan.conflict.join("\n  ")}\n` +
        "Move what you want to keep to .project/skills or .project/roles, then run sync --force (it makes a backup).",
    );
  }
  const backup = `.agent-harness-backup/${timestamp()}`;
  applyPlan(root, desired, plan, backup);
  applyHooks(root, hooks);
  writeFileSync(join(root, LOCK_PATH), `${JSON.stringify({ ...lock, generated: hashesOf(desired) }, null, 2)}\n`);
  console.log(
    `Synced: ${plan.create.length} created, ${plan.update.length + plan.conflict.length} updated, ${plan.remove.length} removed.`,
  );
  for (const path of hooks.keys()) console.log(`Hooks updated: ${path}`);
  if (plan.conflict.length > 0) console.log(`Previous versions saved in ${backup}/`);
  for (const path of plan.keep) console.log(`Kept because it was edited by hand: ${path}`);
  return 0;
}

function reportCheck(root) {
  const { errors, warnings, documents } = check(root);
  for (const message of errors) console.error(`ERROR    ${message}`);
  for (const message of warnings) console.log(`WARNING  ${message}`);
  console.log(`Checked ${documents} documents: ${errors.length} errors, ${warnings.length} warnings. This does not show that the application works.`);
  return errors.length === 0 ? 0 : 1;
}

function createRunDirectory(root, name) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name ?? "")) {
    throw new HarnessError("A run name may contain only lowercase letters, digits and hyphens.");
  }
  const base = insideRoot(root, ".cache/agent-runs");
  const path = `.cache/agent-runs/${timestamp()}-${name}`;
  mkdirSync(insideRoot(root, path), { recursive: true });
  if (!existsSync(join(base, ".gitignore"))) writeFileSync(join(base, ".gitignore"), "*\n");
  console.log(path);
  return 0;
}

/** A broken hook must never trap the agent, so every failure lets it finish. */
function runHook(root, client, event) {
  let output = client === "antigravity" ? "{}" : "";
  try {
    const input = JSON.parse(readFileSync(0, "utf8"));
    if (event === "start") onTurnStart(root, client, input);
    else output = stopOutput(client, onTurnEnd(root, client, input));
  } catch (error) {
    console.error(`agent-harness hook skipped: ${error.message}`);
  }
  if (output) console.log(output);
  return 0;
}

function main([command, ...args]) {
  if (!command || command === "help" || command === "--help" || command === "-h") {
    console.log(HELP);
    return command ? 0 : 1;
  }
  const force = command === "sync" && args.includes("--force");
  const values = args.filter((argument) => !(command === "sync" && argument === "--force"));
  const limit = { verify: Infinity, check: 0, sync: 0, task: 1, "run-dir": 1, hook: 2 }[command];
  if (limit === undefined) throw new HarnessError(`Unknown command: ${command}\n\n${HELP}`);
  const extra = values.find((value, index) => value.startsWith("-") || index >= limit);
  if (extra) throw new HarnessError(`Invalid argument: ${extra}`);

  const root = findRoot(CORE);
  if (command === "verify") return verify(root, values);
  if (command === "check") return reportCheck(root);
  if (command === "sync") return sync(root, force);
  if (command === "task") return showTask(root, values[0]);
  if (command === "hook") {
    if (!CLIENTS.includes(values[0]) || !["start", "stop"].includes(values[1])) {
      throw new HarnessError(`Usage: hook <${CLIENTS.join("|")}> <start|stop>`);
    }
    return runHook(root, ...values);
  }
  return createRunDirectory(root, values[0]);
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof HarnessError)) throw error;
  console.error(error.message);
  process.exitCode = error.exitCode;
}

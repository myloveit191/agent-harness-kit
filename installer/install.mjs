#!/usr/bin/env node
// Install or upgrade the harness in a target project.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { check } from "../core/lib/check.mjs";
import { applyPlan, hashesOf, planFiles } from "../core/lib/files.mjs";
import { applyHooks, planHooks } from "../core/lib/hook-config.mjs";
import { generate } from "../core/lib/generate.mjs";
import {
  CLIENTS, CONFIG_PATH, CORE_DIR, HarnessError, LOCK_PATH, insideRoot, listFiles, readConfig, readJson,
} from "../core/lib/util.mjs";

const SOURCE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const VERSION = readFileSync(join(SOURCE, "VERSION"), "utf8").trim();
const PROFILES = ["lite", "product"];
const HELP = `agent-harness-kit ${VERSION}

  --target DIR       Project to install into (default: current directory)
  --profile NAME     lite | product (first install only; default lite)
  --clients LIST     Comma-separated: ${CLIENTS.join(",")} (first install only)
  --dry-run          Show the changes, write nothing
  --check            Validate an existing install, write nothing
  --force            Replace harness files that were edited by hand, after a backup
  --yes              Skip the confirmation

Run it again on an installed project to upgrade. AGENTS.md, CLAUDE.md and .project/
belong to the project: created only when missing, never overwritten.`;

function parse(argv) {
  const options = { target: process.cwd() };
  for (let index = 0; index < argv.length; index += 1) {
    const name = argv[index].replace(/^--/, "");
    if (["target", "profile", "clients"].includes(name) && argv[index].startsWith("--")) {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new HarnessError(`Missing value for --${name}.`);
      options[name] = value;
      index += 1;
    } else if (["--dry-run", "--check", "--force", "--yes", "--help", "-h"].includes(argv[index])) {
      options[name.replace("-h", "help")] = true;
    } else {
      throw new HarnessError(`Invalid argument: ${argv[index]}\n\n${HELP}`);
    }
  }
  return options;
}

function readTree(directory, prefix) {
  return new Map(listFiles(directory).map((path) => [`${prefix}${path}`, readFileSync(join(directory, path))]));
}

function initialConfig(options) {
  const profile = options.profile ?? "lite";
  if (!PROFILES.includes(profile)) throw new HarnessError(`Profile must be ${PROFILES.join(" or ")}.`);
  const clients = options.clients ? [...new Set(options.clients.split(",").map((item) => item.trim()))] : CLIENTS;
  const unknown = clients.filter((client) => !CLIENTS.includes(client));
  if (unknown.length > 0) throw new HarnessError(`Unsupported client: ${unknown.join(", ")}.`);
  return {
    schemaVersion: 1,
    profile,
    clients,
    hooks: true,
    verify: { default: [], checks: {} },
    models: {},
    budgets: { "AGENTS.md": 12288, ".project/state.md": 8192 },
  };
}

/** Everything the install would do. Writes nothing. */
function prepare(root, options) {
  const installed = existsSync(join(root, LOCK_PATH));
  if (!installed && existsSync(join(root, CORE_DIR))) {
    throw new HarnessError(
      `${CORE_DIR}/ already exists but was not created by this installer. Nothing was written.`,
    );
  }
  const hasConfig = existsSync(join(root, CONFIG_PATH));
  if (hasConfig && (options.profile || options.clients)) {
    throw new HarnessError(`The project is already configured; edit profile or clients in ${CONFIG_PATH}.`);
  }
  const config = hasConfig ? readConfig(root) : initialConfig(options);
  if (!PROFILES.includes(config.profile)) throw new HarnessError(`${CONFIG_PATH}: invalid profile.`);

  const seeds = new Map([
    ...readTree(join(SOURCE, "profiles/common"), ""),
    ...readTree(join(SOURCE, "profiles", config.profile), ""),
    [CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`],
  ]);
  // A first install seeds the project; an upgrade only restores the config.
  for (const path of [...seeds.keys()]) {
    if (existsSync(insideRoot(root, path)) || (installed && path !== CONFIG_PATH)) seeds.delete(path);
  }

  const lock = installed ? readJson(root, LOCK_PATH) : { core: {}, generated: {} };
  const core = readTree(join(SOURCE, "core"), `${CORE_DIR}/`);
  const generated = generate(root, join(SOURCE, "core"), config);
  const managed = new Map([...core, ...generated]);
  const plan = planFiles(root, managed, { ...lock.core, ...lock.generated });
  const hooks = planHooks(root, config);
  const suggestHooks = installed && config.hooks === undefined;
  return { installed, lock, core, generated, managed, plan, seeds, hooks, suggestHooks };
}

function report({ installed, lock, plan, seeds, hooks }) {
  console.log(installed ? `Upgrade ${lock.version} → ${VERSION}` : `New install ${VERSION}`);
  const groups = [
    ["Create (project-owned)", [...seeds.keys()]],
    ["Create", plan.create],
    ["Update", plan.update],
    ["Hooks (other settings kept)", [...hooks.keys()]],
    ["Remove", plan.remove],
    ["Conflict", plan.conflict],
    ["Keep (edited by hand)", plan.keep],
  ];
  for (const [label, paths] of groups) for (const path of paths) console.log(`  ${label}: ${path}`);
}

async function confirm(target) {
  if (!process.stdin.isTTY) throw new HarnessError("No terminal for the confirmation; add --yes to write the files.");
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await terminal.question(`Write to ${target}? [y/N] `);
  terminal.close();
  return /^y(es)?$/i.test(answer.trim());
}

function runCheck(root) {
  const { errors, warnings } = check(root);
  for (const message of errors) console.error(`ERROR    ${message}`);
  for (const message of warnings) console.log(`WARNING  ${message}`);
  return errors.length === 0 ? 0 : 1;
}

async function main() {
  const options = parse(process.argv.slice(2));
  if (options.help) {
    console.log(HELP);
    return 0;
  }
  const target = resolve(options.target);
  if (options.check) {
    const code = runCheck(target);
    console.log(code === 0 ? "The install is valid." : "The install has errors.");
    return code;
  }
  if (!existsSync(target)) throw new HarnessError(`Directory not found: ${target}.`);

  const work = prepare(target, options);
  report(work);
  if (work.plan.conflict.length > 0 && !options.force) {
    throw new HarnessError("Nothing was written: some files conflict. Review them, then use --force to replace them (it makes a backup).");
  }
  if (options["dry-run"]) return 0;
  if (!options.yes && !(await confirm(target))) {
    console.log("Cancelled; nothing was written.");
    return 1;
  }

  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  const backup = `.agent-harness-backup/${stamp}`;
  applyPlan(target, work.managed, work.plan, backup);
  applyHooks(target, work.hooks);
  for (const [path, content] of work.seeds) {
    const absolute = insideRoot(target, path);
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, content, { flag: "wx" });
  }
  const lock = { version: VERSION, core: hashesOf(work.core), generated: hashesOf(work.generated) };
  writeFileSync(join(target, LOCK_PATH), `${JSON.stringify(lock, null, 2)}\n`);
  if (work.plan.conflict.length > 0) console.log(`Previous versions saved in ${backup}/`);

  console.log("\nDone. Validation:");
  const code = runCheck(target);
  if (work.suggestHooks) {
    console.log(
      `New: an end-of-turn reminder about unverified code. It is off in this project. To turn it on, add "hooks": true to ${CONFIG_PATH} and run: node ${CORE_DIR}/harness.mjs sync`,
    );
  }
  console.log(code === 0 ? "The install is valid." : "Installed, but the errors above need attention.");
  return code;
}

try {
  process.exitCode = await main();
} catch (error) {
  if (!(error instanceof HarnessError)) throw error;
  console.error(error.message);
  process.exitCode = error.exitCode;
}

// Merge our hook entries into each client's own configuration file. Everything
// else in those files belongs to the project and is preserved.
import { existsSync, mkdirSync, readdirSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { HarnessError, insideRoot, readText } from "./util.mjs";

const SCRIPT = ".agent-harness/harness.mjs";
const GROUP = "agent-harness";
const TIMEOUT = 30;

// Codex runs hooks from the session folder and offers no project path variable.
// This finds the harness above it. Only single quotes and no "$", so that it
// survives sh, cmd and PowerShell alike.
const FIND_AND_RUN = [
  "const p=require('path'),f=require('fs');let d=process.cwd();",
  `for(;;){const s=p.join(d,'${SCRIPT}');`,
  "if(f.existsSync(s)){process.argv.splice(1,0,s);import(require('url').pathToFileURL(s));break}",
  "const u=p.dirname(d);if(u===d)break;d=u}",
].join("");

const FILES = {
  claude: {
    path: ".claude/settings.json",
    entries: {
      UserPromptSubmit: claudeEntry("start"),
      Stop: claudeEntry("stop"),
    },
  },
  codex: {
    path: ".codex/hooks.json",
    entries: {
      UserPromptSubmit: codexEntry("start"),
      Stop: codexEntry("stop"),
    },
  },
  antigravity: { path: ".agents/hooks.json" },
};

function claudeEntry(event) {
  const args = [`\${CLAUDE_PROJECT_DIR}/${SCRIPT}`, "hook", "claude", event];
  return { hooks: [{ type: "command", command: "node", args, timeout: TIMEOUT }] };
}

function codexEntry(event) {
  const command = `node -e "${FIND_AND_RUN}" hook codex ${event}`;
  return { hooks: [{ type: "command", command, timeout: TIMEOUT }] };
}

function antigravityGroup() {
  // Antigravity runs workspace hooks from the folder that holds hooks.json.
  const handler = (event) => [{ type: "command", command: `node ../${SCRIPT} hook antigravity ${event}`, timeout: TIMEOUT }];
  return { PreInvocation: handler("start"), Stop: handler("stop") };
}

const isOurs = (entry) => JSON.stringify(entry).includes(SCRIPT);

function merge(client, current, enabled) {
  const next = structuredClone(current);
  if (client === "antigravity") {
    delete next[GROUP];
    if (enabled) next[GROUP] = antigravityGroup();
    return next;
  }
  const hooks = next.hooks ?? {};
  for (const [event, entry] of Object.entries(FILES[client].entries)) {
    const others = (hooks[event] ?? []).filter((item) => !isOurs(item));
    if (enabled) others.push(entry);
    if (others.length > 0) hooks[event] = others;
    else delete hooks[event];
  }
  if (Object.keys(hooks).length > 0) next.hooks = hooks;
  else delete next.hooks;
  return next;
}

/** Map path -> new content, or null to delete. Only files that must change. */
export function planHooks(root, config) {
  const changes = new Map();
  for (const [client, { path }] of Object.entries(FILES)) {
    const enabled = config.hooks === true && config.clients.includes(client);
    const absolute = insideRoot(root, path);
    const exists = existsSync(absolute);
    let current = {};
    if (exists) {
      try {
        current = JSON.parse(readText(absolute));
      } catch (error) {
        if (!enabled) continue;
        throw new HarnessError(`Nothing was written: ${path} is not valid JSON (${error.message}).`);
      }
    }
    const next = merge(client, current, enabled);
    if (isDeepStrictEqual(next, current)) continue;
    changes.set(path, Object.keys(next).length > 0 ? `${JSON.stringify(next, null, 2)}\n` : null);
  }
  return changes;
}

export function applyHooks(root, changes) {
  for (const [path, content] of changes) {
    const absolute = join(root, path);
    if (content === null) {
      rmSync(absolute);
      if (readdirSync(dirname(absolute)).length === 0) rmdirSync(dirname(absolute));
    } else {
      mkdirSync(dirname(absolute), { recursive: true });
      writeFileSync(absolute, content);
    }
  }
}

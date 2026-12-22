// Run the project's own checks, declared in .project/harness.json.
// Exit codes: 0 = every selected check ran and passed; 1 = a check failed;
// 2 = NOT verified (nothing configured or selected); 3 = recursive call refused.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fingerprint, recordVerification } from "./state.mjs";
import { CONFIG_PATH, HarnessError, insideRoot, readConfig, readJson } from "./util.mjs";

export const NOT_VERIFIED = 2;
export const RECURSIVE = 3;
const DEPTH = "AGENT_HARNESS_VERIFY_DEPTH";

/** Checks the repository seems to offer. Suggested only, never run on a guess. */
export function suggestChecks(root) {
  const has = (path) => existsSync(join(root, path));
  const suggestions = [];
  if (has("package.json")) {
    const scripts = readJson(root, "package.json").scripts ?? {};
    for (const name of ["lint", "typecheck", "test", "build"]) {
      if (scripts[name] && !scripts[name].includes("no test specified")) {
        suggestions.push([name, ["npm", "run", name]]);
      }
    }
  }
  if (has("pom.xml")) suggestions.push(["maven", [has("mvnw") ? "./mvnw" : "mvn", "verify"]]);
  if (has("build.gradle") || has("build.gradle.kts")) {
    suggestions.push(["gradle", [has("gradlew") ? "./gradlew" : "gradle", "check"]]);
  }
  if (has("go.mod")) suggestions.push(["go", ["go", "test", "./..."]]);
  if (has("Cargo.toml")) suggestions.push(["cargo", ["cargo", "test"]]);
  if (has("pyproject.toml") || has("requirements.txt")) {
    suggestions.push(["python", ["python3", "-m", "pytest"]]);
  }
  if (readdirSync(root).some((name) => name.endsWith(".sln"))) suggestions.push(["dotnet", ["dotnet", "test"]]);
  return Object.fromEntries(suggestions.map(([id, argv]) => [id, { argv }]));
}

export function selectChecks(root, ids) {
  const { default: defaults = [], checks = {} } = readConfig(root).verify ?? {};
  const selected = ids.length > 0 ? ids : defaults;
  if (selected.length === 0) {
    const suggestions = suggestChecks(root);
    const hint =
      Object.keys(suggestions).length > 0
        ? `\nYou could add these to ${CONFIG_PATH} (verify.checks and verify.default):\n${JSON.stringify(suggestions, null, 2)}`
        : "";
    throw new HarnessError(`NOT VERIFIED: no checks are selected in ${CONFIG_PATH}.${hint}`, NOT_VERIFIED);
  }
  return selected.map((id) => {
    const check = Object.hasOwn(checks, id) ? checks[id] : undefined;
    const valid =
      Array.isArray(check?.argv) && check.argv.length > 0 && check.argv.every((item) => typeof item === "string");
    if (!valid) {
      throw new HarnessError(
        `NOT VERIFIED: "${id}" does not exist or has no argv. Available: ${Object.keys(checks).join(", ") || "(none)"}.`,
        NOT_VERIFIED,
      );
    }
    return { id, argv: check.argv, cwd: check.cwd ?? "." };
  });
}

export function verify(root, ids = [], { env = process.env, log = console.log, stdio = "inherit" } = {}) {
  if (Number(env[DEPTH] ?? 0) > 0) {
    throw new HarnessError("A check called harness verify again (recursion); refusing to run.", RECURSIVE);
  }
  const selected = selectChecks(root, ids);
  const config = readConfig(root);
  const code = fingerprint(root, config);
  const results = selected.map((check) => {
    log(`\n> ${check.id}: ${check.argv.join(" ")} (in ${check.cwd})`);
    const [program, ...args] = check.argv;
    const result = spawnSync(program, args, {
      cwd: insideRoot(root, check.cwd),
      stdio,
      env: { ...env, [DEPTH]: "1" },
      shell: process.platform === "win32" && !/\.(exe|com)$/i.test(program),
    });
    const passed = !result.error && result.status === 0;
    const detail = result.error?.message ?? (result.signal ? `signal ${result.signal}` : `exit code ${result.status}`);
    return { id: check.id, passed, detail };
  });
  log("");
  for (const { id, passed, detail } of results) log(`${passed ? "PASS" : "FAIL"} ${id} (${detail})`);
  log("This covers only the checks listed above.");
  if (code) {
    if (fingerprint(root, config) !== code) {
      log("Note: files changed while the checks ran, so the result applies to the earlier version. Run verify again.");
    }
    try {
      recordVerification(root, code, Object.fromEntries(results.map(({ id, passed }) => [id, passed])));
    } catch (error) {
      log(`Note: the result could not be recorded (${error.message}).`);
    }
  }
  return results.every(({ passed }) => passed) ? 0 : 1;
}

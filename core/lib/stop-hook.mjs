// End-of-turn hook: an agent that changed code cannot finish silently while
// that code is unverified. It is told once per turn, then may finish.
// The hook only reads recorded results; it never runs the checks itself.
import { fingerprint, loadSession, saveSession, verificationOf } from "./state.mjs";
import { CONFIG_PATH, readConfig } from "./util.mjs";

const VERIFY = "node .agent-harness/harness.mjs verify";
const REMINDERS = {
  missing: `Code changed in this turn and has not been verified. Run \`${VERIFY}\` and report the result. If you cannot or should not run it, tell the user plainly that the change is NOT VERIFIED, and why.`,
  failed: `The last verify FAILED on the current code. Fix the cause and run \`${VERIFY}\` again, or tell the user plainly which check fails. Do not present the work as complete.`,
  unconfigured: `Code changed in this turn, but this project has no checks in ${CONFIG_PATH}. Tell the user plainly that the change is NOT VERIFIED, and suggest which command could be configured as a check.`,
};

/** Fields that differ between clients. */
function normalize(client, input) {
  if (client === "antigravity") {
    const id = input.conversationId;
    const root = input.rootConversationId;
    return {
      id,
      continuing: input.continuationActive === true,
      // Subagents, background work and aborted turns are not the end of a turn.
      skip: Boolean(root && root !== id) || input.fullyIdle === false || !["NO_TOOL_CALL", undefined].includes(input.terminationReason),
    };
  }
  return { id: input.session_id, continuing: input.stop_hook_active === true, skip: false };
}

export function onTurnStart(root, client, input) {
  const { id } = normalize(client, input);
  if (!id) return;
  const session = loadSession(root, id);
  // Antigravity calls this before every model call, so keep the first baseline.
  if (client === "antigravity" && session) return;
  const code = fingerprint(root, readConfig(root));
  saveSession(root, id, { ...session, baseline: code, reminded: false });
}

/** Returns the reminder text, or null when the agent may finish. */
export function onTurnEnd(root, client, input) {
  const { id, continuing, skip } = normalize(client, input);
  if (!id || skip) return null;
  const config = readConfig(root);
  const code = fingerprint(root, config);
  const session = loadSession(root, id);
  const finish = (extra = {}) => {
    saveSession(root, id, { ...session, ...extra, baseline: code, reminded: false });
    return null;
  };
  if (!code || !session?.baseline || code === session.baseline || session.reminded || continuing) return finish();

  let reason = verificationOf(root, code, config);
  if (!config.verify?.default?.length) {
    if (session.unconfigured) return finish();
    reason = "unconfigured";
  }
  if (reason === "passed") return finish();
  saveSession(root, id, { ...session, reminded: true, unconfigured: session.unconfigured || reason === "unconfigured" });
  return REMINDERS[reason];
}

/** Standard output each client expects from its Stop hook. */
export function stopOutput(client, reminder) {
  if (client === "antigravity") return JSON.stringify(reminder ? { decision: "continue", reason: reminder } : {});
  return reminder ? JSON.stringify({ decision: "block", reason: reminder }) : "";
}

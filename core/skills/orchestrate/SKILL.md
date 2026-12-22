---
name: orchestrate
description: Coordinate several agents (Claude Code, Codex, Antigravity) on one piece of work - choose how they cooperate, write the briefs, follow progress, then compare and verify the results. Use when the owner asks for several agents or models, an independent opinion, a cross-model review, or parallel work. Not for work one agent can do well alone.
---

# Orchestrate agents

**Input:** work with a clear intended result, and the owner's request that you
coordinate it.
**Output:** one result that you, the coordinator, have verified.
**Stop and wait:** a delegate asks for permission, or two agents disagree and the
evidence does not settle it.

One agent is the default. More agents cost time and money, so have a reason.

## 1. Choose how to cooperate

| Situation | Mode |
|---|---|
| Small, clear, low risk | `single`: do it yourself |
| A decision that is hard to reverse | `independent`: two models, same sources, read-only, neither sees the other's conclusion |
| A plan or change already exists | `critique`: one produces, a different model reviews |
| A step needs the previous one or an approval | `sequential`: hand over role by role, stop at approval points |
| Two separate parts with a settled contract | `parallel-write`: one worktree per agent, no shared files |
| Disagreement without enough evidence | `arbiter`: add one read-only agent |

Before delegating, tell the owner in one sentence: which mode, who does what, with
which permission, and why.

## 2. Choose how to run them

| Need | How |
|---|---|
| The same client | Its built-in subagents with the generated roles: `architect`, `designer`, `developer`, `qa`, `reviewer` |
| Another model, one turn, read-only | [One-shot CLI call](references/cli.md) |
| Another model, several turns or live monitoring | [Herdr](references/herdr.md), only when `HERDR_ENV=1` |

If the subagent tool offers no choice of role (Codex, until the project is
trusted), start the brief
with: "Read `.agent-harness/roles/<role>.md` and act in that role". Use
`.project/roles/<role>.md` instead if the project has one.

If a tool is missing or not signed in, say so. Never quietly replace a cross-model
`critique` with your own review.

## 3. Write the brief

A delegate cannot see this conversation. Create a folder with
`node .agent-harness/harness.mjs run-dir <name>` and save the brief there. Include:

1. **Role and one specific output.**
2. **Sources:** paths, the base commit, the task id.
3. **Permission:** read-only, or the exact list of files it may write.
4. **Limits:** no commits, pushes or releases; stop at any permission request.
5. **Result format:** Conclusions (with a `file:line` source) / Uncertain / Done.

For `independent`, do not reveal your own opinion. For `critique`, state the
original requirement and use the result format of the `review` skill.

## 4. Stay safe

- A delegate never gets more permission than you were given.
- Never use `--dangerously-skip-permissions`,
  `--dangerously-bypass-approvals-and-sandbox` or an equivalent flag.
- Never approve a permission request on the owner's behalf.
- `parallel-write` starts from a commit; a worktree does not contain uncommitted
  work. Databases, ports and sandboxes are still shared.
- Record `git status --short` before and after each agent. Report unexpected files;
  do not revert them yourself.

## 5. Accept the result

"Done" is only a claim. Before you use a result:

1. Check that it has every requested section; if not, ask again.
2. Open the source behind each important conclusion and mark it confirmed, not
   reproducible, or wrong.
3. For `independent`, tabulate agreements, differences and points only one side
   made. Agreement is not evidence.
4. If code was written, merge it and run `verify` again on the combined version.

## 6. Report

The result, how the agents cooperated, disagreements and how they were settled, the
level reached, and what was not checked. If you have figures, add one line to the
task: time taken, correct and wrong findings, and how often the owner had to step
in.

# Agent guide

## Project

Not filled in yet: what the project does, for whom, and its stack (2-3 sentences).

## Start here

1. Read `.agent-harness/rules.md`: permissions, verification and reporting.
2. Read `.project/state.md`.
3. If you have a task id, run `node .agent-harness/harness.mjs task <id>`. Open
   other documents only when the task needs them.

## Local conventions

Only what an agent cannot learn from the code or the checks: traps, unusual
decisions and the reasons behind them. None yet.

## Skills

`plan-work` to plan · `implement` to build · `review` for an independent review ·
`orchestrate` for several agents, only when asked.

## Records

| Content | Location |
|---|---|
| Goals and scope | `.project/brief.md` |
| What to know right now | `.project/state.md` |
| Each task, its progress and evidence | `.project/tasks/<id>.md` |
| Lasting decisions | `.project/decisions.md` |
| Checks and agent clients | `.project/harness.json` |

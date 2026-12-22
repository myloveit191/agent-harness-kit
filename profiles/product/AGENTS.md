# Agent guide

## Project

Not filled in yet: what the project does, for whom, and its stack (2-3 sentences).

## Roles

The **product owner** sets the scope, approves and accepts. The **architect** covers
analysis, architecture and planning. The **designer** covers flows and wireframes.
The **developer** writes code. **QA** verifies. The **reviewer** reviews
independently.

## Start here

1. Read `.agent-harness/rules.md`: permissions, verification and reporting. "The
   owner" there is the product owner.
2. Read `.project/state.md`.
3. If you have a task id, run `node .agent-harness/harness.mjs task <id>`. Open
   other documents only when the task needs them.

## Workflow

Apply it to one valuable slice at a time, not to the whole product up front.

1. **Requirements and architecture (architect):** needs and permissions for each
   user role, data, risks, a recommended option.
2. **Design (designer):** for new screens or a changed journey.
   - **Gate 1:** an agent on a different model checks the wireframes against the
     business flow, then the product owner approves.
3. **Plan (architect):** split into tasks; the product owner approves.
4. **Build (developer):** within the approved design and scope.
5. **Verify (QA, reviewer):** never whoever wrote the code.
   - **Gate 2:** an agent on a different model checks the real interface, then the
     product owner accepts.
6. **Release:** only with the product owner's permission and from a pushed commit;
   record the version, the rollback and the checks made after release.

Small changes within an approved design combine steps; they do not reopen approval.

## Local conventions

Only what an agent cannot learn from the code or the checks: traps, forbidden
technology, unusual decisions and the reasons behind them. None yet.

## Skills

`plan-work` to plan · `implement` to build · `review` for an independent review ·
`orchestrate` for several agents, only when the product owner asks.

## Records

`.project/memory-map.md` says where each kind of record goes. Read it before you
create a file.

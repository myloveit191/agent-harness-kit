---
name: implement
description: Carry out an assigned task or code change - write a failing test first where it makes sense, stay in scope, run the checks and record evidence. Use when adding a feature, fixing a bug or refactoring with a clear intended result. Not when only analysis or a proposal was requested.
---

# Implement

**Input:** a task or request you have been asked to carry out.
**Output:** the code change, tests and evidence of the checks.
**Stop and wait:** the scope has to grow, the design does not match reality, or you
need a permission listed in `.agent-harness/rules.md`.

## Before editing

1. If there is a task id, run `node .agent-harness/harness.mjs task <id>`. On NOT
   READY, stop and say what is in the way.
2. Run `git status --short` and note existing changes so you do not overwrite them.
3. Read the relevant code and a similar example in the project; follow how the
   project already does it.
4. Set the task's `status` to `doing`.

## While editing

- **Bug:** reproduce it, find the root cause, then fix it. Write a test that fails
  because of that bug. After three failed approaches, stop, revisit your
  assumptions and report.
- **Feature:** for behavior that can be tested, write the test first, see it fail
  for the right reason, write just enough code to pass, then clean up.
- **Refactor:** have tests that hold the behavior before changing the structure.
- Plain configuration, text and throwaway prototypes need no test; say how you
  checked them.
- Do not change a test to make it pass when the correct behavior has not changed.
  Do not skip tests, disable lint rules or add sleeps to get through.
- Note problems outside the scope; do not fix them in passing.

## Before reporting completion

1. Run the check closest to the change, then
   `node .agent-harness/harness.mjs verify`.
2. Reread your whole diff for stray files, debug output, secrets and out-of-scope
   edits.
3. Match each acceptance criterion with specific evidence.
4. Fill in Evidence and set `status` to `review`. Never set `done` yourself.
5. Changes to permissions, data, shared contracts or a main user flow need an
   independent review with the `review` skill.

Report what changed in behavior, the level reached, the commands with their
results, and what was not checked.

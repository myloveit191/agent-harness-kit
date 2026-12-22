---
name: plan-work
description: Plan multi-step work whose requirements are clear, before writing code - split it into tasks that can be handed over, each with scope, dependencies, acceptance criteria and a way to check it. Use when asked to plan, break down work, or prepare tasks for a developer or another agent. Not for one-step edits or while the requirements are still vague.
---

# Plan work

**Input:** a request whose users and intended result are clear.
**Output:** `.project/tasks/<id>.md` files.
**Stop and wait:** the owner approves the plan before any code is written, unless
they already asked you to go ahead.

## Steps

1. **Read the current state.** Open `.project/brief.md`, related decisions and the
   code you will touch. Separate what you confirmed in the code from what you
   assume.
2. **Find the gaps.** If a missing answer would change the design, ask first.
   Otherwise pick a sensible option and record it as an assumption.
3. **Choose a direction.** Recommend one, with the reason and the trade-off. List
   alternatives only when they are realistic.
4. **Split into tasks.** Each task produces a result that can be checked by itself,
   and a reviewer could accept one and reject the next. Fold setup into the task
   that needs it. Do risky parts and shared contracts first.
5. **Write the tasks** using the [template](references/task-template.md).
   `depends` lists real prerequisites only. Two tasks that edit the same file are
   not parallel.
6. **Review the plan yourself:** every requirement has a task; every criterion can
   be observed; names and data types agree between tasks; nothing says "handle
   later" or "add suitable tests".
7. Run `node .agent-harness/harness.mjs check`.

## Weak and strong criteria

- Weak: "Handle the empty cart properly."
- Strong: "With an empty cart, the Checkout button is disabled and a link leads
  back to the products; calling the checkout API directly returns 400."

## Report

The result to expect, the order of work, the main risks, the assumptions and the
decisions that need approval. Do not repeat each task's content.

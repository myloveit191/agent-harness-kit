# Task template

Save as `.project/tasks/<id>.md`; the file name matches `id`. Follow the project's
own id scheme, or use `T-001`, `T-002` if it has none.

```markdown
---
id: T-002
title: Block checkout when the cart is empty
status: todo
role: developer
depends: [T-001]
---

## Result
One or two sentences, from the user's point of view.

## Scope
- May change: `src/cart/`, `tests/cart/`
- Out of scope: the layout of the cart page

## Acceptance criteria
- [ ] Something observable, including errors and permissions where they matter

## How to check
Commands or steps, and the expected result.

## Evidence
Filled in while working: date, commit or scope, command, result, what was not
checked.
```

| status | Meaning |
|---|---|
| `todo` | not started |
| `doing` | in progress |
| `blocked` | stuck; the file says why |
| `review` | done and self-checked, waiting for review or acceptance |
| `done` | accepted by the owner |
| `deferred` | postponed; do not reopen it yourself |
| `dropped` | cancelled; do not depend on it |

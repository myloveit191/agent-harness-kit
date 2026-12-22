# Running agents in Herdr

Only when `test "${HERDR_ENV:-}" = 1` succeeds. Written for `herdr 0.9.5`; on a
syntax error, see `herdr <group> <command> --help`.

| Task | Command |
|---|---|
| Open a pane | `herdr pane split --current --direction right --no-focus` |
| Start an agent | `herdr agent start <name> --kind <claude\|codex\|agy> --pane <id> -- <flags>` |
| Give it work | `herdr agent prompt <name> "Read and follow <RUN>/brief.md" --wait --until working --until blocked --timeout 60000` |
| Wait | `herdr agent wait <name> --until done --until idle --until blocked --timeout 1800000` |
| Read the screen | `herdr agent read <name> --lines 30` |
| Create a worktree | `herdr worktree create --branch <branch> --base <commit> --no-focus` |
| Close a pane | `herdr pane close <id>` |

Flags by permission:

| Permission | Claude Code | Codex | Antigravity |
|---|---|---|---|
| Read-only | `--permission-mode plan` | `--sandbox read-only` | `--mode plan --sandbox` |
| May edit files | `--permission-mode acceptEdits` | `--sandbox workspace-write` | `--mode accept-edits --sandbox` |

- A read-only session cannot write files: collect its answer with
  `herdr agent read`.
- `blocked`: read the screen and tell the owner which pane needs which approval.
  Never send the approval key yourself.
- `done` or `idle`: still verify the result. Antigravity can report idle while
  background work is running.
- `unknown`: not finished.
- Never remove a worktree that has unmerged changes.

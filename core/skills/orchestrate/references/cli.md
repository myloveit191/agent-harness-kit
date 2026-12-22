# Calling another agent once, read-only

Run from the project root. `RUN` is the path printed by `run-dir`; `brief.md` is
the brief saved there. These commands send content to the model's provider, so use
them only where the project allows it.

```bash
codex exec --sandbox read-only --ephemeral -o "$RUN/codex.md" - < "$RUN/brief.md"
claude -p --permission-mode plan < "$RUN/brief.md" > "$RUN/claude.md"
agy -p "$(cat "$RUN/brief.md")" --mode plan --sandbox > "$RUN/agy.md"
```

- The agent only answers on standard output; your shell writes the file, so the
  delegate needs no write permission. Say so in the brief.
- Check the exit code and that the result file is not empty. Report sign-in errors
  to the owner.
- Plan mode in Claude Code and Antigravity is the client's own restriction. Still
  compare `git status --short` before and after.
- Tried with codex-cli 0.179.0, Claude Code 2.1.308 and agy 1.6.2. For other
  versions, check `--help` first.

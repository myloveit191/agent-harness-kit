# .agent-harness

Shared core, managed by the installer. **Do not edit it here**: an upgrade treats
local edits as conflicts. Put customizations in `.project/`.

| Task | Command |
|---|---|
| Check the application | `node .agent-harness/harness.mjs verify` |
| Check records and the harness | `node .agent-harness/harness.mjs check` |
| List open tasks, or show one | `node .agent-harness/harness.mjs task [id]` |
| Regenerate skills, roles and hooks | `node .agent-harness/harness.mjs sync` |

## Sources and generated files

`skills/` and `roles/` are the sources. `sync` writes a copy for each client:

| | Claude Code | Codex | Antigravity |
|---|---|---|---|
| Skills | `.claude/skills/` | `.agents/skills/` | `.agents/skills/` |
| Roles | `.claude/agents/*.md` | `.codex/agents/*.toml` | `.agents/agents/*.md` |

Commit the generated files too, so that a fresh clone works right away.

## Customizing in `.project/`

- `skills/<name>/SKILL.md` and `roles/<name>.md` add new ones, or replace a core
  one with the same name. Run `sync` after editing.
- `harness.json`:
  - `clients`: the clients to generate files for.
  - `hooks`: `true` turns on the end-of-turn reminder below, `false` removes it.
  - `verify.checks`: commands such as
    `{"test": {"argv": ["npm", "test"], "cwd": "."}}`; `verify.default` lists the
    ids that run by default. `verify.ignore` lists paths that are not code, such as
    `"docs/"` or `"*.html"`; records, harness files and `*.md` are already ignored.
  - `models`: a model per client and role, for example
    `{"claude": {"reviewer": "opus"}}`. Left out, the main session's model is used.
  - `budgets`: size limits in bytes for files that agents load often.

## End-of-turn reminder

`verify` records which code it checked. If an agent changed code in this turn and
that exact code has no passing `verify`, a hook stops it once and tells it to run
the checks or to say plainly that the change is not verified. Then it may finish.
The hook never runs the checks itself, and it lets the agent finish if anything in
the hook goes wrong.

`sync` adds the hook to `.claude/settings.json`, `.codex/hooks.json` and
`.agents/hooks.json` and keeps everything else in those files.

- It needs Git. Outside a Git repository it stays silent.
- Codex loads project hooks and roles only after you trust the project, and asks
  you to approve hooks with `/hooks`. They did not load in a linked worktree.
- If a sandbox keeps `verify` from writing to `.cache/`, the result is not recorded
  and the reminder appears even after a pass.

## Limits

Apart from that reminder, `rules.md` is guidance. For `read-only` roles, Claude
Code loses its file-editing tools but can still run a shell, while Codex and
Antigravity only receive the instruction. When read-only must hold, use the
sandbox described in the `orchestrate` skill.

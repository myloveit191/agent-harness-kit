# .agent-harness

Shared core, managed by the installer. **Do not edit it here**: an upgrade treats
local edits as conflicts. Put customizations in `.project/`.

| Task | Command |
|---|---|
| Check the application | `node .agent-harness/harness.mjs verify` |
| Check records and the harness | `node .agent-harness/harness.mjs check` |
| List open tasks, or show one | `node .agent-harness/harness.mjs task [id]` |
| Regenerate skills and roles | `node .agent-harness/harness.mjs sync` |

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
  - `verify.checks`: commands such as
    `{"test": {"argv": ["npm", "test"], "cwd": "."}}`; `verify.default` lists the
    ids that run by default.
  - `models`: a model per client and role, for example
    `{"claude": {"reviewer": "opus"}}`. Left out, the main session's model is used.
  - `budgets`: size limits in bytes for files that agents load often.

## Limits

`rules.md` is guidance; no hook enforces it yet. For `read-only` roles, Claude
Code loses its file-editing tools but can still run a shell, while Codex and
Antigravity only receive the instruction. When read-only must hold, use the
sandbox described in the `orchestrate` skill.

With codex-cli 0.179.0 run through `codex exec`, the subagent tool did not offer
the roles in `.codex/agents/`. The `orchestrate` skill has a workaround.

# Where records go

Before creating a file, ask who reads it, which decision it supports and whether a
canonical version already exists. If one does, update it. Create a folder only when
there is something to put in it.

| Content | Location |
|---|---|
| Goals, scope, success | [brief.md](brief.md) |
| What to know when starting a session | [state.md](state.md) |
| Each task, its progress and evidence | `tasks/<id>.md` |
| Lasting decisions | [decisions.md](decisions.md) |
| Requirements, business rules, permissions | `product/` |
| Flows and wireframes | `product/wireframes/` |
| Architecture, data, APIs | `architecture/` |
| Long check results, screenshots, logs worth keeping | `evidence/<task id>/` |
| Release records | `releases/` |
| Operations, backups, incidents | `operations/` |
| Project-specific skills and roles | `skills/`, `roles/` |

Architecture documents describe only what exists; mark a design that is not built
yet as a proposal.

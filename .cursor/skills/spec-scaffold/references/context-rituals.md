# Context rituals

When to update session vs decision layers.

## Start of session

1. Read root `AGENTS.md`
2. Read **`handoff/active.md`** — only when continuing the same task; brand-new conversations skip it
3. Skim relevant `.agents/notes/` for the task area
4. Open task-specific `docs/` pages

## During work

| Event | Update |
|-------|--------|
| Goal or priority shift | `handoff/active.md` |
| Non-trivial decision made | new or updated `.agents/notes/` note |
| Product spec change | `docs/` + `spec-anchor verify` |
| Blocker / lesson learned | note in `.agents/notes/` (not rolling pitfalls file) |

## End of session

- Refresh **上次停在哪** and **下次会话先做什么** in `handoff/active.md`
- Move decided items from `proposed/` → `implemented/` in notes when shipped

## Anti-patterns

- Putting decisions in `handoff/active.md` long-term
- Putting agent scratch in `docs/`
- Engine commands inside `docs/` product specs

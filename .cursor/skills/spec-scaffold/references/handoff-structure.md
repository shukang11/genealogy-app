# Handoff Structure Reference

`handoff/` is **tracked in git**. It is the agent context layer for **switching sessions**, separate from spec docs in `docs/` and private spec-anchor data in `spec-anchor.local/`.

## Layout

```
handoff/
  README.md
  active.md
  ctx/
    index.md
    decisions.md
    pitfalls.md
    scratchpad.md
```

## File roles

| File | Purpose |
|------|---------|
| `README.md` | What handoff is, read order, relation to `docs/` and spec-anchor |
| `active.md` | **Primary context switch entry** — current goal, WIP, stop point, next steps |
| `ctx/index.md` | Map of ctx files; link to `../active.md` |
| `ctx/decisions.md` | Dated decisions with rationale (ADR-lite) |
| `ctx/pitfalls.md` | Reusable lessons; searchable index at top |
| `ctx/scratchpad.md` | Short-lived notes; clear regularly |

## vs other directories

| Directory | Git | Consumed by |
|-----------|-----|-------------|
| `docs/` | yes | Humans, spec-anchor preview |
| `handoff/` | yes | Agents at session start |
| `spec-anchor.local/` | no (gitignore) | spec-anchor annotations |

## Who creates it

- **spec-scaffold** skill only
- **spec-anchor init** does not create or modify `handoff/`

## Read order (for AGENTS.md)

1. `AGENTS.md` (+ `SOUL.md`)
2. `handoff/active.md`
3. `handoff/ctx/*` as needed
4. `docs/README.md`
5. User-pasted annotation clipboard from spec-anchor preview

## Migration from `docs/llm_ctx/`

Move content to `handoff/` per spec-scaffold SKILL.md §5; delete `docs/llm_ctx/` when empty.

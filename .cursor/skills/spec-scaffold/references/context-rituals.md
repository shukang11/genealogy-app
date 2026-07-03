# Context rituals (`handoff/`)

Replaces legacy `docs/llm_ctx/` rituals. All paths are under **`handoff/`** (git tracked).

## Objective

Prevent context loss across sessions without polluting `docs/` or spec-anchor preview.

## Required behaviors

1. Read `AGENTS.md` at session start (+ `SOUL.md` if referenced).
2. **Always read `handoff/active.md` next** — primary context switch.
3. Read `handoff/ctx/decisions.md` when the task depends on past choices.
4. Use `docs/README.md` to find spec docs; use **spec-anchor dev** to preview `docs/`.
5. Update `handoff/active.md` after meaningful progress.
6. Append decisions to `handoff/ctx/decisions.md` with date and rationale.
7. Keep `handoff/ctx/scratchpad.md` short; clear when done.
8. Update `handoff/ctx/pitfalls.md` after a real mistake is understood and fixed.

## When to update

| Event | Update |
|-------|--------|
| Session start | `handoff/active.md` (read); refresh "下次会话" if needed |
| After work chunk | `handoff/active.md` checkboxes / stop point |
| Decision made | `handoff/ctx/decisions.md` |
| End of session | `handoff/active.md` "上次停在哪" + "下次会话" |
| High-risk change | skim `handoff/ctx/pitfalls.md` |
| Resolved pitfall | `handoff/ctx/pitfalls.md` |
| Annotation-driven work | user pastes clipboard; then update `active.md` |

## Pitfalls maintenance

Same thresholds as before, but path is `handoff/ctx/pitfalls.md`:

- `0–15` entries: single file + index table
- `15–40`: theme sections in one file
- `40+`: `handoff/ctx/pitfalls/index.md` + theme files

## Anti-patterns

- Putting agent scratch notes in `docs/`
- Recreating `docs/llm_ctx/`
- Long-term plans only in `scratchpad.md` (belongs in `active.md` or `decisions.md`)
- Expecting spec-anchor to read `handoff/` (preview scans `docs/` only)
- Letting `spec-anchor init` create `handoff/` (use **spec-scaffold**)

## spec-anchor annotations

- Storage: `spec-anchor.local/annotations.json` (gitignored)
- Agent intake: **clipboard paste** from preview, not CLI export
- After handling annotations, update `handoff/active.md` to reflect status

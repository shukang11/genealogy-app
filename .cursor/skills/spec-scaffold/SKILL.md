---
name: spec-scaffold
description: >-
  Initialize or revise project docs (docs/ specs) and handoff/ agent context
  (handoff/active.md, handoff/ctx/). Use when creating doc skeleton, architecture
  docs, or LLM session continuity. handoff/ is tracked in git. Run before
  spec-anchor init for preview. Bundled with spec-anchor engine (spec-anchor + spec-scaffold).
---

# spec-scaffold

## Overview

Create or refine:

- **`docs/`** — committed spec/architecture/product markdown (human-facing; later previewed via spec-anchor)
- **`handoff/`** — committed agent context for **session switching** (`active.md` + `handoff/ctx/`)

**Do not** put `llm_ctx` under `docs/`. Agent memory lives in **`handoff/ctx/`** (replaces legacy `docs/llm_ctx/`).

**spec-anchor init does not create `handoff/`** — that is this skill's job.

## When to use

- New repo needs docs + handoff layout
- Migrating `docs/llm_ctx/` → `handoff/ctx/`
- Revising `AGENTS.md` startup read order

## Workflow

### 1) Scan the repository

- Existing `docs/`, `handoff/`, `AGENTS.md`, `site.config.yaml`
- If `docs/llm_ctx/` exists, plan migration to `handoff/ctx/` (do not leave both)

### 2) Create or update `handoff/` (in git)

Required layout — see `references/handoff-structure.md`:

```text
handoff/
  README.md       # purpose, read order, link to docs/
  active.md       # session entry (always read on context switch)
  ctx/
    index.md
    decisions.md
    pitfalls.md
    scratchpad.md
```

- **`handoff/active.md`** — current goal, in-progress, where you stopped, next session steps
- **`handoff/ctx/`** — durable agent memory (decisions, pitfalls, scratchpad)
- **All of `handoff/` is tracked in git** (no gitignore for handoff)

Use templates in `references/handoff-templates.md` when creating files.

### 3) Create or update `docs/` (spec only)

- Require `docs/README.md`, `docs/architecture/` per `references/doc-structure.md`
- **Exclude** agent context from `docs/` — no `llm_ctx/`, no `handoff/`
- `docs/README.md` links only spec/architecture/product docs

### 4) Update `AGENTS.md`

Startup read order (explicit):

1. `AGENTS.md` (+ `SOUL.md` if present)
2. **`handoff/active.md`**
3. `handoff/ctx/decisions.md` if task needs history
4. `docs/README.md` for spec navigation
5. User-pasted spec-anchor annotation blocks (if any)

Point to spec-anchor for preview: `spec-anchor verify` / `spec-anchor dev` (after `spec-anchor init`).

### 5) Migrate legacy `docs/llm_ctx/`

| Old | New |
|-----|-----|
| `docs/llm_ctx/active-tasks.md` | merge into `handoff/active.md` |
| `docs/llm_ctx/session-notes.md` | merge into `handoff/active.md` |
| `docs/llm_ctx/decisions.md` | `handoff/ctx/decisions.md` |
| `docs/llm_ctx/pitfalls.md` | `handoff/ctx/pitfalls.md` |
| `docs/llm_ctx/scratchpad.md` | `handoff/ctx/scratchpad.md` |
| `docs/llm_ctx/index.md` | `handoff/ctx/index.md` |

Remove empty `docs/llm_ctx/` after migration.

### 6) Update indexes

- `docs/README.md` — all spec docs, **not** handoff
- `handoff/ctx/index.md` — map of ctx files + pointer to `../active.md`

## With spec-anchor (order)

1. **spec-scaffold** (this skill) — `docs/` + `handoff/` + `AGENTS.md`
2. **spec-anchor init** — `site.config.yaml`, `spec-anchor.local/`, project skills (does **not** create handoff)
3. **spec-anchor dev** — preview `docs/` only

Pair with **[spec-anchor](../spec-anchor/SKILL.md)** for preview and annotations after init.

## Output rules

- Concise headings; language-agnostic unless project specifies
- Enforce required paths above; optional docs per scope
- Commit `handoff/` with the rest of the repo

## References

- `references/doc-structure.md` — `docs/` layout
- `references/handoff-structure.md` — `handoff/` layout
- `references/handoff-templates.md` — starter file content
- `references/context-rituals.md` — when to update active/ctx

---
name: spec-scaffold
description: >-
  Revise project docs and agent context after spec-anchor init: restructure
  docs/topics, maintain handoff/active.md and .agents/notes, update AGENTS.md
  read order. Primary path: spec-anchor init first. Bundled with spec-anchor
  engine (spec-anchor + spec-scaffold).
---

# spec-scaffold

## Overview

**Primary path:** run **`spec-anchor init`** — it lays down `docs/` constitution, thin architecture, `docs/topics/`, `handoff/active.md`, `.agents/notes/`, and root `AGENTS.md` (anchor).

Use **this skill** when you need to **revise** the framework `init` created:

- **Restructure** `docs/topics/` — split / merge / re-name topics, keep `topics/README.md` index in sync
- **Maintain** session layer (`handoff/active.md`) and decision layer (`.agents/notes/`)
- **Update** `AGENTS.md` read order after structural changes

Decisions live in **`.agents/notes/`**; session state in **`handoff/active.md` only**.

## When to use

- Topic boundaries drift and `docs/topics/` needs split / merge / re-naming
- `handoff/active.md` / `.agents/notes/` need cleanup or lifecycle moves
- `AGENTS.md` read order is stale after structural changes

## Workflow

### 1) Scan the repository

- `site.config.yaml`, `docs/`, `handoff/`, `.agents/notes/`, root `AGENTS.md`
- If framework files missing → run `spec-anchor init` first (idempotent)

### 2) Session layer (`handoff/active.md`)

- Same-task, cross-session handoff — read when continuing the same task; **skip for brand-new conversations** (model decides)
- Refresh 当前目标 / 进行中 / 上次停在哪 / 下次会话先做什么

### 3) Decision layer (`.agents/notes/`)

- One note per non-trivial decision: `proposed|implemented|rejected|archived/yyyy-mm-dd-topic.md`
- Move shipped decisions `proposed/` → `implemented/`; archive frozen history
- Pitfalls become notes (or sections in a note)
- Format: `.agents/notes/README.md`

### 4) Spec layer (`docs/`)

- Product specs only — see `references/doc-structure.md`
- **`docs/topics/<kebab-case>/README.md`** 为唯一真源；`architecture.md` §4 只链 topics
- `docs/AGENTS.md` is the docs constitution (excluded from preview)

### 4b) Restructure topics

1. Group / merge `docs/topics/` by domain; kebab-case directory names
2. Each topic keeps `README.md`（范围、行为契约、失败与边界）— see `topics/README.md` 新建指引
3. Keep `topics/README.md` index and `architecture.md` §4 links in sync
4. Run **`spec-anchor verify`** after restructuring

### 5) Update `AGENTS.md`

Startup read order:

1. `AGENTS.md`
2. **`handoff/active.md`**（续同一任务时读；全新任务跳过）
3. Relevant `.agents/notes/**/*.md`
4. `docs/README.md` → `docs/architecture.md` → `docs/topics/` → task-specific specs

## With spec-anchor (order)

1. **`spec-anchor init`** — framework + topics + config + skills
2. **spec-scaffold** (this skill) — revise topics / maintain active + notes
3. **`spec-anchor dev`** — preview `docs/` (not notes / handoff / `docs/AGENTS.md`)

## Output rules

- Concise headings; language-agnostic unless project specifies
- Commit `handoff/active.md` and `.agents/notes/` with the repo
- Run `spec-anchor verify` after changes

## References

- `references/doc-structure.md` — `docs/` layout
- `references/handoff-structure.md` — session vs decision split
- `references/handoff-templates.md` — `handoff/active.md` starter
- `references/context-rituals.md` — when to update active / notes

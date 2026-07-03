# Documentation Structure Reference (`docs/`)

Spec and architecture markdown only. **Agent context is not here** — use `handoff/` (see `handoff-structure.md`).

## Required Directories

- `docs/architecture/`
- `handoff/` (created by spec-scaffold, not under `docs/`)

## Required Documents (`docs/`)

Listed in `docs/README.md`:

- `docs/README.md` — navigation to **spec** docs only (no handoff links required in preview index)
- `docs/roadmap.md` — optional but recommended
- `docs/architecture/overview.md` — goals + tech stack
- `docs/architecture/data-models.md` — core data/feature design

## Required Documents (repo root)

- `AGENTS.md` — startup ritual; must reference `handoff/active.md`
- `SOUL.md` — optional principles (canonical if present)

## Standard Layout (`docs/`)

```
docs/
  README.md
  roadmap.md
  architecture/
    overview.md
    data-models.md
    ui-design.md          # optional
    directory-guide.md    # optional
  product/
    features.md           # optional
  modules/
    README.md             # optional
```

## Do not place in `docs/`

- `llm_ctx/` or `llm/` — **deprecated**; use `handoff/ctx/`
- `handoff/` — lives at **repository root**
- `index.html`, site shells, build artifacts
- Content that should only appear in spec-anchor preview nav as spec — keep agent notes in `handoff/`

## Responsibilities

| Path | Role |
|------|------|
| `docs/README.md` | Index of committed specification documents |
| `docs/architecture/*` | System structure and design |
| `docs/product/*` | Feature scope and user value |
| `handoff/` | Agent session context (separate reference) |

## AGENTS and principles

- `SOUL.md` / `MANIFESTO.md` — canonical principles when used
- `AGENTS.md` — execution rules; read `handoff/active.md` after AGENTS/SOUL
- Long-lived principles stay out of `handoff/ctx/scratchpad.md`

## Naming

- kebab-case for doc files: `data-models.md`
- Module specs: `docs/modules/<name>.md` when needed

## Optional extensions

- `docs/quality/`, `docs/research/`, `docs/policies/` — per project scope

## Pitfalls

Engineering pitfalls live in **`handoff/ctx/pitfalls.md`**, not under `docs/`. See `context-rituals.md` for maintenance rules.

# Documentation Structure Reference (`docs/`)

Product and architecture markdown only. **Agent context is not here.**

## Layout

`docs/topics/<kebab-case>/` 为产品规格唯一真源。`spec-anchor init` 铺 `topics/README.md` 索引与 `architecture.md`；topic 目录按 `topics/README.md` 新建指引自建。

```
docs/
  AGENTS.md             # constitution (excluded from preview)
  README.md             # spec index
  architecture.md       # thin map; §4 links to topics only
  topics/
    README.md           # topic index + boundaries
    <kebab-case>/
      README.md         # reference (required; create per topics/README.md)
      cookbook.md       # optional how-to
      _generated/       # optional; do not hand-edit
```

## Do not place in `docs/`

- `overview.md` — **deprecated**; use `architecture.md` + topics
- `llm_ctx/` or `llm/` — not in the current layout; decisions live in `.agents/notes/`
- `handoff/` — lives at **repository root** (`handoff/active.md` only)
- `.agents/notes/` — decision records (not previewed)
- `modules/` or `subsystems/` — use **`topics/`**
- Engine mechanics in product specs

## Responsibilities

| Path | Role |
|------|------|
| `docs/README.md` | Index of specification documents |
| `docs/architecture.md` | System map — link down, do not compress module detail |
| `docs/topics/<kebab-case>/` | Product behavior per domain |
| `.agents/notes/` | Why decisions were made |
| `handoff/active.md` | Current session goal and progress |

## Naming

- kebab-case topic directories: `billing`, `user-auth`
- Topic reference file: `topics/<kebab-case>/README.md`

## Pitfalls

Engineering pitfalls belong in **`.agents/notes/`**, not rolling `pitfalls.md` files.

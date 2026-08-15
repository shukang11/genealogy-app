# Handoff structure (session layer)

`handoff/` holds **session handoff** context only — same-task, cross-session. **Decisions** live in `.agents/notes/`. Brand-new conversations on a different task do not need to read it; the model decides.

## Layout (current)

```text
handoff/
  active.md       # same-task handoff — read when continuing the same task
```

**Do not create** `handoff/ctx/`.

## vs `.agents/notes/`

| Layer | Path | Holds |
|-------|------|-------|
| Session | `handoff/active.md` | Same-task handoff: goal, in-progress, where you stopped |
| Decision | `.agents/notes/{lifecycle}/yyyy-mm-dd-topic.md` | Why, alternatives, consequences |

## vs `docs/`

| Path | In preview? | Content |
|------|-------------|---------|
| `docs/*.md` | Yes (except excluded) | Product specs |
| `docs/AGENTS.md` | No | Docs constitution |
| `handoff/active.md` | No | Agent session state |
| `.agents/notes/` | No | Decision records |

## Git

Track `handoff/active.md` in git. Do not gitignore `handoff/`.

> 引擎仓例外：`.gitignore` 全局忽略 `handoff/`，但已豁免 `packages/cli/templates/**/handoff/`（init 模板）。消费者项目不要照抄全局忽略。

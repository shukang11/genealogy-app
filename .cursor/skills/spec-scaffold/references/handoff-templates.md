# Handoff file templates

Copy and adapt when creating a new `handoff/` tree.

## handoff/README.md

```markdown
# Handoff

Agent context for session switching. **Not** part of spec-anchor preview (`docs/` is specs only).

## Read order

1. [active.md](./active.md) — start here every session
2. [ctx/index.md](./ctx/index.md) — decisions, pitfalls, scratchpad
3. [../docs/README.md](../docs/README.md) — specification index

## Preview

After `spec-anchor init`: `spec-anchor dev` previews `docs/` only.

## Annotations

Private anchors: `spec-anchor.local/annotations.json` (gitignored). Paste copies from preview into the agent chat.
```

## handoff/active.md

```markdown
# Active

## 当前目标

（一句话描述本阶段要达成什么）

## 进行中

- [ ] 

## 上次停在哪

- 文件/模块：
- 状态：
- 未决问题：

## 下次会话先做什么

1. 
```

## handoff/ctx/index.md

```markdown
# Context index

Session entry: [../active.md](../active.md)

| File | Use |
|------|-----|
| [decisions.md](./decisions.md) | Dated decisions |
| [pitfalls.md](./pitfalls.md) | Lessons learned (search index at top) |
| [scratchpad.md](./scratchpad.md) | Ephemeral notes — clear often |
```

## handoff/ctx/decisions.md

```markdown
# Decisions

| Date | ID | Decision | Rationale |
|------|-----|----------|-----------|
| YYYY-MM-DD | D001 | | |
```

## handoff/ctx/pitfalls.md

```markdown
# Pitfalls

| ID | Topic | Keywords | Severity | Updated |
|----|-------|----------|----------|---------|
| P001 | | | | |

## P001 — Title

- **Scenario**:
- **Symptom**:
- **Root cause**:
- **Correct approach**:
```

## handoff/ctx/scratchpad.md

```markdown
# Scratchpad

Ephemeral. Clear when done or at end of session.

-
```

# Handoff file templates

Use when creating or refreshing session context. **Decisions** use `.agents/notes/` — not templates here.

## handoff/active.md

```markdown
# Active — 当前会话

> 切换上下文时先读本文件。只写当前状态与进度；历史进 git 或 `.agents/notes/`。

## 当前目标

（一句话描述本阶段要达成什么）

## 进行中

- [ ] 任务 / 进度 / 卡点

## 上次停在哪

- 文件/模块：
- 状态：
- 未决问题：

## 下次会话先做什么

1. 

## 参考

- [`docs/AGENTS.md`](../docs/AGENTS.md) — 文档宪法
- [`.agents/notes/README.md`](../.agents/notes/README.md) — 决策记录
```

## After init

`spec-anchor init` already creates `handoff/active.md` — edit in place. It is **same-task, cross-session** handoff: read when continuing that task; skip for brand-new conversations.

## Preview

`spec-anchor dev` previews `docs/` only — not `handoff/` or `.agents/notes/`.

## Annotations

Private anchors: `spec-anchor.local/annotations.json` (gitignored). Paste copies from preview into the agent chat.

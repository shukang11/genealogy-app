---
name: spec-anchor
description: >-
  Preview spec docs and HTML prototypes (spec-anchor CLI); annotation clipboard
  workflow for aligning docs, prototypes, and code. Installed via spec-anchor
  skills install. Use ONLY when the user @spec-anchor or pastes a spec-anchor
  annotations block and asks to process it. Not for passive activation.
---

# spec-anchor

阅读 + 关联 + 标记：预览站入口，标注剪贴板对接 Agent。CLI：**`spec-anchor`**（`spec-anchor dev`）。

## 何时加载本 skill

| 加载 | 不加载 |
|------|--------|
| 用户 **@spec-anchor** | 普通写代码 / 改文档 |
| 用户粘贴 `# spec-anchor annotations` 并要求处理 | 仅提到「文档」但未给标注块 |
| 用户明确「按 spec-anchor 标注处理」 | |

剪贴板内 **「技能」** 节与上表一致：未满足条件时 **不要**套用本 skill。

## 前提

- `which spec-anchor` 成功（见 references/path-setup.md）
- `spec-anchor skills check` 通过（项目 `.agents/skills/spec-anchor`）
- 工作在含 `site.config.yaml` 的项目根

## 快速判断

| 情况 | 动作 |
|------|------|
| 无 `site.config.yaml` | `spec-anchor init` |
| 技能缺失 | `spec-anchor skills install` |
| 预览失败 | `spec-anchor verify --verbose` |
| 原型/文档链接 warn | `spec-anchor check-links` 或 `spec-anchor verify` |
| 处理标注剪贴板 | references/annotation-workflow.md |
| 先建文档骨架 | **spec-scaffold**，再 `spec-anchor init` |

## 标注 → Agent

用户从预览「复制选中」后粘贴。含：技能节、解析说明、**Items**、**JSON**（存储真相）。

详见 [annotation-workflow.md](references/annotation-workflow.md)。**无** `annotations export` CLI。

要点：`sourcePath` = 锚点上下文；改文件看 `content` / `links`；文档长 quote 看 **section lines**；原型看 **quote** / `anchor`（`proto-anchor-quote`）。

## 详细参考

- [path-setup.md](references/path-setup.md)
- [annotation-workflow.md](references/annotation-workflow.md)
- [agent-integration.md](references/agent-integration.md)
- [spec-scaffold](../spec-scaffold/SKILL.md)

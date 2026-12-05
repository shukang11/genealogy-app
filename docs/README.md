# 文档

`docs/` 只有两件事：产品规格，以及写产品规格的规则。

| 文件 | 内容 |
|---|---|
| [`SPEC.md`](./SPEC.md) | **产品规格唯一真源**：数据格式（`family.toml`）、5 条校验、链路、成品契约、界面与设计、命令、技术栈、失败边界 |
| [`AGENTS.md`](./AGENTS.md) | 写 `docs/` 的规则（本文件不进产品阅读路径） |

## 规格之外的家

| 想找什么 | 去哪 |
|---|---|
| 视觉规格（字号、间距、色板、图标、组件） | 根 [`DESIGN.md`](../DESIGN.md) |
| 视觉 token（`--sa-*` 唯一声明处） | [`../prototypes/shared/tokens.css`](../prototypes/shared/tokens.css) |
| 决策与提案（为什么这样做） | [`.agents/notes/`](../.agents/notes/README.md) |
| 当前任务与交接 | [`handoff/active.md`](../handoff/active.md) |
| 安装、运行、目录说明 | 根 [`README.md`](../README.md) |
| 数据源与工作流（校准稿、原图、复核清单） | [`handoff/README.md`](../handoff/README.md) |

`docs/` 不放：变更史（进 git / notes）、教程、命令手册（见根 README）、界面实现细节（见 `packages/web`）。

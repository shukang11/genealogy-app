# 文档宪法

本页定义 `docs/` 的写作与分层规则。不进 spec-anchor 预览导航。

## 文档结构

产品规格以 **`docs/topics/<kebab-case>/`** 为唯一真源（`spec-anchor init` 铺 topics/ 索引与边界）。`architecture.md` §4 扩展点只链 topics；不用 `modules` / `subsystems` 命名。

`spec-anchor verify` 检查 topics 结构与 note 正文骨架：topic 参考文件为 `00-index.md`（复制 `topics/_example/` 骨架，须含 `## 范围`、`## 行为契约`、`## 相关链接`）；note（`proposed`/`implemented`/`rejected`）骨架见 `.agents/notes/README.md`。

## 八条军令

1. **每个事实一个家**；复述改为链接。`architecture.md` 只导航，不写操作级细则。
2. **先判 tutorial 还是 reference**；两者分开，不要混在一篇里。
3. **写当前状态**。变更史进 git 或 `.agents/notes/`；不要写「以前 / 现在改成」。
4. **非平凡改动**同变更新增或更新一篇 `.agents/notes/`（`proposed` / `implemented` / `rejected`）。
5. **会话状态**只写 `handoff/active.md`（同任务多会话的交接上下文；**全新任务的新对话不需要读它**）；不要再建 `handoff/ctx/`。
6. **`docs/` 产品规格**禁止出现 spec-anchor、预览命令、`_template.html` / `_tokens.css` 等引擎字样。
7. **注释与公开文档**写完整契约（行为、失败、所有权），不写推理过程与测试走读。
8. **链接用相对 Markdown 路径**；改名必须同变更修完全部入链。

## 分层

| 路径 | 职责 |
|------|------|
| `docs/README.md` | 规格文档索引 |
| `docs/architecture.md` | 薄总图：组成、主链路、扩展点表 |
| `docs/topics/<kebab-case>/` | 产品规格唯一真源 |
| `.agents/notes/` | 决策与提案 |
| `handoff/active.md` | 同任务多会话交接（续同一任务时读） |

## 参考

- 根 [`AGENTS.md`](../AGENTS.md) — 项目级 Agent 约定
- [`.agents/notes/README.md`](../.agents/notes/README.md) — Note 格式与生命周期

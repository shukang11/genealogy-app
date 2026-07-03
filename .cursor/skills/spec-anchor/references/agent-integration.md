# Agent 工具对接

## 原则

1. 项目技能在 `.agents/skills/`（`spec-anchor skills install`）
2. 标注经用户**粘贴剪贴板**进入上下文；**无** export CLI
3. **spec-anchor 显式激活**：@spec-anchor 或用户要求处理标注块；勿被动加载
4. 改完后 `spec-anchor verify`（链接问题见 warn；原型页间跳转须 `<a href>` 指向已登记的 `prototypes/*.html`）

## Cursor

1. 用户粘贴 `# spec-anchor annotations` 并 @spec-anchor（或明确要求）
2. 读取 `.cursor/skills/spec-anchor` 或 `.agents/skills/spec-anchor`
3. 按 [annotation-workflow.md](./annotation-workflow.md) 解析 JSON；Items 中 **section lines** 优先于超长 quote
4. 改 `docs/` / `prototypes/` / `links` 路径
5. 提醒用户侧栏 resolve；更新 `handoff/active.md`（若有）

## Codex / pi-agent

- 会话前可选：`spec-anchor skills check` && `spec-anchor verify`
- 输入 = 用户粘贴的 Markdown + JSON，非管道 export

## 与 spec-scaffold

- 文档结构 → **spec-scaffold**（`handoff/`）
- 预览与标注 → **spec-anchor**（显式触发时）

## 不要

- 未 @spec-anchor 时自动套用标注解析规则
- 在消费者项目 `npm i spec-anchor`
- 把 `sourcePath` 当成唯一要改的文件而忽略 `links`

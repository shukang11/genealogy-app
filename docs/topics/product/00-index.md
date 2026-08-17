---
nav:
  title: 产品定位与技术
  order: 30
---

# 产品定位与技术

## 范围

本 topic 定义产品定位与技术栈：双层用户模型、核心价值主张与当前依赖选型。数据模型见 [data-model/](../data-model/00-index.md)，处理流水线见 [pipeline/](../pipeline/00-index.md)，成品输出见 [artifacts/](../artifacts/00-index.md)。

### 双层用户模型

产品面向两类用户，职责与工具完全分离：

**维护者（Hammer User）**——家族中懂技术的成员（1~2 人）。

- 职责：收集资料，按 TOML 格式录入数据，运行 CLI 生成成品。
- 工具：VS Code、命令行、Git。

**家族成员（Nail User）**——广泛的家族亲属（10~100 人）。

- 职责：阅读、浏览、回忆；只读访问，不承担数据录入。
- 工具：浏览器（HTML）、PDF 阅读器、手机。

数据录入与流水线的行为细节见 [data-model/](../data-model/00-index.md) 与 [pipeline/](../pipeline/00-index.md)；成品输出的形态与扩展见 [artifacts/](../artifacts/00-index.md)。

### 核心价值主张

> 不要做成又一个族谱软件，要做族谱的「编译器」。

产品按三条原则运行：

- **本地优先**：数据永不离线，保证隐私与百年的可访问性。
- **回忆触发器**：族谱不仅是名单，更是故事的载体。
- **专业输出**：将数据编译为精美、交互性强的 HTML 应用。

### 技术栈（当前状态）

| 类别 | 库 | 用途 |
| :--- | :--- | :--- |
| 运行时/包管理/测试 | Bun | 运行时 + 包管理器 + 测试框架 |
| 语言 | TypeScript | 全部代码，`strict: true` |
| CLI 参数 | cac | 命令行参数解析 |
| CLI 界面 | Ink (React) | 交互式终端组件（进度条、选择列表） |
| 数据验证 | Zod | 运行时类型验证和模式定义 |
| 数据输入 | smol-toml | TOML 解析（用户数据格式） |
| 本地服务器 | Hono | 本地预览服务器 |
| HTML 模板 | React/JSX + react-dom/server | 服务端渲染生成 HTML |
| 文件监听 | chokidar | 开发模式热重载 |

> 技术栈的整体迁移决策与选型理由见 [2026-05-30-typescript-migration](../../../.agents/notes/implemented/2026-05-30-typescript-migration.md)；本表只维护当前已落地的依赖清单。

TypeScript 严格模式负责编译期检查；运行时边界（TOML 输入）由 Zod 验证。TOML 数据经 smol-toml 解析、Zod 验证后进入流水线，流水线行为见 [pipeline/](../pipeline/00-index.md)。

## 行为契约

- **类型安全分工**：TypeScript `strict: true` 负责编译期检查；Zod 负责运行时边界（TOML 输入）验证，二者职责不互换。
- **数据流**：TOML 数据经 smol-toml 解析、Zod 验证后进入 [pipeline/](../pipeline/00-index.md) 的流水线，产出见 [artifacts/](../artifacts/00-index.md)。

## 失败与边界

- **用户模型边界**：维护者角色要求技术能力（VS Code、命令行、Git），产品不为非技术用户提供图形化录入界面；家族成员只读，规模按 10~100 人设计。
- **本地优先边界**：数据永不离线，无云端依赖；隐私与可访问性以本地文件为保障。
- **技术栈边界**：
  - TypeScript `strict: true` 适用于全部代码；运行时边界数据由 Zod 验证。
  - chokidar 热重载仅作用于开发模式；Hono 服务器仅服务于本地。
  - 渲染与输出的行为、失败与扩展点见 [artifacts/](../artifacts/00-index.md)。

## 相关链接

- [data-model/](../data-model/00-index.md) — 核心数据模型
- [pipeline/](../pipeline/00-index.md) — 数据与处理流水线
- [artifacts/](../artifacts/00-index.md) — 成品输出与扩展
- [2026-05-30-typescript-migration](../../../.agents/notes/implemented/2026-05-30-typescript-migration.md) — 技术栈迁移决策

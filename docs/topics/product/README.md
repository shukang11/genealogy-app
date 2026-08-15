# 产品与技术

## Problem

本 topic 定义产品定位与技术栈：双层用户模型、核心价值主张与依赖选型。数据与流水线见 [pipeline/](../pipeline/README.md)，成品输出见 [artifacts/](../artifacts/README.md)。

### 双层用户模型

产品面向两类用户，职责与工具完全分离：

**维护者（Hammer User）**——家族中懂技术的成员（1~2 人）。

- 职责：收集资料，按 TOML 格式录入数据，运行 CLI 生成成品。
- 工具：VS Code、命令行、Git。

**家族成员（Nail User）**——广泛的家族亲属（10~100 人）。

- 职责：阅读、浏览、回忆；只读访问，不承担数据录入。
- 工具：浏览器（HTML）、PDF 阅读器、手机。

数据录入与流水线的行为细节见 [pipeline/](../pipeline/README.md)；成品输出的形态与扩展见 [artifacts/](../artifacts/README.md)。

### 核心价值主张

> 不要做成又一个族谱软件，要做族谱的「编译器」。

产品按三条原则运行：

- **本地优先**：数据永不离线，保证隐私与百年的可访问性。
- **回忆触发器**：族谱不仅是名单，更是故事的载体。
- **专业输出**：将数据编译为精美、交互性强的 HTML 应用。

### 技术栈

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

**选型理由**

- **Bun**：极快启动速度、原生 TypeScript 支持、内置 bun:test。
- **TypeScript（`strict: true`）**：编译期类型安全。

TypeScript 严格模式负责编译期检查；运行时边界（TOML 输入）由 Zod 验证。TOML 数据经 smol-toml 解析、Zod 验证后进入流水线，流水线行为见 [pipeline/](../pipeline/README.md)。

## Alternatives considered

- **通用族谱软件 vs 族谱「编译器」**：否决「又一个族谱软件」的通用产品路线。编译器路线将数据与渲染分离——用户持有数据，产出可独立分发的成品——从而支撑本地优先、回忆触发器与专业输出三条原则。
- **Bun vs Node/Deno**：选择 Bun 作为运行时，因其启动速度、原生 TypeScript 支持与内置测试能力，无需额外引入运行时或测试框架。

## 失败与边界

- **用户模型边界**：维护者角色要求技术能力（VS Code、命令行、Git），产品不为非技术用户提供图形化录入界面；家族成员只读，规模按 10~100 人设计。
- **本地优先边界**：数据永不离线，无云端依赖；隐私与可访问性以本地文件为保障。
- **技术栈边界**：
  - TypeScript `strict: true` 适用于全部代码；运行时边界数据由 Zod 验证，二者职责不互换。
  - chokidar 热重载仅作用于开发模式；Hono 服务器仅服务于本地。
  - 渲染与输出的行为、失败与扩展点见 [artifacts/](../artifacts/README.md)。

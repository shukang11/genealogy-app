# AI 协作宪章 (AGENTS.md)

## 1. 核心原则 (Prime Directives)

1.  **本地优先 (Local-First)**: 数据及其处理过程完全在用户本地完成，不依赖任何云服务，确保绝对的隐私和永久可用性。
2.  **内容与形式分离**: 维护者（Hammer User）专注于结构化数据的录入（TOML），工具负责生成精美的成品供最终用户（Nail User）查看。
3.  **回忆触发器**: 族谱不仅仅是数据，更是触发家族回忆的媒介。设计应注重情感连接，而非单纯的数据展示。
4.  **KISS (Keep It Simple, Stupid)**: 避免过度设计。作为命令行工具，保持输入输出的简洁清晰。
5.  **开源共享**: 这里的代码和设计旨在服务社区，保持代码的可读性和可维护性。

## 2. 技术栈清单 (Tech Stack)

本项目采用 **TypeScript** 作为核心开发语言，基于 **Bun** 运行时构建全栈应用。

| 类别 | 技术选择 | 说明 |
| :--- | :--- | :--- |
| **Runtime** | Bun | JavaScript/TypeScript 运行时和包管理器 |
| **Workspace** | Bun workspaces | `packages/*` 模式管理 4 个独立包 |
| **CLI Framework** | cac + Ink (React) | 命令行界面和交互式终端组件 |
| **Data Validation** | Zod | 运行时类型验证和模式定义 |
| **Web Server** | Hono | 轻量级 Web 框架 |
| **Templating** | React/JSX | HTML 生成模版引擎 |
| **Configuration** | TOML (smol-toml) | 用户数据输入格式 |
| **Testing** | bun:test | 内置测试框架 |

## 3. 开发规范 (Development Guidelines)

### 代码风格
- 使用 TypeScript 严格模式 (`strict: true`)。
- 优先使用 `const` 和 `let`，避免 `var`。
- 函数和复杂逻辑必须包含 JSDoc 注释。
- 遵循项目已有的目录结构 (`packages/cli/src/`, `packages/core/src/`, `packages/renderer/src/` 等)。

### 提交规范
- 提交信息应清晰描述改动内容（例如：`feat: add pdf generation`, `fix: validation logic`）。

### 跨包依赖
- 包间引用使用 `workspace:*` 模式（例如 `@genealogy/core`）。
- Bun 会自动解析本地 `packages/` 目录下的对应包，无需手动配置路径。

### 核心工作流
- **安装依赖**: `bun install`
- **运行测试**: `bun test`
- **初始化**: `genealogy init <project_name>`
- **验证**: `genealogy validate`
- **生成**: `genealogy generate`
- **预览**: `genealogy web`

## 4. 上下文导航
- **当前任务**: 请查阅 `docs/llm_ctx/active-tasks.md`
- **架构决策**: 请查阅 `docs/llm_ctx/decisions.md`
- **系统设计**: 请查阅 `docs/architecture/system-overview.md`

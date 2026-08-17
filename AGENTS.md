# AI 协作宪章 (AGENTS.md)

## 1. 核心原则 (Prime Directives)

1.  **本地优先 (Local-First)**: 数据及其处理过程完全在用户本地完成，不依赖任何云服务，确保绝对的隐私和永久可用性。
2.  **内容与形式分离**: 维护者（Hammer User）专注于结构化数据的录入（TOML），工具负责生成精美的成品供最终用户（Nail User）查看。
3.  **回忆触发器**: 族谱不仅仅是数据，更是触发家族回忆的媒介。设计应注重情感连接，而非单纯的数据展示。
4.  **KISS (Keep It Simple, Stupid)**: 避免过度设计。作为命令行工具，保持输入输出的简洁清晰。
5.  **开源共享**: 这里的代码和设计旨在服务社区，保持代码的可读性和可维护性。

## 2. 技术栈清单 (Tech Stack)

本项目采用 **TypeScript** 作为核心开发语言，基于 **Bun** 运行时构建全栈应用。详细选型理由和依赖列表见 [`docs/topics/product/00-index.md`](./docs/topics/product/00-index.md)。

| 类别 | 技术选择 |
| :--- | :--- |
| **Runtime** | Bun |
| **Workspace** | Bun workspaces |
| **CLI Framework** | cac + Ink (React) |
| **Data Validation** | Zod |
| **Web Server** | Hono |
| **Templating** | React/JSX |
| **Configuration** | TOML (smol-toml) |
| **Testing** | bun:test |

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

- **当前任务**: `handoff/active.md`
- **架构决策**: `.agents/notes/`
- **系统设计**: `docs/architecture.md`
- **开始会话**: 先读 `AGENTS.md`，然后读 `handoff/active.md`

<!-- spec-anchor:docs-framework -->

## 开工读序

1. 本文件
2. **`handoff/active.md`** — 同任务多会话的交接上下文：继续**同一任务**时先读；**全新任务的新对话不需要读**（由模型判断）
3. **`docs/AGENTS.md`** — 文档宪法：`docs/` 的职责、分层与写作规则（**动 `docs/` 前先读**）
4. 与任务相关的 `.agents/notes/**/*.md` — 决策记录
5. `docs/README.md` → `docs/architecture.md` → `docs/topics/<kebab-case>/` → 具体规格

产品规格一律写进 `docs/`；`docs/` 里放什么、怎么分层、写作规则，**以 [`docs/AGENTS.md`](docs/AGENTS.md) 为准**，本文件不重复。

## 目录分工

| 路径 | Git | 用途 |
|------|-----|------|
| `docs/` | 是 | 产品规格 Markdown（spec-anchor 预览；职责见 `docs/AGENTS.md`） |
| `prototypes/` | 可选 | HTML 原型；有界面时从 `_template.html` 复制 |
| `handoff/active.md` | 是 | **同任务多会话交接**（续同一任务时读；全新任务跳过） |
| `.agents/notes/` | 是 | 决策记录（proposed / implemented / rejected / archived） |
| `.agents/skills/` | 是 | 项目内 Agent 技能 |

<!-- /spec-anchor:docs-framework -->

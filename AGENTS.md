# AI 协作宪章 (AGENTS.md)

## 1. 核心原则 (Prime Directives)

1.  **本地优先 (Local-First)**: 数据及其处理过程完全在用户本地完成，不依赖任何云服务，确保绝对的隐私和永久可用性。
2.  **内容与形式分离**: 维护者（Hammer User）专注于结构化数据的录入（TOML），工具负责生成精美的成品供最终用户（Nail User）查看。
3.  **回忆触发器**: 族谱不仅仅是数据，更是触发家族回忆的媒介。设计应注重情感连接，而非单纯的数据展示。
4.  **KISS (Keep It Simple, Stupid)**: 避免过度设计。作为命令行工具，保持输入输出的简洁清晰。
5.  **开源共享**: 这里的代码和设计旨在服务社区，保持代码的可读性和可维护性。

## 2. 技术栈清单 (Tech Stack)

**单包纯 TypeScript**：一个 `package.json`、一个 `tsconfig.json`，没有 workspace 分包，没有前端框架。详细契约见 [`docs/SPEC.md`](./docs/SPEC.md)。

| 类别 | 技术选择 |
| :--- | :--- |
| **Runtime** | Bun（运行、打包 `bun build`、测试 `bun:test`） |
| **语言** | TypeScript（`strict: true`），`src/` 下不含 JSX |
| **CLI Framework** | cac（命令注册）+ 纯函数命令（`(args, ctx) => 退出码`） |
| **数据格式** | TOML 单文件 `family.toml`（smol-toml 解析，手写序列化） |
| **校验** | 自研 5 条结构规则（`src/core/family.ts`） |
| **模板** | 纯 TS 字符串模板（`src/renderer/`），无 React / SSR |
| **PDF** | `generate --pdf` → Node 子进程 + Playwright Chromium |
| **测试** | bun:test（`tests/core`、`tests/cli`、`tests/renderer`） |

## 3. 开发规范 (Development Guidelines)

### 代码风格
- 使用 TypeScript 严格模式 (`strict: true`)。
- 优先使用 `const` 和 `let`，避免 `var`。
- 函数和复杂逻辑必须包含 JSDoc 注释；注释写「为什么」，不复述代码。
- 分层只有三处：`src/core/`（数据 + 输出）、`src/renderer/`（字符串模板）、`src/cli/`（命令）。
- 写操作一律是纯函数：`Family` 进、新 `Family` 出，不读盘不写盘（落盘只在 `src/cli/` 里发生）。

### 提交规范
- 提交信息应清晰描述改动内容（例如：`feat: add pdf generation`, `fix: validation logic`）。

### 模块依赖
- 单向：`cli → renderer → core`，`core` 不反向依赖。
- 跨模块引用走 `src/core/index.ts` 的公开面，不从内部文件深引。

### 核心工作流
- **安装依赖**: `bun install`
- **运行测试**: `bun test`
- **初始化**: `genealogy init <name>`
- **录人**: `genealogy add <name> --father <id>` / `--spouse <id>` / `--gen <n>`（断代才用）
- **改人 / 删人**: `genealogy edit <id> …`、`genealogy rm <id> [-f]`
- **查人**: `genealogy find <query>`、`genealogy show <id>`
- **验证**: `genealogy validate`
- **生成**: `genealogy generate [--pdf]`
## 4. 上下文导航

- **当前任务**: `handoff/active.md`
- **架构决策**: `.agents/notes/`
- **系统设计**: `docs/SPEC.md`（数据格式、校验、链路、成品契约）
- **代码地图**: 见本文件 §5 目录分工
- **开始会话**: 先读 `AGENTS.md`；续同一任务再读 `handoff/active.md`

<!-- spec-anchor:docs-framework -->

## 开工读序

1. 本文件
2. **`handoff/active.md`** — 同任务多会话的交接上下文：继续**同一任务**时先读；**全新任务的新对话不需要读**（由模型判断）
3. **`docs/AGENTS.md`** — 文档宪法：`docs/` 的职责、分层与写作规则（**动 `docs/` 前先读**）
4. 与任务相关的 `.agents/notes/**/*.md` — 决策记录
5. `docs/README.md` → `docs/SPEC.md`（唯一一页产品规格）

产品规格一律写进 `docs/`；`docs/` 里放什么、怎么分层、写作规则，**以 [`docs/AGENTS.md`](docs/AGENTS.md) 为准**，本文件不重复。

## 目录分工

| 路径 | 用途 |
|------|------|
| `src/core/` | `family.ts`（格式 / 索引 / 5 条校验 / 统计）、`edit.ts`（纯函数写操作）、`project.ts`（文件入口 + 照片 + 版本）、`output.ts`（HTML / PDF 插件） |
| `src/renderer/` | 纯 TS 字符串模板：`index.ts`（融合版世代名录 + PDF 分派）、`page.ts`（骨架 / 顶栏 / 世代跳转 / 抽屉）、`family-view.ts`（`window.familyData` 契约）、`pdf.ts`、`person-panel.ts`（抽屉脚本真源）、`birth-order.ts` |
| `src/cli/` | `main.ts`（cac 注册 + 分派）、`io.ts`（上下文 / 参数 / 读改写）、`commands/project.ts`、`commands/people.ts` |
| `assets/` | 导出站静态资产（唯一真源）：`css/`、`js/`、`vendor/` |
| `tests/` | bun:test：`core/`、`cli/`、`renderer/` |
| `docs/` | 产品规格 Markdown（职责见 `docs/AGENTS.md`） |
| `fixtures/` | 端到端样例项目（`bun test` 用） |
| `ocr/` | 谱页 OCR 实验（独立子项目，不参与构建） |
| `.agents/notes/` | 决策记录（proposed / implemented / rejected / archived） |
| `handoff/active.md` | **同任务多会话交接**（续同一任务时读；全新任务跳过） |
| `.agents/skills/` | 项目内 Agent 技能 |

## 演进原则

1. 证据优于叙述：「做过了」要指向别人能复核的产物
2. 挂在必然动作上：没接在提交、合并、发版、审查上的检查等于不存在
3. 判据先于规则：触发条件要判断的，同时给判据
4. 同一个坑最多踩两次：第二次出现就升格成检查
5. 实现者不验收自己：对手优先是机器，不是实现会话自己去派的人
6. 每个机制都要挣到位置：删掉没人发现的就删
7. 人在关口，只答问题

每条的检验问题与用法见 `.agents/skills/spec-anchor/references/evolution-principles.md`（`spec-anchor skills install` 安装）。

## 技能入口

修 bug → `diagnosing-bugs`；审查改动 → `code-review`；术语与状态机 → `domain-modeling`；固化决议 → `to-spec`；探路原型 → `prototype`。均由 `spec-anchor skills install` 装进 `.agents/skills/`，项目内不改写。

## 修复提交

标题以 `fix` 开头的提交，带一个在父提交上红、在本提交上绿的测试；写不了测试的，提交信息带 `Tested: <怎么验证的>`。提交前要全绿的命令，由项目在本文件锚段之外的「项目检查」一节声明。

<!-- /spec-anchor:docs-framework -->

## 项目检查

提交前要全绿的命令（由项目填写，一行一条）：

- `bun test`
- `bunx tsc --noEmit`

> `spec-anchor verify` 已摘除（上游 2026-10-20 起废弃该引擎，本机 `sanchor` 为残留 dist，跑不了）。docs 入链检查暂无机器守卫，见 `handoff/active.md` 的 backlog。

### 提交时自动跑（`.githooks/`）

```bash
git config core.hooksPath .githooks   # 每个 clone 做一次（.git/hooks 不入库，所以钩子目录进仓库）
```

- `pre-commit`：依次跑上面那些命令；`bun` 缺失一律拦。
- `commit-msg`：校验修复提交的证据（见下）。

环境前提（实测）：

- **PDF 相关测试要 PATH 里有 `node`**（`src/core/output.ts` 直接 `spawn("node", …)` 跑 `pdf-worker.mjs`）；从编辑器/图形客户端的 git 提交可能只有最小 PATH，会在 PDF 那条测试上红。这类环境请从终端提交，或补 PATH 后再提。

逃逸口：`git commit --no-verify`（只在明确知道后果时用）。

### 修复提交的证据判据（补锚段内规则）

标题以 `fix` 开头（大小写不敏感，含 `fix:` / `fix(scope):` / `fix xxx`）的提交，满足其一：

- 带测试改动（`__tests__/` 或 `*.test.ts`）；
- 提交信息里有一行 `Tested: <怎么验证的>`。

**什么算「写不了测试」**：纯样式 / 文案 / 图片资产 / 配置值，或验收只能靠人眼（如外观不变）。这类改动用 `Tested:` 写清怎么验的，不要硬凑一个不测行为的测试。规则出处是锚段内的「修复提交」一节，这里只补判据。

### 单一事实源（本项目）

同一个会变的事实只允许有一个家；下面三处已经单源化，改的时候不要开第二个：

- **视觉 token**：`--sa-*` 只在 `assets/css/tokens.css` 声明；导出站直接消费这一份，`src/` 里**不得再声明**（守卫：`tests/renderer/assets.test.ts`）。
- **人物抽屉脚本**：真源是 `src/renderer/person-panel.ts`，`bun build` 出 `assets/js/person-panel.js`。改源后必须重建并提交，`tests/renderer/person-panel.test.ts` 逐字节比对（含 `assets/` 下其它资产的存在性与 token 引用检查）。
- **工具版本**：只在 root `package.json`；代码读 `TOOL_VERSION`（`src/core/project.ts`），页面与测试不写字面版本号；新建项目的 `family.toml` 初值同源。
- **进度与决策**：当前任务 `handoff/active.md`；决策 `.agents/notes/`；产品规格 `docs/SPEC.md`。不要再建 `document/` 一类的第二套。

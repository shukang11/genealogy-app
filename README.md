# genealogy — 族谱编译器

一个本地优先的族谱编译工具：维护者按世代把家族数据写进 TOML 文件，工具经「解析 → 校验 → 关系推导 → 生成」流水线，编译为可交互的 HTML 族谱（可选 PDF 书册）。数据全程本地，成品面向家族成员阅读。

## 核心功能

- **CLI**：`init` / `generation add` / `validate` / `generate` / `serve` / `web` 等一整套命令
- **维护台（Web）**：`genealogy web` 或 `serve` 起本地维护台——族人录入与编辑、世代管理、数据校验、世系图（D3 交互）、生成输出（HTML/PDF 可选格式与风格、页面内直接预览）
- **多层校验**：L1 项目结构 → L2 数据完整性 → L3 关系一致性
- **PDF 导出**：封面 + 族人名录，无头浏览器打印（需 Node.js + Playwright Chromium）
- **本地优先**：数据与处理全部在本地，无任何云依赖

## 环境要求

- [Bun](https://bun.sh/) 1.0+（运行时 + 包管理器）
- 可选：Node.js（PDF 导出用）、Playwright Chromium（`bunx playwright install chromium`）

## 快速开始

```bash
# 安装依赖
bun install

# 初始化项目（创建 gen01 第一世代）
bun run packages/cli/src/main.tsx init my_family
cd my_family

# 验证数据
bun run ../packages/cli/src/main.tsx validate

# 生成 HTML（+可选 PDF）
bun run ../packages/cli/src/main.tsx generate

# 启动维护台（端口 3000/3001 占用自增）
bun run ../packages/cli/src/main.tsx web
```

> 用 `bun link` 全局链接后可省略前缀，直接 `genealogy init my_family` 等。

一个最小项目：

```
my_family/
├── genealogy.yaml          # 项目配置
├── gen01_my_family/
│   └── persons.toml        # [meta] + [[persons]] + [[relationships]]
└── output/                 # 生成产物（HTML/PDF/资源）
```

## 数据格式（概要）

`persons.toml` 用独立关系模型：人物与关系分开定义，关系只写一次。第 1 世（始祖世代）的默认世代名为「始祖」：

```toml
[meta]
generation_name = "始祖"

[[persons]]
id = "gen01_zhangsan_001"
name = "张三"
gender = "male"
birth_year = 1900

[[relationships]]
type = "parent_child"
parent = "gen01_zhangsan_001"
child = "gen02_zhangwen_001"
```

支持的关系类型：`parent_child` 亲子 / `spouse` 配偶 / `adoption` 过继 / `adoption_out` 出嗣 / `sibling` 兄弟姐妹。字段约束、ID 格式、日期兼容等完整契约见 [docs/topics/data-model](docs/topics/data-model/)。

## 项目结构

```text
packages/
├── cli/        # cac + Ink：init / generation add / validate / generate / serve / web 等命令
├── core/       # 解析（smol-toml+Zod）、模型、关系推导、L1-L3 校验、生成器、资源/图片管线、PDF 输出
├── renderer/   # TemplateRenderer 实现：React/JSX 渲染 HTML 字符串；自带静态资产
└── web/        # 维护台：Hono + React/JSX SSR，读写一律经 core
docs/           # 产品规格（架构总图 + topics 唯一真源），spec-anchor 预览
prototypes/     # HTML 交互原型（对齐审计见 .agents/notes/implemented/2026-08-18-*）
```

跨包依赖使用 `workspace:*`，由 Bun 自动解析本地包路径。

## 开发

```bash
bun test                        # 全部包测试
spec-anchor verify              # 文档链路校验（docs/ + notes）
genealogy init <project_name>   # 本地验收样例：demo_project（不入库）
```

提交前跑 `bun test` + `spec-anchor verify`（已由 `.githooks/` 在提交时自动跑，启用方式见 `AGENTS.md`）；每个任务独立提交（见 `AGENTS.md`）。

**单一事实源**：视觉 token 只在 `prototypes/shared/tokens.css` 声明（维护台经 `/assets/tokens.css` 消费）；工具版本只在 root `package.json`（代码读 `TOOL_VERSION`）。

## 文档

- `docs/`：产品规格与架构（`docs/README.md` 为索引，topic 规格统一 `00-index.md`）
- `handoff/active.md`：当前任务与进度交接
- 决策记录：`.agents/notes/`

## 许可证

MIT License
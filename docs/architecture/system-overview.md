# 系统架构概览 (System Overview)

## 1. 架构模式

本项目采用 **分层架构 (Layered Architecture)** 结合 **Monorepo 多包设计**，将输入处理、核心逻辑和输出生成清晰分离。

```plantuml
@startuml
title 系统架构概览 — 分层架构 + Monorepo 多包设计

component "命令行接口\nCLI Layer" as CLI #lightcyan
component "解析层\nParser Layer" as Parser #lightgreen
component "核心领域层\nCore Domain" as Core #lightyellow
component "生成层\nGenerator Layer" as Gen #lightpink
component "渲染层\nRenderer Layer" as Renderer #lightcoral
component "Web 层\nWeb Layer" as Web #lightsalmon
component "成品文件\nOutput" as Output #lightgrey

actor 用户 as User

User --> CLI : 执行命令
User --> Parser : TOML 文件

CLI --> Parser
CLI --> Core
CLI --> Gen

Parser --> Core : 解析后的数据
Core --> Gen : 验证后的模型
Gen --> Renderer : 模板数据
Renderer --> Output : HTML
Web --> Output : 服务静态文件

note right of CLI : cac + Ink (React)
note right of Parser : smol-toml + Zod
note right of Core : Zod 强类型验证\n关系推导引擎
note right of Gen : 依赖注入 TemplateRenderer
note right of Renderer : React/JSX + react-dom/server
note right of Web : Hono + WebSocket

@enduml
```

一个最小项目的目录结构：

```
my-family/
├── genealogy.yaml          ← 项目配置
├── gen01_第一世/
│   └── persons.toml        ← [meta] + [[persons]] + [[relationships]]
└── gen02_第二世/
    └── persons.toml
```

运行 `genealogy generate` 后，输出产物为 `output/index.html`。项目配置和数据格式的详细规范见 [数据模型](./database-schema.md) 和 [数据流详解](./data-flow.md)。

## 2. 核心模块

### 2.1 命令行接口 (`packages/cli/src/`)
> 对应原架构中的 "9个核心命令实现"

- 基于 `cac` + `Ink` (React) 构建。
- **Core Commands**:
    - `init`: 初始化新项目结构（支持 TOML 模板生成）。
    - `generation add`: 添加新世代目录。
    - `validate`: 执行多层验证（L1 结构 → L2 完整性 → L3 关系一致性）。
    - `generate`: 生成成品（支持 --html）。
    - `serve`: 启动本地预览服务器（HTTP port 3000）。
    - `id`: ID 生成与验证工具（create, validate）。
    - `stats`: 项目统计（人数、关系数）。
    - `template`: 查看和复制内置模板。
    - `dev`: 开发模式（带热重载）。

### 2.2 解析层 (`packages/core/src/`)
- **Parser (`parser.ts`)**: 
    - 负责读取 \`genXX_name/persons.toml\`。
    - 使用 \`smol-toml\` 解析，\`Zod\` 验证。


### 2.3 核心领域层 (`packages/core/src/`)
这是系统的"心脏"，基于 **Zod** 实现强类型验证：

- **Models (`models.ts`)**: 
    - `Person`: 纯净的个人信息模型（不含关系字段）。
    - `Relationship`: 独立关系模型（支持 `adoption_out` 等）。
- **Relationship Resolver (`relationship-resolver.ts`)**: 
    - 实现了基于图的关系推导算法。
    - 支持跨世代 ID 引用解析。
    - 负责将离散的 Relationship 对象"编织"成完整的家族树。
- **Validator (`validator.ts`)**: 
    - **L1 结构验证**: 文件存在性、TOML 格式。
    - **L2 数据完整性**: 必填字段、年份逻辑 (death >= birth)。
    - **L3 关系一致性**: 确保配偶双向引用、无孤儿节点、出嗣逻辑闭环。
- **ID Manager (`id-manager.ts`)**: 
    - 格式：`gen{generation}_{name}_{suffix}`（新格式）或 `geneal_{generation}_{name}_{suffix}`（旧格式，兼容遗留数据）。
    - 保证全局唯一性。


### 2.4 生成层 (`packages/core/src/generator/`)
    - 通过依赖注入接收 `TemplateRenderer` 接口，调用后生成静态 HTML。
    - 复制静态资源（CSS/JS）到输出目录。

### 2.5 渲染层 (`packages/renderer/src/`)
    - 实现 `TemplateRenderer` 接口，使用 React/JSX 组件渲染为 HTML 字符串。
    - 渲染产物包含页面布局、搜索交互和可视化组件。
    - 将 JSX 依赖与核心逻辑解耦。

### 2.6 Web 层 (`packages/web/src/`)
    - 提供本地预览服务器（HTTP port 3000）。
    - 支持 WebSocket 实时通信（通过 \`ws-server.ts\`，port 3001）。
    - 服务静态生成的 HTML 和资源文件。

## 3. 数据流 (Data Flow)
> ⚠️ 数据经过 **解析 → 验证 → 关系推导 → 生成** 四阶段流水线，详细链路图和调用时序见 [data-flow.md](./data-flow.md)。

## 4. 关键设计决策
- **独立关系模型** ([ADR-002](../../handoff/ctx/decisions.md#ADR-002)): 关系不再作为 `Person` 的属性（如 `father_id`），而是作为独立实体存在。这使得表达"文昇将次子守荣出嗣给文起"这样的复杂三方关系成为可能。
- **Monorepo 架构** ([ADR-005](../../handoff/ctx/decisions.md#ADR-005)): 将代码划分为 4 个独立包（`@genealogy/{core,renderer,web,cli}`），通过 `TemplateRenderer` 接口打破 core↔JSX 硬依赖。
- **本地状态无关**: 程序是无状态的，每次运行都从文件系统完整读取状态。这简化了并发和同步问题。

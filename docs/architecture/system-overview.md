# 系统架构概览 (System Overview)

## 1. 架构模式

本项目采用 **分层架构 (Layered Architecture)** 结合 **Monorepo 多包设计**，将输入处理、核心逻辑和输出生成清晰分离。

代码按功能划分为 4 个独立包，通过 Bun workspaces 管理：

```
cli → {web, renderer} → core
```

- **依赖方向为单向**：`cli` 依赖 `web` 和 `renderer`，`web` 和 `renderer` 依赖 `core`，`core` 不依赖任何上层包。
- 这种设计确保纯逻辑层 (`core`) 不引入 React/JSX 等 UI 依赖，保持最小化和可测试性。

```mermaid
graph TD
    User((用户))
    CLI[命令行接口 (CLI Layer)]
    Parser[解析层 (Parser Layer)]
    Core[核心领域层 (Core Domain)]
    Gen[生成层 (Generator Layer)]

    User -->|TOML Files| Parser
    User -->|Commands| CLI
    
    CLI --> Parser
    CLI --> Core
    CLI --> Gen
    
    Parser -->|Raw Data| Core
    Core -->|Validated Models| Gen
    
    Gen -->|HTML| Output[成品文件]
```

## 2. 核心模块

### 2.1 命令行接口 (`packages/cli/src/`)
> 对应原架构中的 "9个核心命令实现"

- 基于 `cac` + `Ink` (React) 构建。
- **Core Commands**:
    - `init`: 初始化新项目结构（支持 TOML 模板生成）。
    - `generation add`: 添加新世代目录。
    - `validate`: 执行多层验证（--refs, --orphans）。
    - `generate`: 生成成品（支持 --html）。
    - `web`: 启动本地预览服务器（HTTP port 3000）。
    - `id`: ID 生成与验证工具（create, validate）。
    - `stats`: 项目统计（人数、关系数）。
    - `template`: 查看和复制内置模板。
    - `dev`: 开发模式（带热重载）。

### 2.2 解析层 (`packages/core/src/parsers/`)
- **TOML Parser (`toml.ts`)**: 
    - 负责读取 `genXX_name/persons.toml`。
    - 处理 `[[persons]]` 和 `[[relationships]]` 的分离解析。
    - 支持中文路径和 UTF-8 编码。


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
    - 格式：`gen{02d}_{pinyin}_{suffix}`。
    - 保证全局唯一性。


### 2.4 生成层 (`packages/core/src/generator/`)
- **Generator (`index.ts`)**: 
    - 通过依赖注入接收 `TemplateRenderer` 接口实现。
    - 将验证后的对象模型渲染为静态 HTML 页面。
    - 嵌入搜索和交互逻辑（JS）。

### 2.5 渲染层 (`packages/renderer/src/`)
- **Template Renderer (`renderer.tsx`)**: 
    - 实现 `TemplateRenderer` 接口，使用 React/JSX 组件渲染。
    - 通过 `react-dom/server` 输出静态 HTML 字符串。
    - 将 JSX 依赖与核心逻辑解耦。

### 2.6 Web 层 (`packages/web/src/`)
- **Hono Server (`server.ts`)**: 
    - 提供本地预览服务器（HTTP port 3000）。
    - 支持 WebSocket 实时通信。
    - 服务静态生成的 HTML 和资源文件。
- **PDF Generator** (Pending):
    - 负责生成打印级 PDF 文档。

## 3. 数据流 (Data Flow)

1.  **Input**: 用户在 `genXX_name/` 目录下编写 `persons.toml`。
2.  **Parse**: CLI 调用解析器读取所有 TOML 文件，加载为原始字典数据。
3.  **Validate**: 数据传入 `Core` 层，转换为 Zod 对象，并进行严格验证。
4.  **Resolve**: 关系解析器构建完整的人物关系网图。
5.  **Generate**: 生成器读取关系网图，应用 React 组件模板，输出最终文件到 `output/` 目录。

## 4. 关键设计决策
- **独立关系模型**: 关系不再作为 `Person` 的属性（如 `father_id`），而是作为独立实体存在。这使得表达"文昇将次子守荣出嗣给文起"这样的复杂三方关系成为可能。
- **本地状态无关**: 程序是无状态的，每次运行都从文件系统完整读取状态。这简化了并发和同步问题。

# AI 协作宪章 (AGENTS.md)

## 1. 核心原则 (Prime Directives)

1.  **本地优先 (Local-First)**: 数据及其处理过程完全在用户本地完成，不依赖任何云服务，确保绝对的隐私和永久可用性。
2.  **内容与形式分离**: 维护者（Hammer User）专注于结构化数据的录入（TOML），工具负责生成精美的成品供最终用户（Nail User）查看。
3.  **回忆触发器**: 族谱不仅仅是数据，更是触发家族回忆的媒介。设计应注重情感连接，而非单纯的数据展示。
4.  **KISS (Keep It Simple, Stupid)**: 避免过度设计。作为命令行工具，保持输入输出的简洁清晰。
5.  **开源共享**: 这里的代码和设计旨在服务社区，保持代码的可读性和可维护性。

## 2. 技术栈清单 (Tech Stack)

本项目采用 **Python** 作为核心开发语言，构建命令行工具 (CLI)。

| 类别 | 技术选择 | 说明 |
| :--- | :--- | :--- |
| **Runtime** | Python 3.12+ | 利用最新的类型提示和性能特性 |
| **Package Manager** | uv | 高性能的 Python 包和项目管理器 |
| **CLI Framework** | Click | 构建可组合、健壮的命令行接口 |
| **Data Validation** | Pydantic v2 | 强类型数据验证和序列化 |
| **Configuration** | TOML (tomli/tomli_w) | 用户数据输入格式 (Tom's Obvious, Minimal Language) |
| **Templating** | Jinja2 | HTML 生成模版引擎 |
| **Testing** | Pytest | 单元测试和集成测试框架 |

## 3. 开发规范 (Development Guidelines)

### 代码风格
-遵循 PEP 8 规范。
- 使用 Type Hints (Python 3.12+)。
- 关键逻辑必须包含 Docstrings。

### 提交规范
- 提交信息应清晰描述改动内容（例如：`feat: add pdf generation`, `fix: validation logic`）。

### 核心工作流
- **初始化**: `genealogy init <project_name>`
- **验证**: `genealogy validate`
- **生成**: `genealogy generate`

## 4. 上下文导航
- **当前任务**: 请查阅 `docs/llm_ctx/active-tasks.md`
- **架构决策**: 请查阅 `docs/llm_ctx/decisions.md`
- **系统设计**: 请查阅 `docs/architecture/system-overview.md`

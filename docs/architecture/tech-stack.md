# 技术栈详情 (Tech Stack)

## 核心语言与运行时
- **Python 3.12+**: 选型原因是为了获得更好的类型提示支持 (Generic type syntax) 和性能提升。
- **uv**: 用作包管理器和虚拟环境管理器，速度极快，替代传统的 pip/virtualenv。

## 依赖库 (Dependencies)

### CLI 与交互
- **Click**: Python 业界标准的 CLI 构建库。支持嵌套命令、形参自动转换为环境变量等特性。

### 数据处理
- **Pydantic v2**: 核心数据模型库。使用了 v2 版本的 Rust 内核，性能极高。用于严格的数据验证。
- **tomli / tomli_w**: 标准的 TOML 解析和写入库。TOML 被选为用户输入格式，因为其比 JSON 更易读，比 YAML 更严谨（不会发生 Norway 问题）。

### Web 与 模板
- **Jinja2**: 强大的模版引擎，用于生成 HTML 输出。支持宏、继承等高级特性，非常适合生成复杂的家谱页面。

### 开发与测试
- **Pytest**: 测试框架。
- **Pytest-Cov**: 覆盖率报告。
- **Ruff**: (建议) 代码格式化和 Lint 工具。

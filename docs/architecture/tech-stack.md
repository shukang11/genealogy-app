# 技术栈详情 (Tech Stack)

这是技术栈的**权威文档**。其他文件中提及技术栈时，以此为准。

## 核心语言与运行时

- **Bun**: 运行时 + 包管理器 + 测试框架。选型原因：极快启动速度、原生 TypeScript 支持、内置 bun:test。
- **TypeScript**: 严格模式 (`strict: true`)，编译期类型安全。

## 依赖库

| 类别 | 库 | 用途 |
| :--- | :--- | :--- |
| **CLI** | cac | 命令行参数解析 |
| **CLI UI** | Ink (React) | 交互式终端组件（进度条、选择列表） |
| **数据验证** | Zod | 运行时类型验证和模式定义 |
| **数据输入** | smol-toml | TOML 解析（用户数据格式） |
| **Web 服务器** | Hono | 本地预览服务器 |
| **HTML 模板** | React/JSX + react-dom/server | 服务端渲染生成 HTML |
| **Markdown** | marked | Markdown 渲染（文档服务器） |
| **文件监听** | chokidar | 开发模式热重载 |

## ID 格式规范

| 格式 | 示例 | 说明 |
| :--- | :--- | :--- |
| 新格式 | `gen01_zhangsan_001` | `gen{generation}_{name}_{suffix}`，数值后缀自动补 3 位 |
| 旧格式 | `geneal_01_zhangsan_001` | 兼容遗留数据，后缀可为任意字符串 |

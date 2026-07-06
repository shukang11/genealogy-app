# 族谱数据处理工具 - genealogy

一个现代化的族谱数据处理命令行工具，支持数据管理、验证和 HTML 生成。

## 核心功能

- **数据管理**: 基于 TOML 格式的族谱数据录入和管理
- **数据验证**: 多层验证确保数据质量（结构、完整性、关系一致性）
- **HTML 生成**: 将族谱数据渲染为精美的静态 HTML 页面
- **本地预览**: 内置 Web 服务器，支持实时预览
- **命令行 CLI**: 简单易用的命令行界面

## 数据处理流程

```
TOML 数据 → 解析 → 验证 → 关系解析 → HTML 生成
```

## 环境要求

- [Bun](https://bun.sh/) 1.0+

## 安装

```bash
# 安装依赖
bun install

# （可选）创建全局链接，使用 genealogy 命令
bun link
```

## 使用方法

```bash
# 查看帮助
bun run packages/cli/src/main.tsx --help

# 初始化项目
bun run packages/cli/src/main.tsx init my_project

# 验证数据
cd my_project
bun run ../packages/cli/src/main.tsx validate

# 生成 HTML
bun run ../packages/cli/src/main.tsx generate
# 启动预览服务器


bun run ../packages/cli/src/main.tsx serve
```

如果已创建全局链接（推荐）：
```bash
genealogy --help
genealogy init my_project
genealogy validate
genealogy generate
genealogy serve
```

## 项目结构

本仓库采用 **Bun workspaces** 管理的 monorepo 结构：

```
genealogy-app/
├── packages/
│   ├── core/         # 纯逻辑层（模型、解析器、验证器、生成器）
│   ├── renderer/     # JSX 模板渲染（react-dom/server）
│   ├── web/          # Hono Web 服务器 + WebSocket
│   └── cli/          # CLI 入口 + 9 个命令（Ink）
├── templates/        # 共享静态资源（CSS、JS）
├── tsconfig.base.json
└── package.json      # Workspace 根目录
```

> **注意**: 跨包依赖使用 `workspace:*` 模式，由 Bun 自动解析本地包路径。

执行 `genealogy init` 后会创建以下项目结构：

```
my_project/
├── genNN_世代名称/      # 各世代数据目录
│   ├── persons.toml    # 人物数据（TOML格式）
│   └── resources/      # 媒体资源
├── output/             # 生成的族谱文件
├── genealogy.yaml      # 项目配置
└── family-index.yaml   # 人物索引
```

## 数据格式

### TOML格式族谱数据
```toml
# genNN_世代名称/persons.toml
[meta]
generation_name = "第1世"
character = "文"
notes = "始祖世代"

[[persons]]
id = "gen01_zhangsan_001"
name = "张三"
gender = "male"
birth_year = 1900
death_year = 1980
story = "张氏始祖，从江西迁至此地"
photos = ["resources/zhangsan.jpg"]
spouses = ["gen01_lishi_001"]
children = ["gen02_zhangwen_001", "gen02_zhangwu_001"]

[[persons]]
id = "gen01_lishi_001"
name = "李氏"
gender = "female"
birth_year = 1905
spouses = ["gen01_zhangsan_001"]
```

### 关系类型支持

- `spouse` - 配偶关系
- `parent_child` - 亲子关系  
- `adoption` - 过继关系
- `adoption_out` - 出嗣关系
- `sibling` - 兄弟姐妹关系

## 技术栈

| 类别 | 技术选择 | 说明 |
| :--- | :--- | :--- |
| **Runtime** | Bun | JavaScript/TypeScript 运行时和包管理器 |
| **CLI Framework** | cac + Ink (React) | 命令行界面和交互式组件 |
| **Data Validation** | Zod | 运行时类型验证和模式定义 |
| **Web Server** | Hono | 轻量级 Web 框架 |
| **Templating** | React/JSX | HTML 生成模版引擎 |
| **Configuration** | TOML (smol-toml) | 用户数据输入格式 |
| **Testing** | bun:test | 内置测试框架 |

## 开发

```bash
# 运行测试（从根目录运行所有包的测试）
bun test

# 开发模式（带热重载）
bun run packages/cli/src/main.tsx dev
```

## 许可证

MIT License

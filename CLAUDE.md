# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# 族谱应用项目 - 产品设计与技术实现

## 项目概述
一个本地优先的族谱（家谱）应用，解决传统族谱软件的隐私、部署和协作问题。当前项目已从monorepo架构迁移到Tauri桌面应用架构。

## 产品定位

### 核心理念
- **本地优先**：数据完全存储在用户本地，保证隐私
- **零部署**：下载即用，无需服务器维护
- **传承友好**：可以像传家宝一样传递给下一代
- **低频高质**：针对族谱应用的低频使用特点优化

### 目标用户
- 家族记录维护者
- 重视隐私的个人和家庭
- 不希望依赖云服务的用户

## 产品功能设计

### 核心功能
1. **人员信息管理**：录入和维护家族成员基本信息
2. **关系建立**：建立血缘、法律等各种家族关系
3. **族谱可视化**：交互式家族树图表展示
4. **媒体管理**：照片、文档等文件的关联和管理

### 导出能力
1. **HTML文件夹导出**：
   - 包含数据和查看逻辑的完整离线包
   - 支持移动端查看（PWA）
   - 内置搜索功能
   - 可通过微信、邮件等方式传递

2. **PDF导出**：
   - 多种精美模板
   - 适合打印和分享
   - 支持不同地区的族谱格式

### "低频中的高频"场景优化
- **新生儿登记**：快速录入模板
- **讣告制作**：快速生成生平简历
- **家族聚会展示**：大屏投影模式
- **信息查询**：快速搜索和关系解释

## 商业化模式

### 主要策略
1. **一次性付费产品**（98-298元）
2. **模板包销售**（29-58元）
3. **增值服务**：
   - 数据恢复服务（99元/次）
   - 专业排版服务（199元/次）
   - 族谱印刷服务（500-2000元）

### 获客策略
- 春节家族聚会营销
- 殡葬服务合作
- 社区推广（老年大学、社区中心）

## 当前技术架构

### 项目结构
```
genealogy-app/
├── src/                    # React前端源码
│   ├── App.tsx            # 主应用组件
│   ├── main.tsx           # React入口点
│   └── assets/            # 静态资源
├── src-tauri/             # Rust后端
│   ├── src/
│   │   ├── main.rs        # Rust入口点
│   │   └── lib.rs         # Tauri命令和应用逻辑
│   ├── Cargo.toml         # Rust依赖配置
│   └── tauri.conf.json    # Tauri应用配置
├── package.json           # 项目依赖和脚本
├── vite.config.ts         # Vite构建配置
└── document/              # 项目文档
```

### 技术栈实现

#### 当前依赖
**前端 (React)**:
```json
{
  "react": "^18.3.1",
  "react-dom": "^18.3.1",
  "@tauri-apps/api": "^2",
  "@tauri-apps/plugin-opener": "^2"
}
```

**后端 (Rust)**:
```toml
[dependencies]
tauri = { version = "2", features = [] }
tauri-plugin-opener = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
```

#### 构建系统
- **包管理器**: Bun (配置在tauri.conf.json中)
- **前端构建**: Vite (端口1420)
- **后端构建**: Tauri CLI + Cargo
- **开发服务器**: Vite dev server + Tauri dev mode

### 总体架构设计
- **桌面端主应用**：Tauri + React (当前实现)
- **数据存储**：SQLite + JSON (计划实现)
- **移动端查看**：PWA（导出HTML包）
- **PDF生成**：headless_chrome (计划实现)

## 开发命令

### 常用命令
```bash
# 开发模式 (启动Vite dev server + Tauri应用)
bun run dev

# 构建生产版本
bun run build

# 预览构建结果
bun run preview

# Tauri相关命令
bun run tauri dev          # 开发模式
bun run tauri build        # 构建应用程序包
bun run tauri info         # 显示环境信息
```

### 开发配置
- **前端开发服务器**: http://localhost:1420
- **HMR端口**: 1421
- **应用窗口**: 800x600 (可调整)
- **应用标识符**: com.genealogy-app.app

### 项目当前状态

#### ✅ 已完成
- Tauri + React基础架构搭建
- Vite构建系统配置
- 基础Tauri命令示例 (`greet` 命令)
- 开发环境配置
- **核心架构重构**：
  - 移除用户认证系统（符合本地优先理念）
  - 实现项目-族谱两层架构
  - 项目管理系统：支持多个家族项目
  - 族谱管理系统：项目内支持多个族谱
  - 族谱克隆功能：支持族谱复制和分支
  - 完整的CRUD操作（创建、读取、更新、删除）
  - SeaORM数据库实体和关系建模
  - 统计信息自动维护

#### ❌ 待实现 (核心族谱功能)
- 人员信息管理系统
- 家族关系建立
- 族谱可视化组件
- 数据库迁移脚本（项目初始化）
- HTML/PDF导出功能
- 媒体文件管理

#### ⚠️ 需要修复
- `tsconfig.json` 中包含已删除目录的引用
- 数据库表创建逻辑（`create_project_database` TODO）
- 族谱数据克隆逻辑（`clone_genealogy_data` TODO）

## 计划技术栈扩展

### 前端技术栈 (待添加)
```
- TypeScript
- Tailwind CSS
- ky (HTTP客户端)
- SWR (数据获取)
- Zustand (状态管理)
- D3.js / React Flow (族谱图表)
- react-hook-form (表单处理)
- react-dnd (拖拽功能)
- react-window (虚拟滚动)
```

### 后端技术栈 (已实现/待添加)
```
Rust (已实现):
- SeaORM (ORM框架)
- Chrono (日期时间处理)
- UUID (实体标识符)
- Serde (序列化/反序列化)

Rust (计划添加):
- SQLx (数据库驱动补充)
- tokio-fs (异步文件操作)
- image (图片处理)
- tantivy (全文搜索)
- headless_chrome (PDF生成)
```

## 数据架构设计

### 两层架构模型
```
项目 (Project)
├── 数据库文件: projects/{id}.db
├── 缩略图: 项目封面图片
├── 统计信息: 族谱数量、总人数等
└── 族谱列表 (Genealogies)
    ├── 族谱A: 主族谱
    ├── 族谱B: 上海分支 (克隆自主族谱)
    ├── 族谱C: 北京分支 (克隆自主族谱)
    └── 族谱D: 草稿族谱 (新建)
```

### 核心实体关系
- **Project**: 项目管理（包含多个族谱）
- **Genealogy**: 族谱管理（隶属于项目）
- **Person**: 人员信息（隶属于族谱）
- **Relationship**: 关系管理（人员间关系）
- **Family**: 家庭单位（婚姻关系）
- **Event**: 事件记录（出生、死亡、婚姻等）
- **Media**: 媒体文件（照片、文档等）

### 数据存储策略
- **主数据库**: 存储项目列表和元数据
- **项目数据库**: 每个项目独立的SQLite文件
- **媒体文件**: 本地文件系统存储
- **缓存策略**: 统计信息定期更新

## 关键功能实现

### 项目管理 (ProjectService)
```rust
// 项目CRUD操作
create_project(name, description) -> ProjectSchema
find_all_projects() -> Vec<ProjectSchema>
update_project(id, input) -> ProjectSchema  
delete_project(id) -> ()

// 项目统计和搜索
get_recent_projects(limit) -> Vec<ProjectSchema>
search_projects(query) -> Vec<ProjectSchema>
update_project_last_opened(id) -> ()
```

### 族谱管理 (ProjectService)
```rust
// 族谱CRUD操作
create_genealogy(project_id, input) -> GenealogySchema
find_genealogies_by_project(project_id) -> Vec<GenealogySchema>
update_genealogy(id, input) -> GenealogySchema
delete_genealogy(id) -> ()

// 族谱特色功能
clone_genealogy(id, new_name) -> GenealogySchema  // 核心克隆功能
search_genealogies(project_id, query) -> Vec<GenealogySchema>
update_genealogy_last_opened(id) -> ()
```

### 族谱克隆机制
1. **源族谱验证**: 检查源族谱是否存在
2. **创建新族谱**: 基于源族谱信息创建新实例
3. **数据复制**: 复制所有相关数据（人员、关系、事件）
4. **独立管理**: 克隆后的族谱完全独立，可单独修改

## 关键技术决策

### 已确定的架构决策
1. **本地优先设计**: 无用户认证，数据完全本地化
2. **项目隔离**: 每个项目独立数据库文件
3. **族谱克隆**: 支持族谱分支和版本管理
4. **统计信息**: 自动维护各种统计数据
5. **SeaORM框架**: 类型安全的数据库操作

### 技术实现待办
1. **数据库迁移系统**: 使用refinery进行版本管理
2. **错误处理**: anyhow/thiserror统一错误管理  
3. **测试策略**: tauri-driver端到端测试
4. **本地API服务**: 127.0.0.1:随机端口，只监听本地

## 开发路线图

### 已完成架构阶段 ✅
- ✅ 移除用户认证系统
- ✅ 设计项目-族谱两层架构
- ✅ 实现ProjectService核心功能
- ✅ 族谱克隆和删除操作
- ✅ 数据库实体和关系建模

### 下一阶段：数据层完善
- [ ] 实现数据库表创建逻辑
- [ ] 实现族谱数据克隆逻辑
- [ ] 添加数据库迁移脚本
- [ ] 完善错误处理机制

### MVP阶段（3个月）
- [ ] 基础人员信息录入
- [ ] 简单关系建立
- [ ] 基础族谱图显示
- [ ] HTML导出功能

### 完善阶段（+2个月）
- [ ] PDF导出
- [ ] 照片管理
- [ ] 搜索功能
- [ ] 数据导入导出

### 增值阶段（+3个月）
- [ ] 精美模板系统
- [ ] 移动端优化
- [ ] 高级图表展示
- [ ] 数据云同步（可选）

## 风险评估

### 技术风险
- 中文字体处理（PDF导出）
- 大族谱性能问题（万人级别）
- 跨平台文件路径处理
- SQLite并发访问控制

### 市场风险
- 低频使用习惯培养
- 目标用户获客困难
- 付费意愿有待验证

## 竞争优势
1. **完全私有**：数据永远在用户控制下
2. **零维护**：无服务器依赖
3. **传承性**：可持续使用和传递
4. **专业性**：针对中国家族文化优化

---
最后更新：2025-07-26
架构状态：已完成本地优先重构，实现项目-族谱两层管理架构
# 架构决策记录 (ADR)

## ADR-001: 终止 Rust/Tauri 重构，维持 Python CLI 路线

- **状态**: Accepted
- **日期**: 2026-01-15
- **决策**: 
  - 停止将项目迁移到 Rust/Tauri 的重构计划。
  - 继续维护和迭代现有的 Python CLI 版本 (`genealogy-processor`)。
- **原因**:
  - 现有 Python 版本在功能上已经满足核心需求（数据管理、验证、HTML生成）。
  - CLI 工具对于“维护者（Hammer User）”这一目标用户群体来说是可接受且高效的。
  - 避免了重写带来的巨大时间成本和不确定性，可以将精力集中在完善现有功能（如 PDF 导出、更多模板）上。
- **后果**:
  - 需要清理之前为 Rust 重构准备的临时文件（如 `src/`, `src-tauri/` 目录）。
  - 后续开发将聚焦于 Python 技术栈的优化。

## ADR-002: 采用独立关系架构 (Independent Relationship Architecture)

- **状态**: Accepted
- **日期**: 2026-01-14 (回顾)
- **决策**:
  - 将人物关系数据从 `Person` 对象中剥离，使用独立的 `Relationship` 对象在 TOML 的 `[[relationships]]` 区块中存储。
- **原因**:
  - 支持复杂的中国族谱关系（如出嗣、过继、兼祧），这些关系很难用简单的“父-子”字段表达。
  - 消除数据冗余，避免在多处维护同一关系。
- **后果**:
  - 数据模型变更，需要专门的解析器和验证逻辑。
  - 能够准确表达非血缘的法律/社会关系。

## ADR-003: 数据验证策略 (Pydantic v2)

- **状态**: Accepted
- **日期**: 2026-01-14 (回顾)
- **决策**:
  - 使用 Pydantic v2 进行数据模型定义和验证。
- **原因**: 
  - 提供运行时强类型检查。
  - 优秀的错误提示信息，有助于用户修正数据。
- **后果**:
  - 引入 Pydantic 依赖，代码质量显著提升。

## ADR-004: 从 Python CLI 迁移至 TypeScript 全栈应用

- **状态**: Accepted
- **日期**: 2026-05-30
- **决策**:
  - 完成从 Python CLI 到 TypeScript 全栈应用的迁移。
  - 移除全部 Python 代码（`genealogy/` 目录、`.py` 文件、`pyproject.toml` 等）。
  - 所有后续开发基于 Bun + TypeScript 技术栈进行。
- **原因**:
  - 更好的开发者体验：Bun 提供极快的启动速度和内置测试框架。
  - 统一运行时：前端模板（React/JSX）和后端逻辑共享同一语言和技术栈。
  - 交互式 CLI：Ink (React) 让命令行界面可以拥有丰富的交互组件。
  - Web UI：Hono 提供轻量高效的本地预览服务器。
  - 静态类型安全：TypeScript + Zod 在编译期和运行时双重保障数据正确性。
- **后果**:
  - Python 代码库已完全删除；所有未来开发使用 TypeScript。
  - `AGENTS.md` 和 `docs/` 文档已更新以反映新技术栈。
  - 需要重新建立基于 `bun:test` 的测试体系。

## ADR-005: Monorepo Architecture Restructure

- **Status**: Accepted (2026-05-30)
- **Decision**: Restructure from single-package to 4-package monorepo with Bun workspaces
- **Packages**:
  - `@genealogy/core` — pure logic, no React/JSX dependencies
  - `@genealogy/renderer` — JSX template rendering (implements TemplateRenderer)
  - `@genealogy/web` — Hono web server + WebSocket
  - `@genealogy/cli` — CLI entry + 9 Ink commands
- **Key architectural change**: Extracted `TemplateRenderer` interface to break core→JSX hard dependency. Generator now uses dependency injection (`setRenderer`) instead of direct JSX imports.
- **Rationale**: Clear module boundaries, enable future extensions (PDF, SQLite, Tauri), improve DX with workspace-level type checking
- **Consequences**: All inter-package imports use `workspace:*`; each package has independent tsconfig; old `src/` directory deleted

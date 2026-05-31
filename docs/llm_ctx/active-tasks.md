# 动态任务看板 (Active Tasks)

## ⏳ 进行中 (In Progress)

- [ ] **完善 TypeScript 版本文档**
    - [ ] 完成 `docs/architecture` 下的系统架构描述
    - [ ] 将原 `CLAUDE.md` 中的有价值信息迁移至新文档体系

## 📅 待办队列 (Backlog)


### 功能增强 (Features)
- [ ] **PDF 生成模块完工**: 集成 PDF 生成库，支持将族谱导出为可打印的 PDF。
- [ ] **模板系统扩展**: 新增 "Traditional"（传统）和 "Modern"（现代）两种 HTML 风格模板。
- [ ] **可视化图谱 (DrawIO)**: 支持导出 DrawIO 兼容的 XML 格式，展示家族关系树。

### 维护与优化 (Maintenance)
- [ ] **测试覆盖率提升**: 将非核心模块（如 TOML 解析器边界情况）的测试覆盖率提升至 90%+。
- [ ] **性能优化**: 针对大型族谱（1000+ 人）的验证和生成速度进行优化。

## ✅ 最近完成 (Recently Done)
- [x] **TypeScript 迁移完成**: 从 Python CLI 全面迁移至 Bun + TypeScript 技术栈。
- [x] **清理废弃代码**: 删除了 `genealogy/`、`pyproject.toml`、`.venv/` 等全部 Python 相关文件。
- [x] **文档更新**: `README.md`、`AGENTS.md`、`docs/architecture/` 已更新为 TS 技术栈描述。
- [x] **决策确认**: 确认终止 Rust/Tauri 重构计划，最终采用 TypeScript 路线。
- [x] **文档体系初始化**: 建立 `AGENTS.md` 和 `docs/` 目录结构。
- [x] **独立关系架构重构**: 完成核心数据模型的重构，支持 `[[relationships]]` 独立区块。

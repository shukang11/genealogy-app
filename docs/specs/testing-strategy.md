# 测试策略 (Testing Strategy)

> 选自原 `CLAUDE-activeContext.md` 测试阶段成果

## 1. 测试概览

本项目采用严格的测试驱动开发流程。目前的测试体系已覆盖核心功能的 97% 代码路径。

## 2. 测试技术栈

- **框架**: `pytest`
- **覆盖率**: `pytest-cov`
- **异步支持**: `pytest-asyncio`
- **运行器**: `run_tests.py` (自定义脚本，支持环境检查和详细报告)

## 3. 测试分类

### 3.1 单元测试 (Unit Tests)
位置: `tests/test_core/`
- **Model Tests**: 验证 `Person`, `Relationship`, `Generation` Pydantic 模型的字段验证逻辑。
- **ID Manager Tests**: 验证 ID 生成、冲突检测和解析逻辑（已达到 97% 覆盖率）。

### 3.2 集成测试 (Integration Tests)
位置: `tests/test_integration/` (或类似目录)
- 使用 `test-workspace` 中的数据进行真实流程模拟。
- 验证 `genealogy init`, `validate`, `generate` 等 CLI 命令的端到端执行。

### 3.3 验证项目 (Validation Project)
位置: `test-4gen-validation/` (外部或临时目录)
- 一个包含 5 世代、21 个人物的复杂测试用例。
- 专门用于验证“出嗣”、“过继”等复杂关系的正确性。

## 4. 运行测试

```bash
# 运行所有测试并生成覆盖率报告
python run_tests.py

# 或者直接使用 pytest
pytest tests/
```

## 5. 持续集成
每次提交前必须确保所有测试通过 (`All tests passed!`)。

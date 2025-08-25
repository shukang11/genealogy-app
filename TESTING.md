# 族谱项目测试指南

本文档描述了族谱生成器项目的测试结构和运行方式。

## 测试概览

项目当前已实现以下测试覆盖：

### ✅ 已完成的测试
- **基本数据模型测试** (`tests/test_basic.py`)
  - Person模型验证（12个测试）
  - Relationship模型验证
  - ID格式验证
  - 年份逻辑验证

- **ID管理器测试** (`tests/test_core/test_id_manager_simple.py`)
  - ID生成和解析（16个测试）
  - ID注册和管理
  - 跨引用验证
  - 边界情况处理

### 📊 测试覆盖率
- **总体覆盖率**: 17%
- **核心模块**:
  - `id_manager.py`: 97%
  - `project.py`: 51%
  - 其他核心模块有待完善

## 快速开始

### 运行测试

```bash
# 基本测试（推荐）
uv run python run_tests.py

# 详细输出
uv run python run_tests.py --verbose

# 生成覆盖率报告
uv run python run_tests.py --coverage

# 运行所有测试
uv run python run_tests.py --all
```

### 直接使用pytest

```bash
# 运行核心测试
uv run pytest tests/test_basic.py tests/test_core/test_id_manager_simple.py -v

# 生成覆盖率报告
uv run pytest --cov=genealogy --cov-report=html

# 运行所有测试
uv run pytest tests/ -v
```

## 测试结构

```
tests/
├── conftest.py                    # 共享的fixtures和配置
├── test_basic.py                  # 基本功能测试
├── test_cli.py                    # CLI命令测试（部分完成）
├── test_core/                     # 核心模块测试
│   ├── __init__.py
│   ├── test_id_manager_simple.py # ID管理器测试
│   ├── test_project.py           # 项目数据模型测试（需更新）
│   ├── test_validator.py         # 验证器测试（需更新）
│   └── test_relationship_resolver.py # 关系解析器测试（需更新）
├── test_parsers/                  # 解析器测试
│   ├── __init__.py
│   └── test_toml_parser.py        # TOML解析器测试（需更新）
└── run_tests.py                   # 测试运行器脚本
```

## 当前状态

### ✅ 工作正常的功能
1. **Person数据模型**
   - 创建和验证
   - 性别字段验证
   - ID格式验证
   - 年份逻辑验证

2. **Relationship数据模型**
   - 父子关系
   - 配偶关系
   - 出嗣关系
   - 关系字段验证

3. **ID管理器**
   - 新旧格式ID生成和解析
   - ID注册和冲突检测
   - 按世代和姓名查找
   - 唯一ID建议
   - 跨引用验证

### ⚠️ 需要修复的测试
以下测试文件需要更新以匹配当前的代码实现：

1. `test_core/test_project.py` - 使用了不存在的GenealogyData类
2. `test_core/test_validator.py` - 需要匹配实际的验证器接口
3. `test_core/test_relationship_resolver.py` - 需要匹配实际的关系解析器
4. `test_parsers/test_toml_parser.py` - 需要匹配实际的TOML解析器接口
5. `test_cli.py` - CLI测试可能有导入问题

### 🚧 未实现的功能测试
1. **TOML文件解析器**测试
2. **数据验证器**完整测试
3. **关系推导引擎**测试
4. **HTML生成器**测试
5. **集成测试**场景

## 开发建议

### 添加新测试
1. 在相应的目录下创建测试文件
2. 使用`conftest.py`中的fixtures
3. 遵循现有的测试命名约定
4. 添加适当的docstring

### 修复现有测试
1. 检查实际的代码接口
2. 更新测试以匹配当前实现
3. 确保测试用例覆盖主要功能路径
4. 添加边界情况测试

### 运行环境
- **Python**: 3.12+
- **包管理**: uv
- **测试框架**: pytest
- **覆盖率**: pytest-cov

## 贡献指南

在提交代码前，请确保：

1. 运行基本测试并通过：
   ```bash
   uv run python run_tests.py
   ```

2. 如果修改了核心功能，请添加或更新相应测试

3. 保持测试覆盖率不降低

4. 测试命名清晰，包含适当的文档

## 已知问题

1. **编码问题**: Windows下某些emoji字符可能显示异常
2. **CLI测试**: 可能因为导入问题而失败，属于预期行为
3. **覆盖率**: 总体覆盖率较低，主要因为部分模块未被测试覆盖

## 下一步计划

1. 修复现有测试文件以匹配当前实现
2. 增加TOML解析器和验证器的测试覆盖
3. 实现集成测试场景
4. 提高整体代码覆盖率至60%+
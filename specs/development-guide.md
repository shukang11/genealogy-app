# 族谱数据处理系统 - 开发指南

## 开发环境搭建

### 系统要求
- **Python**: 3.12 或更高版本
- **操作系统**: Windows 10/11, macOS 10.15+, Ubuntu 18.04+
- **内存**: 最低4GB，推荐8GB
- **存储**: 至少2GB可用空间

### 环境管理工具选择

#### 使用 UV (推荐)
UV 是新一代 Python 包管理和环境管理工具，速度极快且功能强大。


### 项目克隆与初始化

```bash
# 克隆项目
git clone <repository-url> genealogy-processor
cd genealogy-processor

# 使用 UV 创建虚拟环境和安装依赖
uv venv --python 3.12
source .venv/bin/activate  # Linux/macOS
# 或 Windows: .venv\Scripts\activate

# 安装项目依赖
uv pip install -e ".[dev]"

# 或使用 Poetry (备选)
poetry install --with dev
poetry shell
```

### 依赖配置文件

#### pyproject.toml
```toml
[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[project]
name = "genealogy-processor"
version = "0.1.0"
description = "Chinese genealogy data processing CLI tool"
authors = [
    {name = "Your Name", email = "your.email@example.com"},
]
readme = "README.md"
license = {text = "MIT"}
requires-python = ">=3.12"
keywords = ["genealogy", "chinese", "family-tree", "cli"]
classifiers = [
    "Development Status :: 3 - Alpha",
    "Intended Audience :: End Users/Desktop", 
    "License :: OSI Approved :: MIT License",
    "Programming Language :: Python :: 3",
    "Programming Language :: Python :: 3.12",
    "Topic :: Sociology :: Genealogy",
]

dependencies = [
    # 核心依赖
    "click>=8.1.0",              # CLI框架
    "sqlalchemy>=2.0.0",         # 数据库ORM
    "pydantic>=2.0.0",           # 数据验证
    "pathlib-abc>=0.1.0",        # 路径处理
    
    # 文档处理
    "pytesseract>=0.3.10",       # OCR引擎
    "pillow>=10.0.0",            # 图像处理
    "python-docx>=1.1.0",        # Word文档处理
    "pypdf>=4.0.0",              # PDF处理
    "paddleocr>=2.7.0",          # 中文OCR
    
    # 数据处理
    "pandas>=2.1.0",             # 数据分析
    "jieba>=0.42.1",             # 中文分词
    "snownlp>=0.12.3",           # 中文自然语言处理
    
    # 输出生成
    "jinja2>=3.1.0",             # 模板引擎
    "weasyprint>=60.0",          # HTML转PDF
    "reportlab>=4.0.0",          # PDF生成
    "plotly>=5.17.0",            # 图表生成
    
    # 工具库
    "pyyaml>=6.0",               # YAML配置
    "rich>=13.0.0",              # 终端输出美化
    "tqdm>=4.66.0",              # 进度条
]

[project.optional-dependencies]
dev = [
    # 测试工具
    "pytest>=7.4.0",
    "pytest-cov>=4.1.0",
    "pytest-mock>=3.11.0",
    "pytest-xdist>=3.3.0",
    
    # 代码质量
    "black>=23.9.0",             # 代码格式化
    "isort>=5.12.0",             # import排序
    "flake8>=6.1.0",             # 代码检查
    "mypy>=1.6.0",               # 类型检查
    "pre-commit>=3.5.0",         # Git hooks
    
    # 文档工具
    "sphinx>=7.2.0",
    "sphinx-click>=5.0.0",
    "myst-parser>=2.0.0",
]

[project.scripts]
genealogy = "genealogy.cli:cli"

[project.urls]
Homepage = "https://github.com/your-username/genealogy-processor"
Repository = "https://github.com/your-username/genealogy-processor"
Issues = "https://github.com/your-username/genealogy-processor/issues"
Changelog = "https://github.com/your-username/genealogy-processor/blob/main/CHANGELOG.md"

[tool.black]
line-length = 88
target-version = ['py312']
include = '\.pyi?$'

[tool.isort]
profile = "black"
multi_line_output = 3

[tool.mypy]
python_version = "3.12"
warn_return_any = true
warn_unused_configs = true
disallow_untyped_defs = true

[tool.pytest.ini_options]
minversion = "7.0"
addopts = "-ra -q --cov=genealogy --cov-report=term-missing"
testpaths = ["tests"]

[tool.coverage.run]
source = ["genealogy"]

[tool.coverage.report]
exclude_lines = [
    "pragma: no cover",
    "def __repr__",
    "raise AssertionError",
    "raise NotImplementedError",
]
```

### 外部系统依赖

#### OCR引擎安装

##### Tesseract (必需)
```bash
# Ubuntu/Debian
sudo apt-get update
sudo apt-get install tesseract-ocr tesseract-ocr-chi-sim tesseract-ocr-chi-tra

# macOS
brew install tesseract tesseract-lang

# Windows
# 下载并安装: https://github.com/UB-Mannheim/tesseract/wiki
# 安装完成后将 Tesseract 路径添加到环境变量
```

##### PaddleOCR (可选，中文效果更好)
```bash
# 通过pip安装已包含在项目依赖中
# 首次运行会自动下载模型文件到 ~/.paddleocr/
```

#### 系统字体安装
```bash
# Ubuntu/Debian - 中文字体
sudo apt-get install fonts-noto-cjk fonts-wqy-zenhei fonts-wqy-microhei

# macOS - 通常已包含中文字体，无需额外安装

# Windows - 通常已包含中文字体，如需额外字体：
# 下载思源黑体等开源字体手动安装
```

### 测试策略

#### 测试结构
```
tests/
├── unit/                    # 单元测试
│   ├── core/
│   │   ├── test_project.py
│   │   ├── test_pipeline.py
│   │   └── test_database.py
│   ├── services/
│   │   ├── test_extractor.py
│   │   ├── test_media.py
│   │   └── test_validator.py
│   └── exporters/
│       ├── test_html.py
│       ├── test_pdf.py
│       └── test_data.py
├── integration/             # 集成测试
│   ├── test_full_pipeline.py
│   ├── test_ocr_integration.py
│   └── test_export_integration.py
├── fixtures/                # 测试数据
│   ├── sample_documents/
│   ├── sample_photos/
│   └── expected_outputs/
└── conftest.py             # 测试配置
```

#### 测试命令
```bash
# 运行所有测试
pytest

# 运行特定测试类别
pytest tests/unit/
pytest tests/integration/

# 带覆盖率报告
pytest --cov=genealogy --cov-report=html

# 并行测试 (加速)
pytest -n auto

# 详细输出
pytest -v

# 只运行失败的测试
pytest --lf
```

#### 示例测试文件
```python
# tests/unit/core/test_project.py
import pytest
import tempfile
from pathlib import Path
from genealogy.core.project import ProjectManager


class TestProjectManager:
    @pytest.fixture
    def temp_project_dir(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            yield Path(temp_dir)
    
    def test_initialize_project(self, temp_project_dir):
        """测试项目初始化"""
        project = ProjectManager(temp_project_dir)
        project.initialize_project("测试族谱")
        
        # 验证目录结构
        assert (temp_project_dir / "data" / "input").exists()
        assert (temp_project_dir / "data" / "output").exists()
        assert (temp_project_dir / "config").exists()
        
        # 验证数据库创建
        assert (temp_project_dir / "data" / "genealogy.db").exists()
    
    def test_get_project_status(self, temp_project_dir):
        """测试项目状态获取"""
        project = ProjectManager(temp_project_dir)
        project.initialize_project("测试族谱")
        
        status = project.get_project_status()
        assert status.persons_count == 0
        assert status.media_count == 0

# tests/conftest.py
import pytest
from genealogy.core.database import DatabaseManager


@pytest.fixture
def sample_genealogy_data():
    """提供示例族谱数据"""
    return {
        "persons": [
            {
                "first_name": "文昇",
                "last_name": "张",
                "courtesy_name": "奎山",
                "generation": 5,
                "birth_year": 1680
            }
        ],
        "relationships": [
            {
                "person1_id": 1,
                "person2_id": 2,
                "relationship_type": "father"
            }
        ]
    }


@pytest.fixture
def mock_ocr_result():
    """模拟OCR识别结果"""
    return {
        "text": "张文昇字奎山第五世生于康熙年间",
        "confidence": 0.85,
        "boxes": [
            {"text": "张文昇", "confidence": 0.95},
            {"text": "字奎山", "confidence": 0.90}
        ]
    }
```


#### 日志配置
```python
# genealogy/utils/logging.py
import logging
import sys
from pathlib import Path


def setup_logging(project_path: Path, verbose: bool = False) -> None:
    """设置日志系统"""
    log_dir = project_path / "logs"
    log_dir.mkdir(exist_ok=True)
    
    # 日志级别
    level = logging.DEBUG if verbose else logging.INFO
    
    # 日志格式
    formatter = logging.Formatter(
        '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
    )
    
    # 文件处理器
    file_handler = logging.FileHandler(log_dir / "genealogy.log")
    file_handler.setLevel(level)
    file_handler.setFormatter(formatter)
    
    # 控制台处理器
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setLevel(level)
    console_handler.setFormatter(formatter)
    
    # 根记录器配置
    root_logger = logging.getLogger("genealogy")
    root_logger.setLevel(level)
    root_logger.addHandler(file_handler)
    root_logger.addHandler(console_handler)
```

### 性能分析工具

#### 内存使用分析
```bash
# 安装内存分析工具
uv pip install memory-profiler

# 分析特定函数内存使用
python -m memory_profiler genealogy/services/extractor.py
```

#### 运行时性能分析
```python
# genealogy/utils/profiling.py
import cProfile
import pstats
import io
from functools import wraps


def profile_function(func):
    """性能分析装饰器"""
    @wraps(func)
    def wrapper(*args, **kwargs):
        pr = cProfile.Profile()
        pr.enable()
        
        result = func(*args, **kwargs)
        
        pr.disable()
        s = io.StringIO()
        ps = pstats.Stats(pr, stream=s).sort_stats('cumulative')
        ps.print_stats()
        
        print(f"\n=== {func.__name__} 性能分析 ===")
        print(s.getvalue())
        
        return result
    return wrapper


# 使用示例
@profile_function
def extract_from_large_document(document_path):
    # 处理大文档的函数
    pass
```

## 发布流程

### 版本管理
使用语义化版本号 (Semantic Versioning)：
- **主版本号**: 不兼容的API修改
- **次版本号**: 向下兼容的功能性新增
- **修订号**: 向下兼容的bug修复

### 构建和发布

#### 本地构建测试
```bash
# 清理构建目录
rm -rf dist/ build/ *.egg-info

# 构建包
python -m build

# 验证包内容
python -m twine check dist/*

# 本地安装测试
pip install dist/genealogy_processor-*.whl
```

#### 发布到PyPI
```bash
# 发布到测试PyPI (推荐先测试)
python -m twine upload --repository testpypi dist/*

# 从测试PyPI安装验证
pip install --index-url https://test.pypi.org/simple/ genealogy-processor

# 发布到正式PyPI
python -m twine upload dist/*
```

## 开发规范

### 代码风格
- 使用 Black 进行代码格式化
- 使用 isort 整理 import 语句
- 遵循 PEP 8 代码风格指南
- 使用类型注解 (Type Hints)

### 提交规范
使用约定式提交 (Conventional Commits)：

```bash
feat: 添加OCR文档处理功能
fix: 修复中文姓名识别bug
docs: 更新安装文档
style: 代码格式化
refactor: 重构验证引擎
test: 添加媒体管理测试用例
chore: 更新依赖版本
```

### 文档规范
- 所有公共函数必须包含docstring
- 使用Google风格的docstring
- 重要算法需要内联注释
- README和用户文档使用中文

这个开发指南提供了完整的开发环境搭建、工作流程、工具配置和发布流程，确保项目能够高质量、高效率地开发和维护。
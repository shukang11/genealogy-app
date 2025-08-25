# 族谱数据处理工具 - genealogy-processor

一个专门用于处理中文族谱图片的命令行工具，支持OCR文本提取、实体识别、数据验证和数据库存储。

## 核心功能

- **中文OCR处理**: 基于Tesseract的中文文本识别
- **智能实体提取**: 识别人物姓名、关系、世代等信息  
- **数据验证**: 多层验证确保数据质量
- **SQLite数据库**: 结构化存储族谱数据
- **命令行CLI**: 简单易用的命令行界面

## 数据处理流程

```
图片输入 → OCR提取 → 实体识别 → 数据验证 → SQLite入库
```

## 环境要求

- Python 3.12+
- Tesseract OCR引擎

### 安装Tesseract

**Ubuntu/Debian:**
```bash
sudo apt-get install tesseract-ocr tesseract-ocr-chi-sim tesseract-ocr-chi-tra
```

**macOS:**
```bash
brew install tesseract tesseract-lang
```

**Windows:**
下载地址: https://github.com/UB-Mannheim/tesseract/wiki

## 安装

```bash
# 标准安装
pip install -e .

# 使用uv (推荐)
uv pip install -e .
```

## 使用方法

### 1. 初始化项目
```bash
genealogy init
```

### 2. 处理单个图片
```bash
genealogy process image ./族谱图片.jpg
```

### 3. 批量处理
```bash
genealogy process batch ./images/
```

### 4. 验证数据
```bash
genealogy validate
```

### 5. 查看状态
```bash
genealogy status
```

## 项目结构

执行 `genealogy init` 后会创建以下结构：

```
./
├── genNN_世代名称/      # 各世代数据目录
│   ├── persons.toml    # 人物数据（TOML格式）
│   └── resources/      # 媒体资源
├── output/             # 生成的族谱文件
├── genealogy.yaml      # 项目配置
└── family-index.yaml   # 人物索引
```

## 支持的图片格式

- JPG/JPEG
- PNG  
- TIFF
- BMP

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

## 开发计划

- 数据结构优化
- 识别准确率提升
- 数据关系验证
- 导出功能扩展
- 错误数据修正

## 贡献

欢迎提交Issue和Pull Request来帮助改进工具。

## 许可证

MIT License
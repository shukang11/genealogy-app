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
├── data/
│   ├── input/          # 输入的图片文件
│   ├── extracted/      # OCR提取的JSON数据
│   ├── validated/      # 验证通过的数据
│   └── genealogy.db    # SQLite数据库
```

## 支持的图片格式

- JPG/JPEG
- PNG  
- TIFF
- BMP

## 数据格式

### 提取数据结构 (JSON)
```json
{
  "source_file": "族谱图片.jpg",
  "ocr_confidence": 0.85,
  "entities": {
    "persons": [
      {
        "name": "张三",
        "courtesy_name": "子明",
        "confidence": 0.9
      }
    ],
    "relationships": [
      {
        "person1": "张三",
        "person2": "张四", 
        "relation_type": "father",
        "confidence": 0.8
      }
    ]
  }
}
```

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
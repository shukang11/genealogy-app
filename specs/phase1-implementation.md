# 族谱处理系统 - 第一阶段实现方案

## 第一阶段目标

专注实现核心流程：**图片素材 → 结构化数据 → 验证 → 数据库入库**

```
输入图片 → OCR提取 → 实体识别 → 结构化JSON → 数据验证 → SQLite入库
```

## 最小化项目结构

```
genealogy-processor/
├── genealogy/
│   ├── __init__.py
│   ├── cli.py                 # 简化的CLI入口
│   ├── core/
│   │   ├── __init__.py
│   │   ├── ocr.py            # OCR文字提取
│   │   ├── extractor.py      # 实体提取
│   │   ├── validator.py      # 数据验证
│   │   └── database.py       # SQLite操作
│   └── utils/
│       ├── __init__.py
│       └── text_utils.py     # 文本处理工具
├── data/                     # 工作目录
│   ├── input/               # 输入图片
│   ├── extracted/           # 提取的JSON
│   ├── validated/           # 验证后的数据
│   └── genealogy.db         # SQLite数据库
├── tests/                   # 测试文件
├── requirements.txt         # 依赖列表
└── README.md               # 基础说明
```

## 核心依赖 (最小化)

```txt
# requirements.txt
click>=8.1.0              # CLI框架
pytesseract>=0.3.10       # OCR
pillow>=10.0.0            # 图像处理
pydantic>=2.0.0           # 数据验证
sqlite3                   # 数据库 (Python内置)
jieba>=0.42.1             # 中文分词
rich>=13.0.0              # 美化输出
```

## 第一阶段CLI命令

```bash
# 初始化项目
genealogy init

# 处理单个图片
genealogy process image ./族谱第1页.jpg

# 批量处理图片目录
genealogy process batch ./images/

# 验证提取的数据
genealogy validate ./data/extracted/

# 查看处理结果
genealogy status
```

## 核心数据结构

### 提取阶段数据 (JSON)
```json
{
  "source_file": "族谱第1页.jpg",
  "extracted_at": "2025-01-20T10:30:00",
  "ocr_confidence": 0.85,
  "raw_text": "张文昇字奎山第五世生于康熙年间父守仁妻李氏",
  "entities": {
    "persons": [
      {
        "name": "张文昇",
        "courtesy_name": "奎山", 
        "generation": 5,
        "confidence": 0.9
      }
    ],
    "relationships": [
      {
        "person1": "张文昇",
        "person2": "张守仁",
        "relation_type": "父子关系",
        "confidence": 0.8
      }
    ]
  },
  "validation_status": "pending"
}
```

### 验证后数据结构
```json
{
  "validation_result": "passed",
  "issues": [],
  "validated_data": {
    "persons": [
      {
        "id": "generated_id_001",
        "first_name": "文昇",
        "last_name": "张",
        "courtesy_name": "奎山",
        "generation": 5,
        "status": "ready_for_db"
      }
    ],
    "relationships": [
      {
        "person1_id": "generated_id_001",
        "person2_id": "generated_id_002", 
        "relationship_type": "child_of",
        "status": "ready_for_db"
      }
    ]
  }
}
```

## 验证规则 (第一阶段)

1. **基础完整性验证**
   - 人物必须有姓名
   - 关系必须有明确的两个人物
   - 世代必须是正整数

2. **简单逻辑验证**
   - 同一人物不能重复
   - 基础的年代合理性检查

3. **数据格式验证**
   - JSON结构正确性
   - 必填字段检查
   - 数据类型验证

## 实现步骤

### Step 1: 项目初始化
创建基础项目结构和CLI框架

### Step 2: OCR模块 
实现图片文字提取功能

### Step 3: 实体提取模块
从文本中识别人物和关系

### Step 4: 数据验证模块
验证提取数据的正确性

### Step 5: 数据库入库
验证通过的数据存入SQLite

## 成功标准

第一阶段完成后应能实现：
1. 处理一张族谱图片，提取出人物和关系信息
2. 将信息结构化为JSON格式
3. 验证数据的基本正确性
4. 将验证通过的数据存入数据库
5. 通过命令行查看处理结果

这是一个可工作的最小原型，后续再逐步扩展功能。
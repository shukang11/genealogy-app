# 族谱数据处理系统 - 用户使用手册

## 快速入门

### 安装系统

#### 环境要求
- Python 3.12 或更高版本
- Windows 10/11, macOS 10.15+, 或 Ubuntu 18.04+
- 至少 4GB 内存，推荐 8GB
- 2GB 可用存储空间

#### 安装步骤

```bash
# 方法1: 通过pip安装 (推荐)
pip install genealogy-processor

# 方法2: 从源码安装
git clone <repository-url>
cd genealogy-processor
pip install -e .

# 验证安装
genealogy --version
genealogy --help
```

#### 系统依赖安装

**OCR引擎 (必需)**
```bash
# Ubuntu/Debian
sudo apt-get install tesseract-ocr tesseract-ocr-chi-sim tesseract-ocr-chi-tra

# macOS  
brew install tesseract tesseract-lang

# Windows
# 下载安装包: https://github.com/UB-Mannheim/tesseract/wiki
# 安装后将路径添加到系统环境变量
```

### 第一个族谱项目

#### 1. 创建新项目
```bash
# 创建项目
genealogy project init "张氏族谱"

# 进入项目目录
cd 张氏族谱

# 查看项目结构
genealogy project status
```

创建的项目结构：
```
张氏族谱/
├── data/
│   ├── input/              # 输入文件
│   │   ├── documents/      # 文档文件
│   │   └── media/          # 媒体文件
│   ├── processed/          # 处理结果
│   └── output/            # 输出文件
├── config/
│   └── project.yaml       # 项目配置
├── logs/                  # 日志文件
└── genealogy.db           # 项目数据库
```

#### 2. 准备输入材料

**文档类材料**
```bash
# 将扫描的族谱页面放入文档目录
cp ~/Downloads/族谱第1页.jpg data/input/documents/
cp ~/Downloads/族谱第2页.jpg data/input/documents/
cp ~/Downloads/手写笔记.jpg data/input/documents/

# 将电子文档放入相同目录
cp ~/Documents/家族资料.docx data/input/documents/
cp ~/Documents/口述历史.txt data/input/documents/
```

**照片类材料**
```bash
# 将人物照片放入媒体目录
cp ~/Photos/张文昇照片.jpg data/input/media/photos/
cp ~/Photos/全家福1950.jpg data/input/media/photos/
cp ~/Photos/结婚照.jpg data/input/media/photos/
```

#### 3. 运行数据处理
```bash
# 导入所有文档和媒体
genealogy data ingest --all

# 查看导入结果
genealogy data status

# 运行完整处理流程
genealogy data process --interactive
```

#### 4. 生成族谱输出
```bash
# 生成HTML离线包
genealogy export html --template modern

# 生成传统PDF族谱
genealogy export pdf --template traditional

# 查看输出文件
ls data/output/
```

## 详细功能说明

### 项目管理

#### 项目初始化
```bash
# 基础项目创建
genealogy project init "项目名称"

# 带详细配置的项目创建
genealogy project init "李氏族谱" \
  --family-name "李" \
  --starting-generation 1 \
  --description "李氏家族世系记录"

# 从模板创建项目
genealogy project init "王氏族谱" --template traditional-chinese
```

#### 项目状态查看
```bash
# 基本状态信息
genealogy project status

# 详细统计信息
genealogy project stats

# 数据质量报告
genealogy project validate --report
```

输出示例：
```
项目状态报告
==================
项目名称: 张氏族谱
创建时间: 2025-01-15 14:30:25
最后更新: 2025-01-20 16:45:12

数据统计:
- 人物记录: 156 人
- 家族关系: 234 条
- 媒体文件: 89 个
- 世代跨度: 8 代 (第1代 - 第8代)

文件状态:
- 待处理文档: 3 个
- 已处理文档: 12 个
- 验证通过: 98.5%
- 需要人工审核: 4 项
```

### 数据输入处理

#### 文档导入

**批量导入文档**
```bash
# 导入指定目录的所有文档
genealogy data ingest documents ./input_docs/

# 导入特定类型的文档
genealogy data ingest documents ./scans/ --type image
genealogy data ingest documents ./texts/ --type text

# 递归导入子目录文档
genealogy data ingest documents ./family_archive/ --recursive
```

**单个文档处理**
```bash
# 处理单个图像文件
genealogy data extract image ./族谱第3页.jpg

# 处理Word文档
genealogy data extract docx ./家族史料.docx

# 处理PDF文件
genealogy data extract pdf ./族谱合集.pdf
```

#### 媒体文件管理

**照片导入和整理**
```bash
# 导入照片目录
genealogy media import ./family_photos/

# 自动整理分类照片
genealogy media organize

# 查看媒体文件状态
genealogy media status
```

**照片与人物匹配**
```bash
# 自动匹配照片和人物
genealogy media match --auto

# 查看匹配建议
genealogy media match --suggestions

# 手动确认匹配
genealogy media match --interactive
```

### 数据验证与修正

#### 自动验证
```bash
# 运行完整数据验证
genealogy data validate

# 只验证特定类型的问题
genealogy data validate --type age-logic
genealogy data validate --type relationships
genealogy data validate --type duplicates

# 生成验证报告
genealogy data validate --report --output validation_report.xlsx
```

#### 人工审核工作流

**生成审核工作表**
```bash
# 生成OCR文本校对表
genealogy review generate text-review

# 生成关系冲突处理表
genealogy review generate conflict-resolution

# 生成照片匹配确认表
genealogy review generate photo-matching
```

**应用人工修正**
```bash
# 应用文本校对结果
genealogy review apply ./corrections/text_corrections.xlsx

# 应用关系修正结果
genealogy review apply ./corrections/relationship_fixes.xlsx

# 批量应用所有修正
genealogy review apply ./corrections/ --all
```

### 数据查询与管理

#### 人物信息查询
```bash
# 按姓名搜索人物
genealogy query person --name "张文昇"

# 按世代查询
genealogy query person --generation 5

# 按出生年份范围查询
genealogy query person --birth-year 1650-1700

# 复合条件查询
genealogy query person --name "张*" --generation 3-5
```

查询结果示例：
```
查询结果: 共找到 3 人
==================

1. 张文昇 (ID: 001)
   - 字号: 奎山
   - 世代: 第5代
   - 生年: 康熙19年 (1680)
   - 关系: 父-张守仁, 妻-李氏
   - 照片: 1 张

2. 张文华 (ID: 002)  
   - 字号: 星山
   - 世代: 第5代
   - 生年: 康熙22年 (1683)
   - 关系: 父-张守仁, 兄-张文昇
   - 照片: 0 张

3. 张文贵 (ID: 003)
   - 字号: 宝山  
   - 世代: 第5代
   - 生年: 康熙25年 (1686)
   - 关系: 父-张守仁, 兄-张文昇
   - 照片: 2 张
```

#### 关系网络查询
```bash
# 查询某人的所有关系
genealogy query relationships --person "张文昇"

# 查询父子关系链
genealogy query lineage --person "张文昇" --type paternal

# 查询同辈兄弟姐妹
genealogy query siblings --person "张文昇"

# 查询某代的所有人物
genealogy query generation --number 5
```

#### 数据统计分析
```bash
# 生成家族统计报告
genealogy stats family-overview

# 世代分布统计
genealogy stats generation-distribution

# 媒体使用统计
genealogy stats media-summary

# 数据质量统计
genealogy stats data-quality
```

### 输出生成

#### HTML离线包生成

**基础HTML生成**
```bash
# 使用默认模板生成
genealogy export html

# 指定输出目录
genealogy export html --output ./my_html_genealogy/

# 使用特定模板
genealogy export html --template modern
genealogy export html --template classic
genealogy export html --template minimal
```

**自定义HTML选项**
```bash
# 包含搜索功能
genealogy export html --with-search

# 包含统计图表
genealogy export html --with-charts

# 优化移动设备显示
genealogy export html --responsive

# 生成PWA离线应用
genealogy export html --pwa

# 压缩输出文件
genealogy export html --compress
```

#### PDF族谱生成

**传统PDF格式**
```bash
# 生成传统竖版族谱
genealogy export pdf --template vertical-traditional

# 生成横版现代族谱
genealogy export pdf --template horizontal-modern

# 生成族谱树状图
genealogy export pdf --template tree-diagram

# 自定义页面设置
genealogy export pdf --template traditional \
  --page-size A3 \
  --font-family "SimHei" \
  --include-photos
```

**PDF选项配置**
```bash
# 高质量输出 (适合印刷)
genealogy export pdf --quality high --dpi 300

# 压缩输出 (适合分享)
genealogy export pdf --quality medium --optimize-size

# 分章节输出
genealogy export pdf --split-by-generation

# 包含目录和索引
genealogy export pdf --with-toc --with-index
```

#### 数据备份导出

**标准格式导出**
```bash
# 导出GEDCOM格式 (国际标准)
genealogy export gedcom --version 5.5.1

# 导出Excel表格
genealogy export excel --include-photos

# 导出JSON数据
genealogy export json --pretty

# 导出SQLite数据库
genealogy export sqlite --include-media
```

**完整备份包**
```bash
# 生成完整备份包 (包含所有数据和媒体)
genealogy export backup --complete

# 生成增量备份
genealogy export backup --incremental

# 压缩备份包
genealogy export backup --complete --compress
```

## 高级使用技巧

### 批量操作

#### 批处理脚本
```bash
# 创建批处理配置文件
cat > batch_process.yaml << EOF
input_directories:
  - ./family_docs_1/
  - ./family_docs_2/ 
  - ./old_scans/

processing_options:
  ocr_confidence_threshold: 0.8
  auto_fix_obvious_errors: true
  skip_manual_review: false

export_formats:
  - html
  - pdf
  - gedcom
EOF

# 运行批处理
genealogy batch process --config batch_process.yaml
```

#### 多项目管理
```bash
# 列出所有项目
genealogy project list

# 在项目间切换
genealogy project switch "李氏族谱"

# 合并多个项目
genealogy project merge "张氏族谱" "李氏族谱" --output "张李联合族谱"

# 项目备份
genealogy project backup "张氏族谱" --destination ./backups/
```

### 数据修正技巧

#### 常见错误修正

**OCR错误修正**
```bash
# 查看OCR信心度低的文本
genealogy data review ocr-errors --confidence-below 0.7

# 批量替换常见OCR错误
genealogy data fix ocr-errors --pattern-file ./common_ocr_fixes.txt

# 手动校对特定文档
genealogy data edit document --id doc_001
```

**关系错误修正**
```bash
# 查看关系冲突
genealogy data conflicts relationships

# 手动修正关系
genealogy data edit relationship --person1 "张文昇" --person2 "张守仁" --type father

# 删除错误关系
genealogy data delete relationship --id rel_123
```

#### 数据补全

**自动推理补全**
```bash
# 基于现有数据推理世代
genealogy data infer generations

# 推理缺失的出生年份
genealogy data infer birth-years --method statistical

# 推理可能的关系
genealogy data infer relationships --confidence-threshold 0.8
```

**手动数据录入**
```bash
# 添加新人物
genealogy data add person \
  --name "张文涛" \
  --courtesy-name "海山" \
  --generation 6 \
  --father "张文昇"

# 添加关系
genealogy data add relationship \
  --person1 "张文涛" \
  --person2 "王氏" \
  --type spouse

# 添加事件
genealogy data add event \
  --person "张文涛" \
  --type birth \
  --date "1705-03-15" \
  --place "北京香山"
```

### 输出定制

#### HTML模板定制
```bash
# 复制默认模板用于修改
genealogy template copy html-modern ./my-custom-template/

# 修改模板文件
# 编辑: ./my-custom-template/index.html
# 编辑: ./my-custom-template/style.css

# 使用自定义模板
genealogy export html --template ./my-custom-template/
```

#### PDF样式定制
```bash
# 创建自定义PDF样式
genealogy template create pdf-custom \
  --base-template traditional \
  --font-family "Microsoft YaHei" \
  --color-scheme blue

# 应用自定义样式
genealogy export pdf --template pdf-custom
```

## 故障排除

### 常见问题解决

#### OCR问题
```bash
# 问题：OCR识别率低
# 解决：提高图像质量
genealogy media optimize images --enhance-text

# 问题：中文识别错误
# 解决：切换OCR引擎
genealogy config set ocr.engine paddleocr

# 问题：OCR进程卡住
# 解决：重置OCR缓存
genealogy cache clear ocr
```

#### 性能问题
```bash
# 问题：处理速度慢
# 解决：启用并行处理
genealogy config set processing.parallel_workers 4

# 问题：内存使用过高
# 解决：启用流式处理
genealogy config set processing.stream_mode true

# 问题：磁盘空间不足
# 解决：清理临时文件
genealogy maintenance cleanup
```

#### 数据问题
```bash
# 问题：数据库损坏
# 解决：修复数据库
genealogy database repair

# 问题：媒体文件丢失
# 解决：扫描和修复链接
genealogy media scan-missing
genealogy media fix-links

# 问题：字符编码错误
# 解决：重新处理指定编码
genealogy data reprocess --encoding utf-8
```

### 错误代码参考

| 错误代码 | 含义 | 解决方案 |
|---------|------|---------|
| E001 | OCR引擎未找到 | 安装Tesseract或PaddleOCR |
| E002 | 项目目录不存在 | 检查项目路径或重新初始化 |
| E003 | 数据库连接失败 | 检查数据库文件权限 |
| E004 | 内存不足 | 增加系统内存或启用流式处理 |
| E005 | 文件格式不支持 | 转换为支持的文件格式 |
| W001 | OCR置信度低 | 提高图像质量或人工校对 |
| W002 | 关系冲突 | 人工审核解决冲突 |
| W003 | 媒体文件缺失 | 检查文件路径或重新导入 |

### 性能优化建议

#### 提高处理速度
```bash
# 启用并行处理
genealogy config set processing.workers 4

# 使用GPU加速OCR (如果支持)
genealogy config set ocr.use_gpu true

# 启用结果缓存
genealogy config set cache.enabled true
genealogy config set cache.size_limit 1GB
```

#### 优化内存使用
```bash
# 启用流式处理大文件
genealogy config set processing.stream_large_files true

# 设置内存限制
genealogy config set processing.memory_limit 2GB

# 自动清理临时文件
genealogy config set cleanup.auto_cleanup true
```

#### 优化存储空间
```bash
# 压缩媒体文件
genealogy media compress --quality 85

# 删除重复文件
genealogy media deduplicate

# 定期清理
genealogy maintenance cleanup --older-than 30d
```

## 最佳实践

### 项目组织

1. **目录结构规范**
   - 按时期组织文档 (民国、建国后等)
   - 按人物分类照片
   - 使用有意义的文件名

2. **文件命名规范**
   ```
   文档: 族谱_页码_年代.jpg  (如: 族谱_01_清朝.jpg)
   照片: 姓名_年代_场合.jpg (如: 张文昇_1920_结婚照.jpg)
   ```

3. **分阶段处理**
   - 先处理清晰度高的文档
   - 再处理困难的手写材料
   - 最后进行人工校对和补全

### 数据质量控制

1. **多重验证**
   - 交叉验证多个信息源
   - 人工审核自动识别结果
   - 定期运行数据一致性检查

2. **版本管理**
   - 定期创建数据备份
   - 记录重要修改的原因
   - 保留原始文档副本

3. **协作最佳实践**
   - 多人参与时制定分工计划
   - 使用标准化的数据录入格式
   - 定期同步和合并工作成果

通过遵循这些指南和最佳实践，您将能够高效、准确地处理族谱数据，创建高质量的数字化家谱产品。
# 族谱数据处理系统 - CLI命令参考手册

## 概述

`genealogy` 是族谱数据处理系统的命令行工具，提供项目管理、数据处理、验证、查询和导出等功能。

### 基本语法
```bash
genealogy [全局选项] <命令组> [命令选项] <子命令> [参数]
```

### 全局选项
```bash
--project, -p PATH      指定项目路径 (默认: 当前目录)
--verbose, -v           详细输出模式
--quiet, -q            静默模式，只输出错误信息
--config, -c FILE      指定配置文件路径
--help, -h             显示帮助信息
--version              显示版本信息
```

### 命令组织结构
```
genealogy
├── project            项目管理
├── data               数据处理
├── media              媒体管理  
├── query              数据查询
├── export             输出导出
├── review             人工审核
├── config             配置管理
├── stats              统计分析
└── maintenance        维护工具
```

## project - 项目管理

### genealogy project init
创建新的族谱项目。

**语法:**
```bash
genealogy project init <项目名称> [选项]
```

**选项:**
```bash
--family-name NAME         家族姓氏
--description TEXT         项目描述
--starting-generation NUM  起始世代号 (默认: 1)
--template NAME           项目模板 (default|traditional|modern)
--location PATH           创建位置 (默认: 当前目录)
--force                   强制覆盖已存在项目
```

**示例:**
```bash
# 基础项目创建
genealogy project init "张氏族谱"

# 详细配置创建
genealogy project init "李氏族谱" \
  --family-name "李" \
  --description "李氏家族世系记录" \
  --starting-generation 1 \
  --template traditional

# 在指定位置创建
genealogy project init "王氏族谱" --location ~/genealogy_projects/
```

### genealogy project status
显示项目状态信息。

**语法:**
```bash
genealogy project status [选项]
```

**选项:**
```bash
--detailed, -d         显示详细信息
--json                输出JSON格式
--export FILE         导出状态报告到文件
```

**输出示例:**
```
项目状态报告
==================
项目名称: 张氏族谱
家族姓氏: 张
创建时间: 2025-01-15 14:30:25
最后更新: 2025-01-20 16:45:12

数据统计:
  人物记录: 156 人
  家族关系: 234 条  
  媒体文件: 89 个
  事件记录: 178 项
  世代跨度: 8 代

处理状态:
  已处理文档: 12 个
  待处理文档: 3 个
  验证通过率: 98.5%
  需要审核项: 4 项

存储使用:
  数据库大小: 2.3 MB
  媒体文件: 145.7 MB
  总计: 148.0 MB
```

### genealogy project list
列出所有项目。

**语法:**
```bash
genealogy project list [选项]
```

**选项:**
```bash
--path PATH           搜索路径 (默认: 当前目录及子目录)
--recent              只显示最近使用的项目
--json               JSON格式输出
```

### genealogy project backup
创建项目备份。

**语法:**
```bash
genealogy project backup [选项]
```

**选项:**
```bash
--output, -o PATH     备份输出路径
--compress           压缩备份文件
--exclude-media      排除媒体文件
--incremental        增量备份
```

## data - 数据处理

### genealogy data ingest
导入数据到项目中。

**语法:**
```bash
genealogy data ingest <类型> <路径> [选项]
```

**类型:**
- `documents` - 文档文件 (图片、PDF、Word等)
- `media` - 媒体文件 (照片、音频、视频)
- `text` - 纯文本文件
- `all` - 自动识别所有类型

**选项:**
```bash
--recursive, -r       递归处理子目录
--pattern PATTERN     文件名匹配模式
--dry-run, -n        仅显示将要处理的文件，不实际处理
--overwrite          覆盖已存在的文件
--progress           显示进度条
```

**示例:**
```bash
# 导入文档目录
genealogy data ingest documents ./family_docs/

# 递归导入所有类型文件
genealogy data ingest all ./archive/ --recursive

# 按模式导入特定文件
genealogy data ingest documents ./scans/ --pattern "*.jpg"

# 预览将要导入的文件
genealogy data ingest media ./photos/ --dry-run
```

### genealogy data extract
从文档中提取实体和关系。

**语法:**
```bash
genealogy data extract [类型] [选项]
```

**类型:**
- `image` - 图像文件OCR提取
- `text` - 文本内容提取
- `docx` - Word文档提取
- `pdf` - PDF文档提取
- `all` - 处理所有未提取文档

**选项:**
```bash
--input PATH         输入文件或目录
--confidence FLOAT   最低置信度阈值 (0.0-1.0)
--engine ENGINE      OCR引擎选择 (tesseract|paddleocr)
--language LANG      语言设置 (zh-CN|zh-TW)
--batch-size NUM     批处理大小
```

**示例:**
```bash
# 处理单个图像文件
genealogy data extract image --input ./族谱第1页.jpg

# 批量处理所有文档
genealogy data extract all

# 使用PaddleOCR处理，设置置信度
genealogy data extract image --engine paddleocr --confidence 0.8
```

### genealogy data validate
验证数据一致性和完整性。

**语法:**
```bash
genealogy data validate [类型] [选项]
```

**验证类型:**
- `all` - 运行所有验证规则
- `age-logic` - 年龄逻辑验证
- `relationships` - 关系一致性验证
- `duplicates` - 重复数据检测
- `completeness` - 数据完整性检查
- `media-links` - 媒体文件链接验证

**选项:**
```bash
--severity LEVEL     最低严重性级别 (info|warning|error)
--report             生成详细报告
--output FILE        报告输出文件
--auto-fix           自动修复可修复的问题
--interactive, -i    交互式修复问题
```

**示例:**
```bash
# 运行完整验证
genealogy data validate all --report

# 只验证关系一致性
genealogy data validate relationships

# 生成Excel格式报告
genealogy data validate all --output validation_report.xlsx

# 交互式修复问题
genealogy data validate all --interactive
```

### genealogy data fix
修复数据问题。

**语法:**
```bash
genealogy data fix <问题类型> [选项]
```

**问题类型:**
- `ocr-errors` - OCR识别错误
- `encoding` - 字符编码问题
- `relationships` - 关系错误
- `duplicates` - 重复数据
- `missing-data` - 缺失数据

**选项:**
```bash
--pattern-file FILE   错误模式文件
--dry-run, -n        仅显示修复计划
--backup             修复前创建备份
--interactive, -i    交互式修复
```

## media - 媒体管理

### genealogy media import
导入媒体文件。

**语法:**
```bash
genealogy media import <路径> [选项]
```

**选项:**
```bash
--type TYPE          媒体类型 (photo|audio|video|document)
--organize           导入时自动组织分类
--optimize           优化文件大小和质量
--extract-metadata   提取文件元数据
--copy               复制文件到项目 (默认移动)
```

**示例:**
```bash
# 导入并自动组织照片
genealogy media import ./family_photos/ --type photo --organize

# 导入时优化文件
genealogy media import ./scans/ --optimize --extract-metadata
```

### genealogy media organize
整理媒体文件。

**语法:**
```bash
genealogy media organize [选项]
```

**选项:**
```bash
--by-type            按文件类型分类
--by-person          按人物分类
--by-date            按日期分类
--by-event           按事件分类
--create-folders     创建分类文件夹
--dry-run, -n        仅显示组织计划
```

### genealogy media match
匹配媒体文件与人物。

**语法:**
```bash
genealogy media match [选项]
```

**选项:**
```bash
--auto              自动匹配
--suggestions       显示匹配建议
--interactive, -i   交互式匹配
--person NAME       为特定人物匹配媒体
--confidence FLOAT  匹配置信度阈值
```

**示例:**
```bash
# 自动匹配所有照片
genealogy media match --auto

# 交互式匹配照片
genealogy media match --interactive

# 为特定人物匹配照片
genealogy media match --person "张文昇" --suggestions
```

### genealogy media status
显示媒体文件状态。

**语法:**
```bash
genealogy media status [选项]
```

**选项:**
```bash
--summary           显示摘要信息
--unmatched         只显示未匹配文件
--missing           显示缺失的链接文件
--duplicates        显示重复文件
--details           显示详细信息
```

## query - 数据查询

### genealogy query person
查询人物信息。

**语法:**
```bash
genealogy query person [选项]
```

**选项:**
```bash
--name NAME         按姓名搜索 (支持通配符)
--id ID             按ID搜索
--generation NUM    按世代搜索
--birth-year RANGE  按出生年份搜索 (如: 1650-1700)
--death-year RANGE  按去世年份搜索
--place PLACE       按地点搜索
--has-photo         只显示有照片的人物
--limit NUM         限制结果数量
--output FORMAT     输出格式 (table|json|csv)
```

**示例:**
```bash
# 按姓名搜索
genealogy query person --name "张文*"

# 按世代和年份组合搜索
genealogy query person --generation 5 --birth-year 1650-1700

# 只查询有照片的人物
genealogy query person --has-photo --limit 10

# JSON格式输出
genealogy query person --name "张文昇" --output json
```

### genealogy query relationships
查询关系信息。

**语法:**
```bash
genealogy query relationships [选项]
```

**选项:**
```bash
--person NAME       查询特定人物的关系
--type TYPE         关系类型 (father|mother|spouse|child|sibling)
--generation NUM    特定世代的关系
--bidirectional     显示双向关系
--depth NUM         关系链深度
```

**示例:**
```bash
# 查询某人的所有关系
genealogy query relationships --person "张文昇"

# 查询父子关系链
genealogy query relationships --person "张文昇" --type father --depth 3

# 查询第5代的所有关系
genealogy query relationships --generation 5
```

### genealogy query lineage
查询世系血统。

**语法:**
```bash
genealogy query lineage --person NAME [选项]
```

**选项:**
```bash
--type TYPE         血统类型 (paternal|maternal|both)
--generations NUM   显示世代数
--format FORMAT     输出格式 (tree|list|json)
--include-spouses   包含配偶信息
```

**示例:**
```bash
# 查询父系血统树
genealogy query lineage --person "张文昇" --type paternal --format tree

# 查询母系血统列表
genealogy query lineage --person "李氏" --type maternal --generations 5
```

## export - 输出导出

### genealogy export html
生成HTML族谱。

**语法:**
```bash
genealogy export html [选项]
```

**选项:**
```bash
--template NAME     模板名称 (modern|classic|minimal)
--output PATH       输出目录路径
--include-search    包含搜索功能
--include-charts    包含统计图表
--responsive        响应式设计
--pwa               生成PWA离线应用
--compress          压缩输出文件
--media-quality NUM 媒体质量 (1-100)
```

**示例:**
```bash
# 基础HTML导出
genealogy export html

# 使用现代模板导出
genealogy export html --template modern --include-search --responsive

# 生成PWA应用
genealogy export html --pwa --compress --output ./family_app/
```

### genealogy export pdf
生成PDF族谱。

**语法:**
```bash
genealogy export pdf [选项]
```

**选项:**
```bash
--template NAME        模板名称 (traditional|modern|tree)
--output FILE          输出文件路径
--page-size SIZE       页面大小 (A4|A3|Letter)
--orientation ORIENT   页面方向 (portrait|landscape)
--font-family FONT     字体族名
--include-photos       包含人物照片
--quality LEVEL        输出质量 (low|medium|high)
--dpi NUM             分辨率DPI值
--split-by-generation  按世代分章节
--with-toc            包含目录
--with-index          包含索引
```

**示例:**
```bash
# 基础PDF导出
genealogy export pdf

# 高质量传统族谱
genealogy export pdf --template traditional \
  --page-size A3 \
  --quality high \
  --include-photos \
  --with-toc

# 现代横版族谱
genealogy export pdf --template modern \
  --orientation landscape \
  --split-by-generation
```

### genealogy export data
导出数据到标准格式。

**语法:**
```bash
genealogy export data --format FORMAT [选项]
```

**格式:**
- `gedcom` - GEDCOM标准格式
- `json` - JSON格式
- `excel` - Excel表格
- `csv` - CSV文件
- `sqlite` - SQLite数据库

**选项:**
```bash
--output FILE         输出文件路径
--include-media       包含媒体文件信息
--version VERSION     格式版本 (如GEDCOM 5.5.1)
--encoding ENCODING   字符编码
--pretty              美化输出格式
```

**示例:**
```bash
# 导出GEDCOM格式
genealogy export data --format gedcom --version 5.5.1

# 导出Excel表格
genealogy export data --format excel --include-media

# 导出美化的JSON
genealogy export data --format json --pretty
```

### genealogy export backup
创建完整备份包。

**语法:**
```bash
genealogy export backup [选项]
```

**选项:**
```bash
--output PATH         备份输出路径
--complete            完整备份 (包含所有数据和媒体)
--incremental         增量备份
--compress            压缩备份包
--exclude-temp        排除临时文件
--split-size SIZE     分卷大小 (如: 100MB)
```

## review - 人工审核

### genealogy review generate
生成人工审核工作表。

**语法:**
```bash
genealogy review generate <类型> [选项]
```

**类型:**
- `text-review` - OCR文本校对表
- `conflict-resolution` - 数据冲突解决表
- `photo-matching` - 照片匹配确认表
- `data-completion` - 数据补全工作表

**选项:**
```bash
--output FILE        输出文件路径
--format FORMAT      输出格式 (excel|csv)
--confidence FLOAT   包含的最低置信度项目
--priority LEVEL     优先级过滤 (high|medium|low)
```

**示例:**
```bash
# 生成文本校对表
genealogy review generate text-review --confidence 0.8

# 生成冲突解决Excel表
genealogy review generate conflict-resolution \
  --format excel \
  --output conflicts.xlsx
```

### genealogy review apply
应用人工审核结果。

**语法:**
```bash
genealogy review apply <文件路径> [选项]
```

**选项:**
```bash
--type TYPE          审核类型 (auto-detect|text|conflict|photo)
--dry-run, -n       仅显示将要应用的更改
--backup            应用前创建备份
--validate          应用后验证数据
```

**示例:**
```bash
# 应用文本校对结果
genealogy review apply ./text_corrections.xlsx --backup

# 批量应用多个审核文件
genealogy review apply ./corrections/ --validate
```

## config - 配置管理

### genealogy config get
获取配置值。

**语法:**
```bash
genealogy config get <键名> [选项]
```

**选项:**
```bash
--global            获取全局配置
--default           显示默认值
--type TYPE         配置类型 (user|project|system)
```

### genealogy config set
设置配置值。

**语法:**
```bash
genealogy config set <键名> <值> [选项]
```

**选项:**
```bash
--global            设置全局配置
--type TYPE         配置类型 (user|project)
```

**常用配置项:**
```bash
# OCR设置
genealogy config set ocr.engine paddleocr
genealogy config set ocr.confidence_threshold 0.8

# 处理设置  
genealogy config set processing.parallel_workers 4
genealogy config set processing.memory_limit 2GB

# 输出设置
genealogy config set output.html.template modern
genealogy config set output.pdf.font_family "Microsoft YaHei"
```

### genealogy config list
列出所有配置。

**语法:**
```bash
genealogy config list [选项]
```

**选项:**
```bash
--global            只显示全局配置
--modified          只显示修改过的配置
--json              JSON格式输出
```

## stats - 统计分析

### genealogy stats summary
生成项目统计摘要。

**语法:**
```bash
genealogy stats summary [选项]
```

**选项:**
```bash
--output FILE       导出统计报告
--format FORMAT     输出格式 (text|json|html)
--charts            包含图表
```

### genealogy stats generations
世代分布统计。

**语法:**
```bash
genealogy stats generations [选项]
```

**选项:**
```bash
--chart TYPE        图表类型 (bar|pie|tree)
--output FILE       保存图表文件
```

### genealogy stats media
媒体使用统计。

**语法:**
```bash
genealogy stats media [选项]
```

**选项:**
```bash
--by-type           按类型统计
--by-person         按人物统计
--usage-report      生成使用报告
```

## maintenance - 维护工具

### genealogy maintenance cleanup
清理临时文件和缓存。

**语法:**
```bash
genealogy maintenance cleanup [选项]
```

**选项:**
```bash
--cache             清理缓存文件
--temp              清理临时文件
--logs              清理旧日志文件
--older-than DAYS   清理指定天数之前的文件
--dry-run, -n      仅显示将要清理的文件
```

### genealogy maintenance optimize
优化数据库和文件。

**语法:**
```bash
genealogy maintenance optimize [选项]
```

**选项:**
```bash
--database          优化数据库
--media             优化媒体文件
--indexes           重建索引
--vacuum            清理数据库空间
```

### genealogy maintenance check
系统健康检查。

**语法:**
```bash
genealogy maintenance check [选项]
```

**选项:**
```bash
--system            检查系统依赖
--project           检查项目完整性
--media             检查媒体文件链接
--permissions       检查文件权限
--detailed          详细检查报告
```

## 批处理和自动化

### 批处理配置文件
可以使用YAML配置文件进行批处理操作：

```yaml
# batch_config.yaml
project:
  name: "张氏族谱"
  
input:
  documents_dir: "./input_docs/"
  media_dir: "./input_media/"
  
processing:
  ocr_engine: "paddleocr"
  confidence_threshold: 0.8
  auto_fix_obvious: true
  
validation:
  skip_manual_review: false
  auto_resolve_conflicts: false
  
output:
  formats: ["html", "pdf", "gedcom"]
  html_template: "modern"
  pdf_template: "traditional"
  include_media: true
```

使用批处理配置：
```bash
genealogy batch --config batch_config.yaml
```

### 脚本示例

**完整处理脚本:**
```bash
#!/bin/bash
# complete_process.sh

PROJECT_NAME="李氏族谱"
INPUT_DIR="./raw_materials/"

# 1. 创建项目
genealogy project init "$PROJECT_NAME" --family-name "李"

# 2. 导入数据
genealogy data ingest all "$INPUT_DIR" --recursive

# 3. 处理数据
genealogy data extract all

# 4. 验证数据
genealogy data validate all --report

# 5. 生成输出
genealogy export html --template modern --pwa
genealogy export pdf --template traditional --include-photos
genealogy export data --format gedcom

echo "处理完成！输出文件在 data/output/ 目录中"
```

**定期维护脚本:**
```bash
#!/bin/bash
# maintenance.sh

# 清理临时文件
genealogy maintenance cleanup --temp --cache

# 优化数据库
genealogy maintenance optimize --database --vacuum

# 系统检查
genealogy maintenance check --system --project

# 创建备份
genealogy export backup --complete --compress
```

这个CLI参考手册提供了所有命令的详细说明、选项和示例，是用户使用系统的完整指南。
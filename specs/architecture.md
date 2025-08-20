# 族谱数据处理系统 - 架构设计文档

## 系统架构概览

### 架构原则
- **分层架构**: 清晰的数据流和处理层次
- **模块化**: 高内聚、低耦合的模块设计
- **可扩展性**: 支持新的输入格式和输出类型
- **可测试性**: 每个模块独立可测试

### 整体架构图
```
┌─────────────────────────────────────────────────────────────┐
│                    CLI Interface Layer                      │
│                    (genealogy command)                      │
└─────────────────┬─────────────────┬─────────────────────────┘
                  │                 │
┌─────────────────▼─────────────────▼─────────────────────────┐
│                 Business Logic Layer                        │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐           │
│  │  Ingestion  │ │ Processing  │ │   Export    │           │
│  │   Manager   │ │   Pipeline  │ │   Manager   │           │
│  └─────────────┘ └─────────────┘ └─────────────┘           │
└─────────────────┬─────────────────┬─────────────────────────┘
                  │                 │
┌─────────────────▼─────────────────▼─────────────────────────┐
│                   Core Services Layer                       │
│ ┌──────────────┐┌──────────────┐┌──────────────┐┌─────────┐│
│ │   Extractor  ││    Media     ││  Validator   ││Database ││
│ │   Services   ││   Manager    ││   Engine     ││ Manager ││
│ └──────────────┘└──────────────┘└──────────────┘└─────────┘│
└─────────────────┬─────────────────┬─────────────────────────┘
                  │                 │
┌─────────────────▼─────────────────▼─────────────────────────┐
│                   Data Storage Layer                        │
│     ┌─────────────┐    ┌─────────────┐    ┌─────────────┐   │
│     │   SQLite    │    │ File System │    │   Config    │   │
│     │  Database   │    │   Storage   │    │   Files     │   │
│     └─────────────┘    └─────────────┘    └─────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

## 模块详细设计

### 1. CLI Interface Layer

#### 1.1 命令结构设计
```python
# genealogy/cli.py
import click
from genealogy.core import ProjectManager, ProcessingPipeline

@click.group()
@click.option('--project', '-p', help='项目路径')
@click.option('--verbose', '-v', is_flag=True, help='详细输出')
@click.pass_context
def cli(ctx, project, verbose):
    """族谱数据处理工具"""
    ctx.ensure_object(dict)
    ctx.obj['project'] = project
    ctx.obj['verbose'] = verbose

@cli.group()
def project():
    """项目管理命令"""
    pass

@cli.group() 
def data():
    """数据处理命令"""
    pass

@cli.group()
def media():
    """媒体管理命令"""
    pass

@cli.group()
def export():
    """导出命令"""
    pass
```

#### 1.2 命令参数规范
```python
# 通用参数
--project, -p      # 指定项目路径
--verbose, -v      # 详细输出模式
--dry-run, -n      # 仅显示操作不执行
--config, -c       # 指定配置文件
--help, -h         # 显示帮助信息

# 特定参数
--format           # 输出格式 (html|pdf|json|gedcom)
--template         # 使用的模板
--include-media    # 是否包含媒体文件
--quality          # 输出质量 (low|medium|high)
```

### 2. Business Logic Layer

#### 2.1 项目管理器 (ProjectManager)
```python
# genealogy/core/project.py
class ProjectManager:
    """项目生命周期管理"""
    
    def __init__(self, project_path: str):
        self.project_path = Path(project_path)
        self.config = ProjectConfig(project_path)
        self.db = DatabaseManager(project_path)
        
    def initialize_project(self, project_name: str) -> None:
        """初始化新项目"""
        self._create_directory_structure()
        self._initialize_database()
        self._create_default_config()
        
    def get_project_status(self) -> ProjectStatus:
        """获取项目状态信息"""
        return ProjectStatus(
            persons_count=self.db.count_persons(),
            media_count=self.db.count_media(),
            validation_status=self.db.get_validation_status(),
            last_modified=self._get_last_modified()
        )
        
    def _create_directory_structure(self) -> None:
        """创建项目目录结构"""
        dirs = [
            'data/input/documents',
            'data/input/media/photos',
            'data/input/media/audio', 
            'data/processed/extracted',
            'data/processed/validated',
            'data/output/html',
            'data/output/pdf',
            'data/output/backup',
            'config',
            'logs'
        ]
        for dir_path in dirs:
            (self.project_path / dir_path).mkdir(parents=True, exist_ok=True)
```

#### 2.2 处理流水线 (ProcessingPipeline)
```python
# genealogy/core/pipeline.py
class ProcessingPipeline:
    """数据处理流水线"""
    
    def __init__(self, project: ProjectManager):
        self.project = project
        self.extractor = ExtractorServices()
        self.media_manager = MediaManager()
        self.validator = ValidationEngine()
        
    def run_full_pipeline(self) -> PipelineResult:
        """执行完整处理流程"""
        try:
            # Stage 1: 文档提取
            extraction_result = self._run_extraction()
            
            # Stage 2: 媒体处理
            media_result = self._run_media_processing()
            
            # Stage 3: 数据验证
            validation_result = self._run_validation()
            
            # Stage 4: 人工审核点
            review_result = self._handle_manual_review()
            
            return PipelineResult.success(
                extraction_result, media_result, 
                validation_result, review_result
            )
            
        except Exception as e:
            self._log_error(e)
            return PipelineResult.failure(str(e))
    
    def _run_extraction(self) -> ExtractionResult:
        """文档内容提取阶段"""
        input_docs = self._get_input_documents()
        extracted_data = []
        
        for doc_path in input_docs:
            try:
                if doc_path.suffix.lower() in ['.jpg', '.png']:
                    result = self.extractor.extract_from_image(doc_path)
                elif doc_path.suffix.lower() == '.docx':
                    result = self.extractor.extract_from_docx(doc_path)
                elif doc_path.suffix.lower() == '.pdf':
                    result = self.extractor.extract_from_pdf(doc_path)
                else:
                    result = self.extractor.extract_from_text(doc_path)
                    
                extracted_data.append(result)
                
            except Exception as e:
                self._log_extraction_error(doc_path, e)
                
        return ExtractionResult(extracted_data)
```

### 3. Core Services Layer

#### 3.1 提取服务 (ExtractorServices)
```python
# genealogy/services/extractor.py
class ExtractorServices:
    """内容提取服务集合"""
    
    def __init__(self):
        self.ocr_engine = OCREngine()
        self.ner_processor = ChineseNERProcessor()
        self.relation_parser = RelationshipParser()
        self.text_cleaner = TextCleaner()
        
    def extract_from_image(self, image_path: Path) -> ExtractionResult:
        """从图像提取文本和实体"""
        # 1. OCR文字识别
        raw_text = self.ocr_engine.extract_text(image_path)
        
        # 2. 文本清理
        cleaned_text = self.text_cleaner.clean(raw_text)
        
        # 3. 实体识别
        entities = self.ner_processor.extract_entities(cleaned_text)
        
        # 4. 关系解析
        relationships = self.relation_parser.parse_relationships(entities)
        
        return ExtractionResult(
            source_file=image_path,
            raw_text=raw_text,
            cleaned_text=cleaned_text,
            entities=entities,
            relationships=relationships,
            confidence_score=self._calculate_confidence(raw_text, entities)
        )

class ChineseNERProcessor:
    """中文命名实体识别处理器"""
    
    def __init__(self):
        self.person_patterns = self._load_person_patterns()
        self.relation_keywords = self._load_relation_keywords()
        self.date_patterns = self._load_date_patterns()
        
    def extract_entities(self, text: str) -> List[Entity]:
        """提取实体信息"""
        entities = []
        
        # 1. 人名提取
        persons = self._extract_person_names(text)
        entities.extend(persons)
        
        # 2. 关系词提取
        relations = self._extract_relationships(text)
        entities.extend(relations)
        
        # 3. 日期提取
        dates = self._extract_dates(text)
        entities.extend(dates)
        
        # 4. 地点提取
        places = self._extract_places(text)
        entities.extend(places)
        
        return entities
        
    def _extract_person_names(self, text: str) -> List[PersonEntity]:
        """提取人名实体"""
        persons = []
        
        # 中文姓名模式匹配
        name_patterns = [
            r'[赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜][一-龥]{1,3}',  # 常见姓氏+名字
            r'字[一-龥]{1,3}',  # 字号
            r'号[一-龥]{1,3}'   # 别号
        ]
        
        for pattern in name_patterns:
            matches = re.finditer(pattern, text)
            for match in matches:
                person = PersonEntity(
                    text=match.group(),
                    start=match.start(),
                    end=match.end(),
                    confidence=self._calculate_name_confidence(match.group())
                )
                persons.append(person)
                
        return persons
```

#### 3.2 媒体管理器 (MediaManager)
```python
# genealogy/services/media.py
class MediaManager:
    """媒体文件管理服务"""
    
    def __init__(self, project_path: Path):
        self.project_path = project_path
        self.media_root = project_path / 'data' / 'input' / 'media'
        self.db = DatabaseManager(project_path)
        
    def organize_media_files(self) -> MediaOrganizeResult:
        """整理媒体文件"""
        photo_files = self._scan_photo_files()
        organized = {
            'portraits': [],
            'family_photos': [],
            'documents': [],
            'historical': []
        }
        
        for photo_path in photo_files:
            category = self._classify_photo(photo_path)
            target_dir = self.media_root / 'photos' / category
            target_dir.mkdir(exist_ok=True)
            
            # 移动并重命名文件
            new_path = self._move_and_rename(photo_path, target_dir)
            organized[category].append(new_path)
            
        return MediaOrganizeResult(organized)
    
    def match_photos_to_persons(self) -> List[PhotoMatchSuggestion]:
        """匹配照片与人物"""
        unmatched_photos = self._get_unmatched_photos()
        suggestions = []
        
        for photo_path in unmatched_photos:
            # 文件名匹配
            name_matches = self._match_by_filename(photo_path)
            
            # EXIF时间匹配
            date_matches = self._match_by_date(photo_path)
            
            # 生成匹配建议
            if name_matches or date_matches:
                suggestion = PhotoMatchSuggestion(
                    photo_path=photo_path,
                    person_candidates=name_matches + date_matches,
                    confidence_scores=self._calculate_match_confidence(
                        photo_path, name_matches + date_matches
                    )
                )
                suggestions.append(suggestion)
                
        return suggestions
    
    def optimize_photos_for_output(self, format_type: str) -> PhotoOptimizeResult:
        """为输出格式优化照片"""
        all_photos = self._get_all_photos()
        optimized = []
        
        for photo_path in all_photos:
            if format_type == 'html':
                # Web优化: 压缩至合适大小
                optimized_path = self._optimize_for_web(photo_path)
            elif format_type == 'pdf':
                # PDF优化: 高质量但文件较小
                optimized_path = self._optimize_for_pdf(photo_path)
            else:
                optimized_path = photo_path
                
            optimized.append(optimized_path)
            
        return PhotoOptimizeResult(optimized)

class PhotoMatchSuggestion:
    """照片匹配建议"""
    def __init__(self, photo_path: Path, person_candidates: List[Person], 
                 confidence_scores: List[float]):
        self.photo_path = photo_path
        self.person_candidates = person_candidates
        self.confidence_scores = confidence_scores
        self.best_match = person_candidates[0] if person_candidates else None
        self.best_confidence = max(confidence_scores) if confidence_scores else 0.0
```

#### 3.3 验证引擎 (ValidationEngine)
```python
# genealogy/services/validator.py
class ValidationEngine:
    """数据验证引擎"""
    
    def __init__(self, db: DatabaseManager):
        self.db = db
        self.rules = self._load_validation_rules()
        
    def validate_all_data(self) -> ValidationReport:
        """执行完整数据验证"""
        report = ValidationReport()
        
        # 1. 基础数据完整性检查
        completeness_issues = self._check_data_completeness()
        report.add_issues('completeness', completeness_issues)
        
        # 2. 逻辑一致性检查
        consistency_issues = self._check_logical_consistency()
        report.add_issues('consistency', consistency_issues)
        
        # 3. 重复数据检测
        duplicate_issues = self._detect_duplicates()
        report.add_issues('duplicates', duplicate_issues)
        
        # 4. 关系网络验证
        relationship_issues = self._validate_relationship_network()
        report.add_issues('relationships', relationship_issues)
        
        return report
    
    def _check_logical_consistency(self) -> List[ValidationIssue]:
        """逻辑一致性检查"""
        issues = []
        
        # 年龄逻辑检查
        age_issues = self.db.execute_query("""
            SELECT p1.name as parent_name, p2.name as child_name,
                   p1.birth_year, p2.birth_year,
                   (p2.birth_year - p1.birth_year) as age_diff
            FROM relationships r
            JOIN persons p1 ON r.person1_id = p1.id
            JOIN persons p2 ON r.person2_id = p2.id  
            WHERE r.relationship_type IN ('father', 'mother')
            AND p2.birth_year - p1.birth_year < 15
            AND p1.birth_year IS NOT NULL 
            AND p2.birth_year IS NOT NULL
        """)
        
        for row in age_issues:
            issue = ValidationIssue(
                type='age_logic',
                severity='warning',
                message=f"{row['parent_name']}与{row['child_name']}的年龄差异异常: {row['age_diff']}年",
                affected_records=[row['parent_name'], row['child_name']],
                suggested_action="请确认出生年份或关系是否正确"
            )
            issues.append(issue)
            
        return issues
    
    def generate_conflict_resolution_worksheet(self) -> str:
        """生成冲突解决工作表"""
        validation_report = self.validate_all_data()
        
        # 生成Excel格式的冲突解决表
        workbook_path = self.db.project_path / 'data' / 'validation_conflicts.xlsx'
        
        with pd.ExcelWriter(workbook_path) as writer:
            # 年龄冲突表
            age_conflicts = [issue for issue in validation_report.all_issues 
                           if issue.type == 'age_logic']
            if age_conflicts:
                df_age = pd.DataFrame([{
                    '冲突类型': issue.type,
                    '描述': issue.message,
                    '涉及人物': ', '.join(issue.affected_records),
                    '建议操作': issue.suggested_action,
                    '处理状态': '待处理',
                    '处理备注': ''
                } for issue in age_conflicts])
                df_age.to_excel(writer, sheet_name='年龄冲突', index=False)
            
            # 关系冲突表  
            rel_conflicts = [issue for issue in validation_report.all_issues
                           if issue.type == 'relationships']
            if rel_conflicts:
                df_rel = pd.DataFrame([{
                    '冲突类型': issue.type,
                    '描述': issue.message,
                    '涉及人物': ', '.join(issue.affected_records),
                    '建议操作': issue.suggested_action,
                    '处理状态': '待处理',
                    '处理备注': ''
                } for issue in rel_conflicts])
                df_rel.to_excel(writer, sheet_name='关系冲突', index=False)
        
        return str(workbook_path)

class ValidationReport:
    """验证报告"""
    def __init__(self):
        self.issues_by_category = {}
        self.created_at = datetime.now()
        
    @property
    def all_issues(self) -> List[ValidationIssue]:
        """获取所有问题"""
        all_issues = []
        for issues in self.issues_by_category.values():
            all_issues.extend(issues)
        return all_issues
        
    @property 
    def summary(self) -> Dict[str, int]:
        """获取问题摘要"""
        return {
            category: len(issues) 
            for category, issues in self.issues_by_category.items()
        }
        
    def add_issues(self, category: str, issues: List[ValidationIssue]) -> None:
        """添加问题"""
        if category not in self.issues_by_category:
            self.issues_by_category[category] = []
        self.issues_by_category[category].extend(issues)
```

### 4. Data Storage Layer

#### 4.1 数据库管理器 (DatabaseManager)
```python
# genealogy/core/database.py
class DatabaseManager:
    """SQLite数据库管理器"""
    
    def __init__(self, project_path: Path):
        self.project_path = project_path
        self.db_path = project_path / 'data' / 'genealogy.db'
        self._initialize_schema()
        
    def _initialize_schema(self) -> None:
        """初始化数据库结构"""
        with sqlite3.connect(self.db_path) as conn:
            # 创建核心表
            conn.executescript("""
                -- 人物表
                CREATE TABLE IF NOT EXISTS persons (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    first_name TEXT NOT NULL,
                    last_name TEXT NOT NULL,
                    courtesy_name TEXT,
                    alias_names TEXT,
                    generation INTEGER,
                    birth_year INTEGER,
                    birth_month INTEGER,
                    birth_day INTEGER,
                    death_year INTEGER,
                    death_month INTEGER,
                    death_day INTEGER,
                    birth_place TEXT,
                    death_place TEXT,
                    occupation TEXT,
                    biography TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
                
                -- 关系表
                CREATE TABLE IF NOT EXISTS relationships (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    person1_id INTEGER NOT NULL,
                    person2_id INTEGER NOT NULL,
                    relationship_type TEXT NOT NULL,
                    relationship_subtype TEXT,
                    confidence_score REAL DEFAULT 1.0,
                    source_document TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (person1_id) REFERENCES persons(id),
                    FOREIGN KEY (person2_id) REFERENCES persons(id),
                    UNIQUE(person1_id, person2_id, relationship_type)
                );
                
                -- 媒体文件表
                CREATE TABLE IF NOT EXISTS media_files (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    file_path TEXT NOT NULL UNIQUE,
                    file_type TEXT NOT NULL,
                    file_size INTEGER,
                    mime_type TEXT,
                    width INTEGER,
                    height INTEGER,
                    taken_date TIMESTAMP,
                    description TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
                
                -- 人物-媒体关联表
                CREATE TABLE IF NOT EXISTS person_media (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    person_id INTEGER NOT NULL,
                    media_id INTEGER NOT NULL,
                    relationship_type TEXT DEFAULT 'portrait',
                    confidence_score REAL DEFAULT 1.0,
                    x_coordinate INTEGER,
                    y_coordinate INTEGER,
                    width INTEGER,
                    height INTEGER,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (person_id) REFERENCES persons(id),
                    FOREIGN KEY (media_id) REFERENCES media_files(id),
                    UNIQUE(person_id, media_id, relationship_type)
                );
                
                -- 事件表
                CREATE TABLE IF NOT EXISTS events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    person_id INTEGER,
                    event_type TEXT NOT NULL,
                    event_date_year INTEGER,
                    event_date_month INTEGER,
                    event_date_day INTEGER,
                    event_place TEXT,
                    description TEXT,
                    source_document TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (person_id) REFERENCES persons(id)
                );
                
                -- 创建索引
                CREATE INDEX IF NOT EXISTS idx_persons_name ON persons(last_name, first_name);
                CREATE INDEX IF NOT EXISTS idx_persons_generation ON persons(generation);
                CREATE INDEX IF NOT EXISTS idx_relationships_person1 ON relationships(person1_id);
                CREATE INDEX IF NOT EXISTS idx_relationships_person2 ON relationships(person2_id);
                CREATE INDEX IF NOT EXISTS idx_events_person ON events(person_id);
                CREATE INDEX IF NOT EXISTS idx_events_type ON events(event_type);
            """)
            
    def insert_person(self, person_data: Dict[str, Any]) -> int:
        """插入人物记录"""
        with sqlite3.connect(self.db_path) as conn:
            cursor = conn.execute("""
                INSERT INTO persons (
                    first_name, last_name, courtesy_name, alias_names,
                    generation, birth_year, birth_month, birth_day,
                    death_year, death_month, death_day,
                    birth_place, death_place, occupation, biography
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                person_data.get('first_name'),
                person_data.get('last_name'),
                person_data.get('courtesy_name'),
                person_data.get('alias_names'),
                person_data.get('generation'),
                person_data.get('birth_year'),
                person_data.get('birth_month'),
                person_data.get('birth_day'),
                person_data.get('death_year'),
                person_data.get('death_month'),
                person_data.get('death_day'),
                person_data.get('birth_place'),
                person_data.get('death_place'),
                person_data.get('occupation'),
                person_data.get('biography')
            ))
            return cursor.lastrowid
```

## 配置管理

### 系统配置文件
```yaml
# config/system.yaml
system:
  # OCR配置
  ocr:
    engine: "tesseract"  # tesseract | paddleocr
    language: "chi_sim+chi_tra"
    confidence_threshold: 0.75
    
  # 中文处理配置
  chinese:
    enable_traditional: true
    enable_simplified: true
    generation_keywords: ["第", "世", "代", "辈"]
    relationship_keywords: ["父", "母", "子", "女", "兄", "弟", "妻", "夫"]
    
  # 媒体处理配置
  media:
    supported_formats: [".jpg", ".jpeg", ".png", ".tiff", ".bmp"]
    max_file_size: "10MB"
    resize_max_width: 1920
    resize_max_height: 1080
    jpeg_quality: 85
    
  # 验证规则配置
  validation:
    min_parent_child_age_diff: 15
    max_parent_child_age_diff: 60
    max_generation_gap: 8
    
  # 输出配置
  output:
    html:
      template: "modern"
      include_search: true
      responsive_design: true
    pdf:
      template: "traditional"
      page_size: "A4"
      font_family: "SimHei"
      
# 项目配置模板
project:
  name: ""
  description: ""
  family_surname: ""
  starting_generation: 1
  date_format: "yyyy-mm-dd"
  default_language: "zh-CN"
```

## 部署与分发

### 项目结构
```
genealogy-processor/
├── genealogy/                    # 主包
│   ├── __init__.py
│   ├── cli.py                   # CLI入口
│   ├── core/                    # 核心模块
│   │   ├── __init__.py
│   │   ├── project.py           # 项目管理
│   │   ├── pipeline.py          # 处理流水线
│   │   └── database.py          # 数据库管理
│   ├── services/                # 服务模块
│   │   ├── __init__.py
│   │   ├── extractor.py         # 提取服务
│   │   ├── media.py             # 媒体管理
│   │   └── validator.py         # 验证服务
│   ├── exporters/               # 导出模块
│   │   ├── __init__.py
│   │   ├── html.py              # HTML导出
│   │   ├── pdf.py               # PDF导出
│   │   └── data.py              # 数据导出
│   ├── utils/                   # 工具模块
│   │   ├── __init__.py
│   │   ├── text_processing.py   # 文本处理
│   │   ├── image_processing.py  # 图像处理
│   │   └── chinese_utils.py     # 中文处理
│   └── templates/               # 模板文件
│       ├── html/
│       └── pdf/
├── tests/                       # 测试代码
│   ├── unit/
│   ├── integration/
│   └── fixtures/
├── docs/                        # 文档
├── config/                      # 配置文件
├── pyproject.toml              # 项目配置
├── README.md
└── setup.py                    # 安装脚本
```

## 性能优化策略

### 1. 数据库优化
- 合适的索引设计
- 分页查询避免内存溢出
- 批量操作减少IO次数
- 连接池管理

### 2. 媒体文件优化
- 图片压缩和格式转换
- 缩略图生成
- 延迟加载策略
- 文件系统缓存

### 3. 内存管理
- 流式处理大文件
- 及时释放不需要的对象
- 分批处理避免内存峰值
- 垃圾回收监控

### 4. 处理速度优化
- 多进程并行处理
- 异步IO操作
- 缓存常用数据
- 增量处理支持

这个架构设计文档提供了系统的完整技术视图，包含了详细的模块设计、数据结构、配置管理和性能考虑。
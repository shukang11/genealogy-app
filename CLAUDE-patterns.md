# CLAUDE 代码模式与约定

## 代码架构模式 (第二阶段升级完成 + 测试阶段完成)

### 命令行工具模式 ✅
项目采用现代Python CLI工具的标准模式，实际实现包含8个核心命令：

```python
# genealogy/cli.py - 实际实现的CLI结构
import click
from .core.project import Project
from .core.validator import Validator 
from .core.generator import Generator
from .core.id_manager import IDManager

@click.group()
@click.version_option(version="0.1.0")
@click.option('--verbose', '-v', is_flag=True, help='详细输出')
@click.pass_context
def cli(ctx, verbose):
    """族谱生成器 - 将结构化家族数据转换为精美族谱"""
    ctx.ensure_object(dict)
    ctx.obj['verbose'] = verbose

# 实际实现的8个命令:
# genealogy init <project_name>
# genealogy generation add <N>
# genealogy validate [--refs] [--orphans]
# genealogy generate [--html] [--pdf] [--template]
# genealogy serve [--port] [--host]
# genealogy id create/parse
# genealogy stats
```

### 数据处理流水线模式 ✅

```python
# genealogy/core/generator.py - 实际实现
class Generator:
    """族谱生成器核心类"""
    
    def __init__(self, project: Project):
        self.project = project
        self.templates_dir = Path(__file__).parent.parent / "templates"
        self.jinja_env = Environment(
            loader=FileSystemLoader(str(self.templates_dir / "html")),
            autoescape=True
        )
        
    def generate_html(self, template_name: str = "modern", output_dir: Path = None) -> Path:
        """生成HTML族谱 - 实际工作流程"""
        # 1. 准备模板数据
        template_data = self._prepare_template_data()
        
        # 2. 选择模板（支持fallback到内置模板）
        try:
            template = self.jinja_env.get_template(f"{template_name}.html")
        except Exception:
            template = Template(self._get_builtin_template())
        
        # 3. 渲染和输出
        html_content = template.render(**template_data)
        output_file = output_dir / "family-tree.html"
        with open(output_file, 'w', encoding='utf-8') as f:
            f.write(html_content)
        return output_file
```

### 模板系统模式

```python
# genealogy/templates/base.py
class BaseTemplate:
    """模板基类"""
    
    def __init__(self, config: TemplateConfig):
        self.config = config
        
    def render(self, data: FamilyData) -> str:
        """渲染模板内容"""
        raise NotImplementedError
        
    def get_assets(self) -> List[Asset]:
        """获取模板资源文件"""
        return []

class HTMLTemplate(BaseTemplate):
    """HTML输出模板"""
    
    def render(self, data: FamilyData) -> str:
        # 使用Jinja2或类似模板引擎
        template = self.env.get_template('family_tree.html')
        return template.render(
            persons=data.persons,
            relationships=data.relationships,
            config=self.config
        )
```

## 数据模型模式 ✅

### Pydantic v2数据模型 (第二阶段升级) ✅

```python
# genealogy/core/project.py - 第二阶段升级后的独立关系模型
from pydantic import BaseModel, Field, field_validator, model_validator
from enum import Enum
from typing import Dict, List, Optional
from dataclasses import dataclass, field

class Person(BaseModel):
    """人物数据模型 - 第二阶段：纯个人信息，关系独立"""
    id: str = Field(..., description="人物唯一标识符")
    name: str = Field(..., min_length=1, description="姓名")
    gender: Optional[str] = Field(default=None, description="性别")
    birth_year: Optional[int] = Field(default=None, ge=1, le=9999, description="出生年份")
    death_year: Optional[int] = Field(default=None, ge=1, le=9999, description="去世年份")
    story: Optional[str] = Field(default=None, description="人物故事")
    photos: List[str] = Field(default_factory=list, description="照片文件路径列表")
    courtesy_name: Optional[str] = Field(default=None, description="字号")
    birth_order: Optional[int] = Field(default=None, ge=1, description="排行")
    birth_order_text: Optional[str] = Field(default=None, description="排行文字描述")

    # 关系信息已独立到Relationship模型中
    # Person模型只保留个人属性，不再存储关系信息

    @field_validator('gender')
    @classmethod
    def validate_gender(cls, v):
        if v is not None and v not in ['male', 'female']:
            raise ValueError('性别必须是 male 或 female')
        return v

    @model_validator(mode='after')
    def validate_years(self):
        if self.birth_year and self.death_year and self.death_year <= self.birth_year:
            raise ValueError(f'去世年份({self.death_year})不能早于或等于出生年份({self.birth_year})')
        return self

class RelationshipType(Enum):
    """关系类型枚举 - 支持中国族谱复杂关系"""
    SPOUSE = "spouse"                # 婚姻伴侣
    PARENT_CHILD = "parent_child"    # 亲子关系
    ADOPTION = "adoption"            # 过继关系（继子女）
    ADOPTION_OUT = "adoption_out"    # 出嗣关系（把儿子给兄弟作子嗣）
    SIBLING = "sibling"              # 兄弟姐妹关系

class Relationship(BaseModel):
    """关系数据模型 - 第二阶段：独立表示所有家庭关系"""
    type: RelationshipType = Field(..., description="关系类型")
    
    # 通用关系字段（用于配偶、兄弟姐妹等平等关系）
    person1: Optional[str] = Field(default=None, description="关系中的第一个人物ID")
    person2: Optional[str] = Field(default=None, description="关系中的第二个人物ID")
    
    # 层级关系字段（用于父子关系等）
    parent: Optional[str] = Field(default=None, description="父母ID")
    child: Optional[str] = Field(default=None, description="子女ID")
    
    # 过继/出嗣关系专用字段
    biological_parent: Optional[str] = Field(default=None, description="生物学父母ID")
    adoptive_parent: Optional[str] = Field(default=None, description="养父母/继父母ID")
    adoptive_child: Optional[str] = Field(default=None, description="过继的子女ID")
    
    # 关系属性
    is_biological: Optional[bool] = Field(default=True, description="是否为生物学关系")
    start_date: Optional[str] = Field(default=None, description="关系开始时间")
    end_date: Optional[str] = Field(default=None, description="关系结束时间")
    notes: Optional[str] = Field(default=None, description="关系备注")
    confidence: Optional[float] = Field(default=1.0, ge=0.0, le=1.0, description="关系确定性(0-1)")

    @model_validator(mode='after')
    def validate_relationship_fields(self):
        """验证关系字段的合理性"""
        rel_type = self.type
        
        if rel_type == RelationshipType.SPOUSE:
            if not (self.person1 and self.person2):
                raise ValueError('配偶关系必须指定person1和person2')
        elif rel_type == RelationshipType.PARENT_CHILD:
            if not (self.parent and self.child):
                raise ValueError('亲子关系必须指定parent和child')
        elif rel_type == RelationshipType.ADOPTION_OUT:
            if not (self.biological_parent and self.adoptive_parent and self.adoptive_child):
                raise ValueError('出嗣关系必须指定biological_parent、adoptive_parent和adoptive_child')
        # ... 其他关系类型验证
        
        return self

@dataclass
class Generation:
    """世代数据模型 - 第二阶段：支持独立关系"""
    number: int
    name: str
    persons: List[Person] = field(default_factory=list)
    relationships: List[Relationship] = field(default_factory=list)  # 独立关系列表
    character: Optional[str] = None  # 世代字辈
```

### 中文处理模式

```python
# genealogy/utils/chinese.py
import jieba
import re

class ChineseProcessor:
    """中文文本处理器"""
    
    SURNAME_PATTERNS = [
        r'[赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜]',
        # 复姓处理
        r'(?:欧阳|太史|端木|上官|司马|东方|独孤|南宫|万俟|闻人|夏侯|诸葛|尉迟|公羊|赫连|澹台|皇甫|宗政|濮阳|公冶|太叔|申屠|公孙|慕容|仲孙|钟离|长孙|宇文|城阳|微生)'
    ]
    
    @staticmethod
    def extract_person_names(text: str) -> List[str]:
        """提取文本中的人名"""
        names = []
        for pattern in ChineseProcessor.SURNAME_PATTERNS:
            matches = re.findall(f'{pattern}[一-龥]{{1,3}}', text)
            names.extend(matches)
        return list(set(names))
        
    @staticmethod
    def detect_relationships(text: str) -> List[str]:
        """检测关系词"""
        relation_patterns = {
            'father': ['父', '爸', '爹'],
            'mother': ['母', '妈', '娘'],
            'son': ['子', '儿子', '男'],
            'daughter': ['女', '女儿']
        }
        
        found_relations = []
        for relation_type, keywords in relation_patterns.items():
            for keyword in keywords:
                if keyword in text:
                    found_relations.append(relation_type)
        
        return found_relations
```

## 错误处理模式

### 统一异常处理

```python
# genealogy/exceptions.py
class GenealogyError(Exception):
    """基础异常类"""
    pass

class DataValidationError(GenealogyError):
    """数据验证错误"""
    def __init__(self, field: str, message: str):
        self.field = field
        self.message = message
        super().__init__(f"{field}: {message}")

class TemplateError(GenealogyError):
    """模板处理错误"""
    pass

# genealogy/core/error_handler.py
def handle_errors(func):
    """错误处理装饰器"""
    def wrapper(*args, **kwargs):
        try:
            return func(*args, **kwargs)
        except DataValidationError as e:
            click.echo(f"数据验证错误: {e}", err=True)
            sys.exit(1)
        except TemplateError as e:
            click.echo(f"模板处理错误: {e}", err=True)
            sys.exit(1)
        except Exception as e:
            click.echo(f"未知错误: {e}", err=True)
            sys.exit(1)
    return wrapper

@cli.command()
@handle_errors
def generate(data_file):
    # 命令实现
    pass
```

## 配置管理模式

### YAML配置文件

```python
# genealogy/config.py
import yaml
from pathlib import Path
from typing import Dict, Any

class Config:
    """配置管理器"""
    
    def __init__(self, config_file: Path = None):
        self.config_file = config_file or Path('genealogy.yaml')
        self.data = self.load_config()
        
    def load_config(self) -> Dict[str, Any]:
        """加载配置文件"""
        if self.config_file.exists():
            with open(self.config_file, 'r', encoding='utf-8') as f:
                return yaml.safe_load(f) or {}
        return self.default_config()
        
    def default_config(self) -> Dict[str, Any]:
        """默认配置"""
        return {
            'output': {
                'html': {
                    'template': 'modern',
                    'theme': 'default'
                },
                'pdf': {
                    'template': 'traditional',
                    'page_size': 'A4'
                }
            },
            'processing': {
                'image_quality': 85,
                'max_image_size': '2MB'
            }
        }
```

## 测试模式

### 单元测试结构

```python
# tests/test_generator.py
import pytest
from genealogy.core import Generator
from genealogy.models import FamilyData

class TestGenerator:
    """生成器测试类"""
    
    @pytest.fixture
    def sample_data(self):
        """测试数据fixture"""
        return FamilyData(
            metadata={'family_name': '张氏'},
            persons=[
                {'id': 'p1', 'name': '张三', 'birth_year': 1920}
            ],
            relationships=[]
        )
        
    def test_html_generation(self, sample_data):
        """测试HTML生成"""
        generator = Generator()
        result = generator.generate_html(sample_data)
        assert '<html>' in result
        assert '张三' in result
        
    def test_data_validation(self):
        """测试数据验证"""
        invalid_data = {
            'persons': [
                {'id': 'p1', 'name': '张三', 'birth_year': 2050}  # 无效年份
            ]
        }
        
        with pytest.raises(DataValidationError):
            FamilyData(**invalid_data)
```

## 文档模式

### README结构

```markdown
# 族谱生成器

## 快速开始

### 安装
```bash
pip install genealogy-generator
```

### 基本使用
```bash
# 初始化项目
genealogy init

# 生成HTML族谱
genealogy generate family.json --format html

# 生成PDF族谱  
genealogy generate family.json --format pdf
```

### 数据格式
```json
{
  "metadata": {
    "family_name": "张氏",
    "created": "2024-01-01"
  },
  "persons": [
    {
      "id": "p1",
      "name": "张三",
      "birth_year": 1920,
      "story": "生于乱世..."
    }
  ],
  "relationships": [
    {
      "parent_id": "p1", 
      "child_id": "p2"
    }
  ]
}
```
```

## 性能优化模式

### 惰性加载

```python
# genealogy/core/generator.py - 实际模板加载实现
class Generator:
    """族谱生成器 - 支持延迟模板加载"""
    
    def __init__(self, project: Project):
        self.project = project
        # 延迟初始化模板目录和Jinja环境
        self._jinja_env = None
        self._templates_dir = None
    
    @property 
    def jinja_env(self):
        """延迟加载Jinja环境"""
        if self._jinja_env is None:
            current_dir = Path(__file__).parent.parent
            self.templates_dir = current_dir / "templates"
            self._jinja_env = Environment(
                loader=FileSystemLoader(str(self.templates_dir / "html")),
                autoescape=True
            )
        return self._jinja_env
    
    def generate_html(self, template_name: str = "modern", output_dir: Path = None):
        """生成HTML - 支持模板fallback"""
        try:
            template = self.jinja_env.get_template(f"{template_name}.html")
        except Exception:
            # fallback到内置模板
            template = Template(self._get_builtin_template())
        return template
```

### 缓存模式

```python
# genealogy/core/project.py - 实际缓存实现
class Project:
    """项目管理器 - 内置数据缓存"""
    
    def __init__(self, project_path: Path):
        self.project_path = Path(project_path)
        # 缓存加载的数据
        self.metadata: Optional[ProjectMetadata] = None
        self.generations: Dict[int, Generation] = {}
        self.id_manager = IDManager(self.project_path)
        
        # 如果项目存在，加载数据（一次性缓存）
        if self.exists():
            self.load_project()
    
    def get_all_persons(self) -> List[Person]:
        """获取所有人物数据 - 利用已缓存的generations数据"""
        all_persons = []
        for generation in self.generations.values():
            all_persons.extend(generation.persons)
        return all_persons
    
    def get_person_by_id(self, person_id: str) -> Optional[Person]:
        """根据ID查找人物 - O(n)搜索，适合当前数据规模"""
        for generation in self.generations.values():
            for person in generation.persons:
                if person.id == person_id:
                    return person
        return None
```

## CLI命令模式（完整实现并验证）✅

```bash
# 8个核心CLI命令的实际使用模式 - 已在test-family项目中验证

# 1. 项目初始化 ✅
genealogy init test-family --description "测试家族族谱"
# 创建: genealogy.yaml, family-index.yaml, README.md, output/

# 2. 世代管理 ✅
genealogy generation add 1 --name "第一世" --character "始"
genealogy generation add 2 --name "第二世" --character "文"
# 创建: 世代1/, 世代2/ 目录结构和默认JSON文件

# 3. 数据验证 ✅
genealogy validate                    # 基础验证 - 结构、必需字段
genealogy validate --refs --orphans  # 完整验证 - 跨引用、孤儿记录

# 4. 族谱生成 ✅
genealogy generate                    # 默认HTML - family-tree.html
genealogy generate --html --pdf       # 多格式 - HTML + PDF说明
genealogy generate --template modern  # 指定模板 - 支持模板系统

# 5. 预览服务 ✅
genealogy serve --port 8000
# 启动HTTP服务器，自动打开浏览器预览

# 6. ID工具 ✅
genealogy id create --generation 1 --name "张始祖" --suffix "main"
# 输出: geneal_01_张始祖_main
genealogy id parse "geneal_01_张始祖_main"
# 输出: 世代序号:1, 人物姓名:张始祖, ID后缀:main

# 7. 项目统计 ✅
genealogy stats
# 显示: 项目名称、世代数量、人物数量、ID统计等
```

## 核心设计模式总结 (已实现并验证) ✅

1. **按世代分层架构** ✅ - 每个世代独立管理，支持跨世代引用
   - 实现: 世代1/, 世代2/ 目录结构
   - 验证: test-family项目成功运行

2. **标准化ID系统** ✅ - geneal_XX_name_suffix格式，全局唯一
   - 实现: IDManager类，ID注册表，冲突检测
   - 验证: geneal_01_张始祖_main, geneal_02_张文昇_eldest 等实例

3. **数据驱动验证** ✅ - 多层次验证：结构、完整性、逻辑一致性
   - 实现: Validator类，基础验证、跨引用验证、孤儿检测
   - 验证: validate命令检测到资源文件缺失等问题

4. **内置模板系统** ✅ - Jinja2集成，内置fallback模板
   - 实现: templates/html目录，_get_builtin_template()方法
   - 验证: 生成的HTML族谱样式美观，响应式设计

5. **项目生命周期管理** ✅ - 从初始化到生成的完整工作流
   - 实现: Project类，自动索引维护，配置管理
   - 验证: init -> generation add -> validate -> generate 完整流程

6. **CLI优先设计** ✅ - 面向维护者的专业工具
   - 实现: Click框架，8个核心命令，help文档
   - 验证: 命令设计直观，错误处理完善

## TOML数据处理模式 (第二阶段新增) ✅

### 独立关系格式TOML解析

```python
# genealogy/parsers/toml_parser.py - 第二阶段TOML处理模式
import tomllib
import tomli_w
from pathlib import Path
from typing import List, Optional, Dict, Any

class TomlParser:
    """TOML格式解析器 - 支持独立关系模型"""
    
    @staticmethod
    def parse_generation_directory(gen_dir: Path) -> Optional[Generation]:
        """解析TOML格式的世代目录"""
        persons_file = gen_dir / "persons.toml"
        
        with open(persons_file, "rb") as f:
            toml_data = tomllib.load(f)
        
        # 解析人物数据（纯个人信息）
        persons_data = toml_data.get("persons", [])
        persons = []
        for person_data in persons_data:
            person = Person(
                id=person_data["id"],
                name=person_data["name"],
                gender=person_data.get("gender"),
                birth_year=person_data.get("birth_year"),
                # 不再包含关系字段
            )
            persons.append(person)
        
        # 解析独立关系数据
        relationships_data = toml_data.get("relationships", [])
        relationships = []
        for rel_data in relationships_data:
            relationship = Relationship(
                type=RelationshipType(rel_data.get("type")),
                person1=rel_data.get("person1"),
                person2=rel_data.get("person2"),
                parent=rel_data.get("parent"),
                child=rel_data.get("child"),
                biological_parent=rel_data.get("biological_parent"),
                adoptive_parent=rel_data.get("adoptive_parent"),
                adoptive_child=rel_data.get("adoptive_child"),
                notes=rel_data.get("notes"),
            )
            relationships.append(relationship)
        
        return Generation(
            number=generation_num,
            name=generation_meta.generation_name,
            persons=persons,
            relationships=relationships,  # 独立关系列表
        )
```

### TOML数据格式模式

```toml
# persons.toml - 第二阶段独立关系格式
[meta]
generation_name = "文字辈"
character = "文"
notes = "第二世，包含出嗣关系"

# 纯个人信息区块
[[persons]]
id = "gen02_wensheng_001"
name = "文昇"
gender = "male"
story = "长子，妻魏氏，有二子：长子守贵，次子守荣（出嗣给文起）"

[[persons]]
id = "gen02_wenqi_001"
name = "文起"
gender = "male"
story = "次子，妻陈氏，嗣子守荣（承嗣自文昇）"

# 独立关系区块
[[relationships]]
type = "spouse"
person1 = "gen02_wensheng_001"
person2 = "gen02_weishi_001"
notes = "文昇与魏氏夫妻关系"

[[relationships]]
type = "parent_child"
parent = "gen02_wensheng_001"
child = "gen03_shougui_001"
notes = "文昇的长子守贵"

# 出嗣关系（复杂中国族谱关系）
[[relationships]]
type = "adoption_out"
biological_parent = "gen02_wensheng_001"
adoptive_parent = "gen02_wenqi_001"
adoptive_child = "gen03_shourong_001"
notes = "守荣从文昇出嗣给文起"
```

## 关系处理引擎模式 (第二阶段重构) ✅

### 独立关系查询模式

```python
# genealogy/core/relationship_resolver.py - 第二阶段关系处理引擎
class RelationshipResolver:
    """关系推导和解析器 - 基于独立关系模型"""
    
    def __init__(self, project: Project):
        self.project = project
    
    def get_children_of(self, person_id: str) -> List[Person]:
        """获取某人的所有子女（基于关系数据）"""
        children = []
        for relationship in self.project.get_all_relationships():
            if (relationship.type == RelationshipType.PARENT_CHILD and 
                relationship.parent == person_id):
                child = self.project.get_person_by_id(relationship.child)
                if child:
                    children.append(child)
        return children
    
    def get_adoptive_parents_of(self, person_id: str) -> List[Person]:
        """获取某人的所有养父母"""
        adoptive_parents = []
        for rel in self.project.get_all_relationships():
            if (rel.type in [RelationshipType.ADOPTION, RelationshipType.ADOPTION_OUT] and 
                rel.adoptive_child == person_id):
                adoptive_parent = self.project.get_person_by_id(rel.adoptive_parent)
                if adoptive_parent:
                    adoptive_parents.append(adoptive_parent)
        return adoptive_parents
    
    def get_adoption_out_relationships(self) -> List[Relationship]:
        """获取所有出嗣关系"""
        return [rel for rel in self.project.get_all_relationships() 
                if rel.type == RelationshipType.ADOPTION_OUT]
```

### 实现质量评估 (第二阶段升级)
- **代码架构**: 独立关系模型，关注点分离更清晰
- **数据模型**: Pydantic v2强类型验证，@model_validator支持
- **错误处理**: 统一的错误信息格式，用户友好
- **性能**: 按需加载，数据缓存，关系动态查询
- **可维护性**: TOML格式更人性化，代码库简化
- **可扩展性**: 独立关系模型支持复杂中国族谱关系
- **复杂关系支持**: 出嗣、过继等传统家族关系完整实现

## 第二阶段验证成果

### 复杂关系场景验证 ✅
- **出嗣关系**: 文昇次子守荣出嗣给文起的具体场景完整实现
- **关系推导**: 自动推导兄弟姐妹关系（守贵<->守荣，共同母亲魏氏）
- **数据验证**: test-4gen-validation项目：5世代21人物完整验证通过
- **查询API**: adoptive_parents, adoptive_children, adoption_out_relationships等查询正常工作

### 架构优势体现
1. **数据一致性**: 独立关系避免双向引用的一致性问题
2. **扩展性**: 新关系类型易于添加，不影响Person模型
3. **维护性**: 关系变更不需要修改多个Person对象
4. **查询灵活性**: 基于关系数据的动态查询，支持复杂场景

这些第二阶段的模式升级在test-4gen-validation项目的实际测试中证明了其对复杂中国族谱关系的完整支持，为第三阶段高级功能开发提供了强大的架构基础。

## 测试模式 (测试阶段新增) ✅

### pytest测试架构模式

```python
# tests/conftest.py - 共享测试配置
import pytest
import tempfile
import shutil
from pathlib import Path
from genealogy.core.project import Person, Relationship, RelationshipType, Generation

@pytest.fixture
def temp_dir():
    """创建临时目录fixture"""
    temp_path = Path(tempfile.mkdtemp())
    yield temp_path
    shutil.rmtree(temp_path)

@pytest.fixture
def sample_persons() -> List[Person]:
    """示例人物数据fixture"""
    return [
        Person(id="gen01_始祖_001", name="张始祖", gender="male", birth_year=1800),
        Person(id="gen02_wensheng_001", name="张文昇", gender="male", birth_year=1830),
    ]

@pytest.fixture
def sample_relationships(sample_persons) -> List[Relationship]:
    """示例关系数据fixture"""
    return [
        Relationship(type=RelationshipType.PARENT_CHILD, parent="gen01_始祖_001", child="gen02_wensheng_001"),
    ]
```

### 单元测试模式

```python
# tests/test_basic.py - 基本功能测试模式
import pytest
from genealogy.core.project import Person, Relationship, RelationshipType

class TestBasicModels:
    """基本模型测试类"""
    
    def test_person_creation_valid(self):
        """测试有效人物创建"""
        person = Person(id="gen01_test_001", name="测试人物", gender="male", birth_year=1900)
        assert person.id == "gen01_test_001"
        assert person.name == "测试人物"
    
    def test_person_creation_invalid_gender(self):
        """测试无效性别验证"""
        with pytest.raises(ValueError) as exc_info:
            Person(id="gen01_test_001", name="测试人物", gender="无效性别")
        assert "性别必须是 male 或 female" in str(exc_info.value)
    
    def test_relationship_creation_parent_child(self):
        """测试父子关系创建"""
        rel = Relationship(type=RelationshipType.PARENT_CHILD, parent="gen01_father_001", child="gen02_son_001")
        assert rel.type == RelationshipType.PARENT_CHILD
        assert rel.parent == "gen01_father_001"
```

### 高覆盖率测试模式

```python
# tests/test_core/test_id_manager_simple.py - ID管理器高覆盖率测试
class TestIDManager:
    """ID管理器测试类 - 97%覆盖率"""
    
    def test_generate_id_old_format(self):
        """测试生成旧格式ID"""
        id_str = IDManager.generate_id(generation=1, name="张三", suffix="main", format_type="old")
        assert id_str == "geneal_01_张三_main"
    
    def test_parse_id_new_format(self):
        """测试解析新格式ID"""
        result = IDManager.parse_id("gen01_张三_001")
        assert result["generation"] == 1
        assert result["name"] == "张三"
        assert result["format"] == "new"
    
    def test_edge_cases(self, temp_dir):
        """测试边界情况"""
        manager = IDManager(temp_dir)
        # 测试特殊字符清理
        id_with_special = IDManager.generate_id(1, "张@三#", "main", "old")
        assert id_with_special == "geneal_01_张三_main"
```

### 自定义测试运行器模式

```python
# run_tests.py - 自定义测试运行器
import subprocess
import sys
import argparse

def run_basic_tests(verbose=False):
    """运行基本测试"""
    cmd = "uv run pytest tests/test_basic.py tests/test_core/test_id_manager_simple.py"
    if verbose:
        cmd += " -v"
    return run_command(cmd, "运行核心功能测试")

def run_with_coverage(verbose=False):
    """运行测试并生成覆盖率报告"""
    cmd = "uv run pytest --cov=genealogy --cov-report=term-missing --cov-report=html"
    if verbose:
        cmd += " -v"
    success = run_command(cmd, "运行测试并生成覆盖率报告")
    if success:
        print("覆盖率报告已生成: htmlcov/index.html")
    return success
```

### 测试配置模式

```toml
# pyproject.toml - 测试配置
[tool.pytest.ini_options]
testpaths = ["tests"]
python_files = ["test_*.py", "*_test.py"]
python_classes = ["Test*"]
python_functions = ["test_*"]
addopts = [
    "-v",
    "--cov=genealogy",
    "--cov-report=term-missing",
    "--cov-report=html:htmlcov",
]

[dependency-groups]
dev = [
    "pytest>=8.4.1",
    "pytest-asyncio>=1.1.0",
    "pytest-cov>=6.2.1",
]
```

## 测试阶段成果总结

### ✅ 完成的测试基础设施
1. **pytest集成**: 28个测试用例，100%通过率
2. **覆盖率报告**: 整体17%，核心模块97%覆盖
3. **自动化测试运行**: run_tests.py脚本，支持多种运行模式
4. **测试文档**: TESTING.md完整指南

### 🎯 测试质量保证
- **数据模型测试**: Person/Relationship创建、验证、边界情况
- **ID管理器测试**: 生成、解析、注册、查找、边界情况等16个测试场景
- **错误处理测试**: 无效输入、约束验证、异常处理
- **性能测试**: 大量数据处理、极端参数测试

### 🔧 测试工具链
- **pytest**: 主测试框架
- **pytest-cov**: 覆盖率分析
- **fixtures**: 可复用测试数据
- **临时目录**: 文件操作安全隔离
- **自定义运行器**: 一键测试和报告生成

这个完整的测试体系为项目的稳定性和可靠性提供了坚实保障，支持持续集成和重构的信心。
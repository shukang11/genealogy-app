"""
项目管理和世代数据加载
"""

import yaml
import re
from enum import Enum
from pathlib import Path
from typing import Dict, List, Optional
from dataclasses import dataclass, field
from pydantic import BaseModel, Field, field_validator, model_validator
from .id_manager import IDManager


class Person(BaseModel):
    """人物数据模型"""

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
        """验证性别字段"""
        if v is not None and v not in ['male', 'female']:
            raise ValueError('性别必须是 male 或 female')
        return v

    @field_validator('id')
    @classmethod
    def validate_id(cls, v):
        """验证ID格式"""
        if not v:
            raise ValueError('ID不能为空')
        
        # 验证ID格式：gen01_姓名_序号 或 旧格式
        id_pattern = r'^(gen\d{2}_[^_]+_\d{3}|geneal_\d{2}_[^_]+_\w+)$'
        if not re.match(id_pattern, v):
            raise ValueError(f'ID格式不正确: {v}')
        return v

    @model_validator(mode='after')
    def validate_years(self):
        """验证出生年份和去世年份的逻辑关系"""
        birth_year = self.birth_year
        death_year = self.death_year
        
        if birth_year is not None and death_year is not None:
            if death_year <= birth_year:
                raise ValueError(f'去世年份({death_year})不能早于或等于出生年份({birth_year})')
        
        return self


class RelationshipType(Enum):
    """关系类型枚举"""
    # 婚姻伴侣
    SPOUSE = "spouse"
    # 亲子关系
    PARENT_CHILD = "parent_child"
    # 过继关系（继子女）
    ADOPTION = "adoption"
    # 出嗣关系（把儿子给兄弟作子嗣）
    ADOPTION_OUT = "adoption_out"
    # 兄弟姐妹关系
    SIBLING = "sibling"


class Relationship(BaseModel):
    """关系数据模型 - 独立表示所有家庭关系"""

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
            # 配偶关系需要person1和person2
            if not (self.person1 and self.person2):
                raise ValueError('配偶关系必须指定person1和person2')
            if self.person1 == self.person2:
                raise ValueError('配偶关系的两个人物不能相同')
        
        elif rel_type == RelationshipType.PARENT_CHILD:
            # 亲子关系需要parent和child
            if not (self.parent and self.child):
                raise ValueError('亲子关系必须指定parent和child')
            if self.parent == self.child:
                raise ValueError('父母和子女不能是同一人')
        
        elif rel_type == RelationshipType.ADOPTION_OUT:
            # 出嗣关系需要生物学父母、养父母、子女三方
            if not (self.biological_parent and self.adoptive_parent and self.adoptive_child):
                raise ValueError('出嗣关系必须指定biological_parent、adoptive_parent和adoptive_child')
            if len({self.biological_parent, self.adoptive_parent, self.adoptive_child}) != 3:
                raise ValueError('出嗣关系的三个角色必须是不同的人')
        
        elif rel_type == RelationshipType.ADOPTION:
            # 过继关系需要养父母和子女
            if not (self.adoptive_parent and self.adoptive_child):
                raise ValueError('过继关系必须指定adoptive_parent和adoptive_child')
            if self.adoptive_parent == self.adoptive_child:
                raise ValueError('养父母和养子女不能是同一人')
        
        elif rel_type == RelationshipType.SIBLING:
            # 兄弟姐妹关系需要person1和person2
            if not (self.person1 and self.person2):
                raise ValueError('兄弟姐妹关系必须指定person1和person2')
            if self.person1 == self.person2:
                raise ValueError('兄弟姐妹关系的两个人物不能相同')
        
        return self


@dataclass
class Generation:
    """世代数据模型"""

    number: int
    name: str
    persons: List[Person] = field(default_factory=list)
    relationships: List[Relationship] = field(default_factory=list)
    character: Optional[str] = None  # 世代字辈


@dataclass
class ProjectMetadata:
    """项目元数据"""

    name: str
    description: Optional[str] = None
    created_date: Optional[str] = None
    author: Optional[str] = None
    total_generations: int = 0
    total_persons: int = 0


class Project:
    """族谱项目管理器"""

    def __init__(self, project_path: Path):
        self.project_path = Path(project_path)
        self.metadata: Optional[ProjectMetadata] = None
        self.generations: Dict[int, Generation] = {}
        self.id_manager = IDManager(self.project_path)

        # 如果项目存在，加载数据
        if self.exists():
            self.load_project()

    def exists(self) -> bool:
        """检查项目是否存在"""
        return (self.project_path / "genealogy.yaml").exists()

    def create_project(self, name: str, description: str = "") -> bool:
        """
        创建新项目

        Args:
            name: 项目名称
            description: 项目描述

        Returns:
            创建成功返回True
        """
        if self.exists():
            return False

        # 创建目录结构
        self.project_path.mkdir(parents=True, exist_ok=True)
        (self.project_path / "output").mkdir(exist_ok=True)

        # 创建项目配置
        self.metadata = ProjectMetadata(name=name, description=description)

        # 创建配置文件
        config = {
            "project": {"name": name, "description": description, "version": "1.0"},
            "output": {"html": {"template": "modern", "theme": "default"}},
        }

        with open(self.project_path / "genealogy.yaml", "w", encoding="utf-8") as f:
            yaml.dump(config, f, default_flow_style=False, allow_unicode=True)

        # 创建索引文件
        index = {
            "metadata": {"name": name, "total_generations": 0, "total_persons": 0},
            "persons_index": {},
            "relationships_summary": [],
        }

        with open(self.project_path / "family-index.yaml", "w", encoding="utf-8") as f:
            yaml.dump(index, f, default_flow_style=False, allow_unicode=True)

        # 创建README
        readme_content = f"""# {name}

这是一个使用族谱生成器创建的项目。

## 目录结构

- `genealogy.yaml` - 项目配置文件
- `family-index.yaml` - 人物和关系索引
- `genNN_世代名称/` - 各世代数据目录
  - `persons.toml` - 人物数据
  - `resources/` - 媒体资源
- `output/` - 生成的族谱文件

## 使用方法

```bash
# 添加新世代
genealogy generation add 1

# 验证数据
genealogy validate

# 生成族谱
genealogy generate

# 本地预览
genealogy serve
```
"""

        with open(self.project_path / "README.md", "w", encoding="utf-8") as f:
            f.write(readme_content)

        return True

    def add_toml_generation(
        self, generation_num: int, name: str = "", character: str = ""
    ) -> bool:
        """
        添加新的TOML格式世代

        Args:
            generation_num: 世代序号
            name: 世代名称
            character: 世代字辈

        Returns:
            创建成功返回True
        """
        gen_dir = (
            self.project_path
            / f"gen{generation_num:02d}_{name or f'第{generation_num}世'}"
        )

        if gen_dir.exists():
            return False

        from ..parsers.toml_parser import TomlParser

        success = TomlParser.create_template_toml(
            gen_dir, generation_num, name or f"第{generation_num}世"
        )

        if success:
            # 更新项目索引
            self._update_project_index()

        return success

    def load_project(self):
        """加载项目数据"""
        if not self.exists():
            return

        # 加载项目配置
        with open(self.project_path / "genealogy.yaml", "r", encoding="utf-8") as f:
            config = yaml.safe_load(f)
            project_config = config.get("project", {})
            self.metadata = ProjectMetadata(
                name=project_config.get("name", ""),
                description=project_config.get("description", ""),
            )

        # 加载所有世代数据
        self._load_all_generations()

        # 解析和推导关系
        self._resolve_relationships()

    def _load_all_generations(self):
        """加载所有世代数据"""
        self.generations.clear()

        # 扫描TOML格式的世代目录 (genNN_xxx)
        for gen_dir in sorted(self.project_path.glob("gen*_*")):
            if not gen_dir.is_dir():
                continue

            generation = self._load_toml_generation(gen_dir)

            if generation:
                self.generations[generation.number] = generation

    def _load_toml_generation(self, gen_dir: Path) -> Optional[Generation]:
        """加载TOML格式的世代数据"""
        from ..parsers.toml_parser import TomlParser

        try:
            generation = TomlParser.parse_generation_directory(gen_dir)

            if generation:
                # 注册所有人物ID
                for person in generation.persons:
                    self.id_manager.register_id(
                        person.id, generation.number, str(gen_dir / "persons.toml")
                    )

            return generation

        except Exception as e:
            print(f"加载TOML世代数据失败 {gen_dir}: {e}")
            return None

    def _resolve_relationships(self):
        """解析和推导关系"""
        try:
            from .relationship_resolver import RelationshipResolver

            resolver = RelationshipResolver(self)
            resolver.resolve_all_relationships()
        except Exception as e:
            print(f"关系推导失败: {e}")

    def get_all_persons(self) -> List[Person]:
        """获取所有人物数据"""
        all_persons = []
        for generation in self.generations.values():
            all_persons.extend(generation.persons)
        return all_persons

    def get_all_relationships(self) -> List[Relationship]:
        """获取所有关系数据"""
        all_relationships = []
        for generation in self.generations.values():
            all_relationships.extend(generation.relationships)
        return all_relationships

    def get_person_by_id(self, person_id: str) -> Optional[Person]:
        """根据ID查找人物"""
        for generation in self.generations.values():
            for person in generation.persons:
                if person.id == person_id:
                    return person
        return None

    def get_generation_count(self) -> int:
        """获取世代总数"""
        return len(self.generations)

    def get_person_count(self) -> int:
        """获取人物总数"""
        return sum(len(gen.persons) for gen in self.generations.values())

    def _update_project_index(self):
        """更新项目索引文件"""
        index = {
            "metadata": {
                "name": self.metadata.name if self.metadata else "",
                "total_generations": self.get_generation_count(),
                "total_persons": self.get_person_count(),
            },
            "persons_index": {},
            "relationships_summary": [],
        }

        # 构建人物索引
        for person in self.get_all_persons():
            parsed_id = self.id_manager.parse_id(person.id)
            if parsed_id:
                index["persons_index"][person.id] = {
                    "generation": parsed_id["generation"],
                    "name": person.name,
                    "file": f"gen{parsed_id['generation']:02d}_{person.name}世代/persons.toml",
                }

        # 构建关系摘要
        parent_child_map = {}
        for rel in self.get_all_relationships():
            if rel.type == "parent_child" and rel.parent and rel.child:
                if rel.parent not in parent_child_map:
                    parent_child_map[rel.parent] = []
                parent_child_map[rel.parent].append(rel.child)

        index["relationships_summary"] = [
            {"parent": parent, "children": children}
            for parent, children in parent_child_map.items()
        ]

        # 写入索引文件
        index_file = self.project_path / "family-index.yaml"
        with open(index_file, "w", encoding="utf-8") as f:
            yaml.dump(index, f, default_flow_style=False, allow_unicode=True)

"""
TOML格式解析器

支持新的TOML格式族谱数据结构:
- 按世代分层存储
- 关系直接融合在Person对象中
- 支持gen01_xxx目录格式
"""

import tomllib  # Python 3.11+ 内置
import tomli_w
import re
from pathlib import Path
from typing import List, Optional, Dict, Any
from dataclasses import dataclass, field

from ..core.project import Person, Generation, Relationship, RelationshipType


@dataclass
class TomlPersonData:
    """TOML格式人物数据模型 - 纯个人信息，不包含关系"""

    id: str
    name: str
    gender: Optional[str] = None
    birth_year: Optional[int] = None
    death_year: Optional[int] = None
    story: Optional[str] = None
    photos: List[str] = field(default_factory=list)
    courtesy_name: Optional[str] = None
    birth_order: Optional[int] = None
    birth_order_text: Optional[str] = None

    def to_person(self) -> Person:
        """转换为标准Person对象"""
        return Person(
            id=self.id,
            name=self.name,
            gender=self.gender,
            birth_year=self.birth_year,
            death_year=self.death_year,
            story=self.story,
            photos=self.photos,
            courtesy_name=self.courtesy_name,
            birth_order=self.birth_order,
            birth_order_text=self.birth_order_text,
        )


@dataclass
class TomlGenerationMeta:
    """TOML世代元数据"""

    generation_name: str
    character: Optional[str] = None
    notes: Optional[str] = None


class TomlParser:
    """TOML格式解析器"""

    @staticmethod
    def parse_generation_directory(gen_dir: Path) -> Optional[Generation]:
        """
        解析TOML格式的世代目录

        Args:
            gen_dir: 世代目录路径，格式如 "gen01_始祖世代"

        Returns:
            Generation对象，解析失败返回None
        """
        persons_file = gen_dir / "persons.toml"

        if not persons_file.exists():
            return None

        try:
            # 解析世代号
            generation_num = TomlParser._extract_generation_number(gen_dir.name)
            if generation_num is None:
                return None

            # 读取TOML文件
            with open(persons_file, "rb") as f:
                toml_data = tomllib.load(f)

            # 解析元数据
            meta_data = toml_data.get("meta", {})
            generation_meta = TomlGenerationMeta(
                generation_name=meta_data.get(
                    "generation_name", f"第{generation_num}世"
                ),
                character=meta_data.get("character"),
                notes=meta_data.get("notes"),
            )

            # 解析人物数据
            persons_data = toml_data.get("persons", [])
            persons = []

            for person_data in persons_data:
                toml_person = TomlPersonData(
                    id=person_data["id"],
                    name=person_data["name"],
                    gender=person_data.get("gender"),
                    birth_year=person_data.get("birth_year"),
                    death_year=person_data.get("death_year"),
                    story=person_data.get("story"),
                    photos=person_data.get("photos", []),
                    courtesy_name=person_data.get("courtesy_name"),
                    birth_order=person_data.get("birth_order"),
                    birth_order_text=person_data.get("birth_order_text"),
                )

                # 转换为标准Person对象（不包含关系信息）
                person = toml_person.to_person()
                persons.append(person)

            # 解析关系数据
            relationships_data = toml_data.get("relationships", [])
            relationships = []

            for rel_data in relationships_data:
                try:
                    # 解析关系类型
                    rel_type_str = rel_data.get("type")
                    if not rel_type_str:
                        print(f"关系记录缺少type字段: {rel_data}")
                        continue
                    
                    rel_type = RelationshipType(rel_type_str)
                    
                    # 创建Relationship对象
                    relationship = Relationship(
                        type=rel_type,
                        person1=rel_data.get("person1"),
                        person2=rel_data.get("person2"),
                        parent=rel_data.get("parent"),
                        child=rel_data.get("child"),
                        biological_parent=rel_data.get("biological_parent"),
                        adoptive_parent=rel_data.get("adoptive_parent"),
                        adoptive_child=rel_data.get("adoptive_child"),
                        is_biological=rel_data.get("is_biological", True),
                        start_date=rel_data.get("start_date"),
                        end_date=rel_data.get("end_date"),
                        notes=rel_data.get("notes"),
                        confidence=rel_data.get("confidence", 1.0),
                    )
                    
                    relationships.append(relationship)
                    
                except ValueError as e:
                    print(f"解析关系数据失败: {rel_data}, 错误: {e}")
                    continue

            # 创建Generation对象
            generation = Generation(
                number=generation_num,
                name=generation_meta.generation_name,
                persons=persons,
                relationships=relationships,  # 包含解析出的关系数据
                character=generation_meta.character,
            )

            return generation

        except (tomllib.TOMLDecodeError, KeyError, ValueError) as e:
            print(f"解析TOML世代数据失败 {gen_dir}: {e}")
            return None

    @staticmethod
    def write_generation_toml(generation: Generation, gen_dir: Path) -> bool:
        """
        将Generation对象写入TOML格式

        Args:
            generation: Generation对象
            gen_dir: 目标世代目录

        Returns:
            写入成功返回True
        """
        try:
            gen_dir.mkdir(parents=True, exist_ok=True)
            (gen_dir / "resources").mkdir(exist_ok=True)

            # 构建TOML数据结构
            toml_data: Dict[str, Any] = {"meta": {"generation_name": generation.name}}

            if generation.character:
                toml_data["meta"]["character"] = generation.character

            # 添加人物数据（纯个人信息）
            persons_list = []
            for person in generation.persons:
                person_data: Dict[str, Any] = {"id": person.id, "name": person.name}

                # 添加可选字段
                if person.gender:
                    person_data["gender"] = person.gender
                if person.birth_year:
                    person_data["birth_year"] = person.birth_year
                if person.death_year:
                    person_data["death_year"] = person.death_year
                if person.story:
                    person_data["story"] = person.story
                if person.photos:
                    person_data["photos"] = person.photos
                if person.courtesy_name:
                    person_data["courtesy_name"] = person.courtesy_name
                if person.birth_order:
                    person_data["birth_order"] = person.birth_order
                if person.birth_order_text:
                    person_data["birth_order_text"] = person.birth_order_text

                persons_list.append(person_data)

            toml_data["persons"] = persons_list

            # 添加关系数据
            relationships_list = []
            for relationship in generation.relationships:
                rel_data: Dict[str, Any] = {"type": relationship.type.value}

                # 添加关系字段（仅非空值）
                if relationship.person1:
                    rel_data["person1"] = relationship.person1
                if relationship.person2:
                    rel_data["person2"] = relationship.person2
                if relationship.parent:
                    rel_data["parent"] = relationship.parent
                if relationship.child:
                    rel_data["child"] = relationship.child
                if relationship.biological_parent:
                    rel_data["biological_parent"] = relationship.biological_parent
                if relationship.adoptive_parent:
                    rel_data["adoptive_parent"] = relationship.adoptive_parent
                if relationship.adoptive_child:
                    rel_data["adoptive_child"] = relationship.adoptive_child
                
                # 添加可选属性
                if not relationship.is_biological:
                    rel_data["is_biological"] = relationship.is_biological
                if relationship.start_date:
                    rel_data["start_date"] = relationship.start_date
                if relationship.end_date:
                    rel_data["end_date"] = relationship.end_date
                if relationship.notes:
                    rel_data["notes"] = relationship.notes
                if relationship.confidence != 1.0:
                    rel_data["confidence"] = relationship.confidence

                relationships_list.append(rel_data)

            if relationships_list:
                toml_data["relationships"] = relationships_list

            # 写入TOML文件
            persons_file = gen_dir / "persons.toml"
            with open(persons_file, "wb") as f:
                tomli_w.dump(toml_data, f)

            return True

        except Exception as e:
            print(f"写入TOML文件失败 {gen_dir}: {e}")
            return False

    @staticmethod
    def create_template_toml(
        gen_dir: Path, generation_num: int, generation_name: str = ""
    ) -> bool:
        """
        创建带详细注释的TOML模板文件

        Args:
            gen_dir: 目标世代目录
            generation_num: 世代序号
            generation_name: 世代名称

        Returns:
            创建成功返回True
        """
        try:
            gen_dir.mkdir(parents=True, exist_ok=True)
            (gen_dir / "resources").mkdir(exist_ok=True)

            # 生成模板内容
            template_content = f'''# {gen_dir.name}/persons.toml
# ================================
# 族谱数据文件 - 第{generation_num}世代（关系独立化格式）
# 维护说明：
# - ID格式：gen{{世代}}_{{\u59d3\u540d\u62fc\u97f3}}_{{\u5e8f\u53f7}}
# - 个人信息和关系信息分离
# - 关系通过 [[relationships]] 区块独立定义
# ================================

[meta]
generation_name = "{generation_name or f"第{generation_num}世"}"
character = ""               # 字辈（可选）
notes = ""                   # 备注（可选）

# ================================
# 人物列表（纯个人信息）
# ================================

[[persons]]
id = "gen{generation_num:02d}_example_001"
name = "示例人物"
gender = "male"              # male/female
birth_year = 1900           # 公历年，可选
death_year = 1980           # 公历年，可选
story = "这里写人物故事"      # 人物故事，可选
photos = ["resources/example.jpg"]  # 照片列表
courtesy_name = "字德明"      # 字号（可选）
birth_order = 1             # 排行（可选）
birth_order_text = "长子"    # 排行文字（可选）

[[persons]]
id = "gen{generation_num:02d}_spouse_001"
name = "示例配偶"
gender = "female"
birth_year = 1905

# ================================
# 关系列表（独立定义所有关系）
# ================================

# 配偶关系
[[relationships]]
type = "spouse"
person1 = "gen{generation_num:02d}_example_001"
person2 = "gen{generation_num:02d}_spouse_001"
notes = "夫妻关系"

# 亲子关系
[[relationships]]
type = "parent_child"
parent = "gen{generation_num:02d}_example_001"
child = "gen{generation_num + 1:02d}_child_001"
notes = "父子关系"

# 出嗣关系示例（如果需要）
# [[relationships]]
# type = "adoption_out"
# biological_parent = "gen{generation_num:02d}_biological_father"
# adoptive_parent = "gen{generation_num:02d}_adoptive_father"
# adoptive_child = "gen{generation_num + 1:02d}_child_001"
# notes = "某某从生父出嗣给养父"

# 兄弟姐妹关系（如果需要）
# [[relationships]]
# type = "sibling"
# person1 = "gen{generation_num:02d}_brother1"
# person2 = "gen{generation_num:02d}_brother2"
# notes = "兄弟关系"
'''

            # 写入模板文件
            persons_file = gen_dir / "persons.toml"
            with open(persons_file, "w", encoding="utf-8") as f:
                f.write(template_content)

            return True

        except Exception as e:
            print(f"创建TOML模板失败 {gen_dir}: {e}")
            return False

    @staticmethod
    def _extract_generation_number(dir_name: str) -> Optional[int]:
        """
        从目录名提取世代序号

        支持格式:
        - gen01_始祖世代
        - gen02_文字辈

        Args:
            dir_name: 目录名

        Returns:
            世代序号，解析失败返回None
        """
        import re

        # 匹配 gen01_xxx 格式
        match = re.match(r"gen(\d+)_.*", dir_name)
        if match:
            return int(match.group(1))

        return None

    @staticmethod
    def validate_toml_structure(toml_file: Path) -> List[str]:
        """
        验证TOML文件结构

        Args:
            toml_file: TOML文件路径

        Returns:
            错误信息列表，空列表表示验证通过
        """
        errors = []

        try:
            with open(toml_file, "rb") as f:
                toml_data = tomllib.load(f)

            # 检查必需的顶级字段
            if "meta" not in toml_data:
                errors.append("缺少 [meta] 区块")

            if "persons" not in toml_data:
                errors.append("缺少 [[persons]] 区块")
                return errors

            # 检查meta区块
            meta = toml_data.get("meta", {})
            if not meta.get("generation_name"):
                errors.append("meta.generation_name 不能为空")

            # 检查persons数据
            persons = toml_data.get("persons", [])
            if not isinstance(persons, list):
                errors.append("persons 必须是数组格式")
                return errors

            for i, person in enumerate(persons):
                person_prefix = f"persons[{i}]"

                # 检查必需字段
                if not person.get("id"):
                    errors.append(f"{person_prefix}.id 不能为空")
                if not person.get("name"):
                    errors.append(f"{person_prefix}.name 不能为空")

                # 检查ID格式
                person_id = person.get("id", "")
                if person_id and not re.match(r"gen\d+_\w+_\d+", person_id):
                    errors.append(f"{person_prefix}.id 格式不正确: {person_id}")

                # 检查性别值
                gender = person.get("gender")
                if gender and gender not in ["male", "female"]:
                    errors.append(f"{person_prefix}.gender 必须是 'male' 或 'female'")

                # 检查年份逻辑
                birth_year = person.get("birth_year")
                death_year = person.get("death_year")
                if birth_year and death_year and death_year <= birth_year:
                    errors.append(
                        f"{person_prefix} 卒年({death_year})不能早于或等于生年({birth_year})"
                    )

        except tomllib.TOMLDecodeError as e:
            errors.append(f"TOML格式错误: {e}")
        except Exception as e:
            errors.append(f"文件读取错误: {e}")

        return errors

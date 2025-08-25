"""共享的测试配置和fixtures"""
import pytest
import tempfile
import shutil
from pathlib import Path
from typing import Dict, Any, List

from genealogy.core.project import Person, Relationship, RelationshipType, Generation


@pytest.fixture
def temp_dir():
    """创建临时目录"""
    temp_path = Path(tempfile.mkdtemp())
    yield temp_path
    shutil.rmtree(temp_path)


@pytest.fixture
def sample_persons() -> List[Person]:
    """示例人物数据"""
    return [
        Person(
            id="gen01_始祖_001",
            name="张始祖",
            gender="male",
            birth_year=1800,
            death_year=1880,
        ),
        Person(
            id="gen02_wensheng_001", 
            name="张文昇",
            gender="male",
            birth_year=1830,
            death_year=1910,
        ),
        Person(
            id="gen02_wenqi_001",
            name="张文起", 
            gender="male",
            birth_year=1835,
            death_year=1915,
        ),
        Person(
            id="gen03_shourong_001",
            name="张守荣",
            gender="male", 
            birth_year=1860,
            death_year=1940,
        ),
    ]


@pytest.fixture
def sample_relationships(sample_persons) -> List[Relationship]:
    """示例关系数据"""
    return [
        # 始祖 -> 文昇 (父子)
        Relationship(
            type=RelationshipType.PARENT_CHILD,
            parent="gen01_始祖_001",
            child="gen02_wensheng_001",
        ),
        # 始祖 -> 文起 (父子)
        Relationship(
            type=RelationshipType.PARENT_CHILD,
            parent="gen01_始祖_001", 
            child="gen02_wenqi_001",
        ),
        # 守荣出嗣给文起 (出嗣关系)
        Relationship(
            type=RelationshipType.ADOPTION_OUT,
            biological_parent="gen02_wensheng_001",
            adoptive_parent="gen02_wenqi_001",
            adoptive_child="gen03_shourong_001",
        ),
    ]


@pytest.fixture
def sample_generation_data(sample_persons, sample_relationships) -> Generation:
    """完整的世代数据"""
    return Generation(
        number=1,
        name="测试世代",
        persons=sample_persons,
        relationships=sample_relationships,
    )


@pytest.fixture
def complex_family_generations() -> List[Generation]:
    """复杂家族关系数据 - 多世代场景"""
    
    # 第1世代
    gen1_persons = [
        Person(id="gen01_始祖_001", name="张始祖", gender="male", birth_year=1800),
    ]
    gen1_relationships = []
    
    # 第2世代  
    gen2_persons = [
        Person(id="gen02_wensheng_001", name="张文昇", gender="male", birth_year=1830),
        Person(id="gen02_wenqi_001", name="张文起", gender="male", birth_year=1835),
        Person(id="gen02_wenfang_001", name="张文芳", gender="female", birth_year=1840),
    ]
    gen2_relationships = [
        Relationship(type=RelationshipType.PARENT_CHILD, parent="gen01_始祖_001", child="gen02_wensheng_001"),
        Relationship(type=RelationshipType.PARENT_CHILD, parent="gen01_始祖_001", child="gen02_wenqi_001"),
        Relationship(type=RelationshipType.PARENT_CHILD, parent="gen01_始祖_001", child="gen02_wenfang_001"),
    ]
    
    # 第3世代
    gen3_persons = [
        Person(id="gen03_shourong_001", name="张守荣", gender="male", birth_year=1860),
        Person(id="gen03_shoufu_001", name="张守富", gender="male", birth_year=1865),
        Person(id="gen03_shouxin_001", name="张守信", gender="male", birth_year=1870),
    ]
    gen3_relationships = [
        Relationship(type=RelationshipType.PARENT_CHILD, parent="gen02_wensheng_001", child="gen03_shourong_001"),
        Relationship(type=RelationshipType.PARENT_CHILD, parent="gen02_wensheng_001", child="gen03_shoufu_001"),
        # 守信出嗣给文起
        Relationship(
            type=RelationshipType.ADOPTION_OUT,
            biological_parent="gen02_wensheng_001",
            adoptive_parent="gen02_wenqi_001", 
            adoptive_child="gen03_shouxin_001"
        ),
    ]
    
    return [
        Generation(number=1, name="始祖世代", persons=gen1_persons, relationships=gen1_relationships),
        Generation(number=2, name="文字辈", persons=gen2_persons, relationships=gen2_relationships),
        Generation(number=3, name="守字辈", persons=gen3_persons, relationships=gen3_relationships),
    ]


@pytest.fixture
def sample_toml_content() -> str:
    """示例TOML文件内容"""
    return '''
[[persons]]
id = "gen01_始祖_001"
name = "张始祖"
gender = "male"
birth_year = 1800
death_year = 1880

[[persons]]
id = "gen02_wensheng_001"
name = "张文昇" 
gender = "male"
birth_year = 1830
death_year = 1910

[[relationships]]
type = "PARENT_CHILD"
parent = "gen01_始祖_001"
child = "gen02_wensheng_001"
'''
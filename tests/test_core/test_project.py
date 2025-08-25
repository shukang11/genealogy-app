"""测试core.project模块"""
import pytest
from pydantic import ValidationError

from genealogy.core.project import Person, Relationship, RelationshipType, GenealogyData


class TestPerson:
    """Person模型测试"""
    
    def test_person_creation_valid(self):
        """测试有效人物创建"""
        person = Person(
            id="gen01_test_001",
            name="测试人物",
            gender="男",
            generation=1,
            birth_year=1900
        )
        assert person.id == "gen01_test_001"
        assert person.name == "测试人物"
        assert person.gender == "男"
        assert person.generation == 1
        assert person.birth_year == 1900
        assert person.death_year is None
    
    def test_person_creation_invalid_gender(self):
        """测试无效性别"""
        with pytest.raises(ValidationError) as exc_info:
            Person(
                id="gen01_test_001",
                name="测试人物", 
                gender="无效性别",
                generation=1
            )
        assert "Input should be '男' or '女'" in str(exc_info.value)
    
    def test_person_creation_invalid_generation(self):
        """测试无效世代"""
        with pytest.raises(ValidationError) as exc_info:
            Person(
                id="gen01_test_001",
                name="测试人物",
                gender="男",
                generation=0  # 世代必须>=1
            )
        assert "Input should be greater than or equal to 1" in str(exc_info.value)
    
    def test_person_age_calculation(self):
        """测试年龄计算"""
        person = Person(
            id="gen01_test_001",
            name="测试人物",
            gender="男", 
            generation=1,
            birth_year=1900,
            death_year=1980
        )
        assert person.age == 80
        
        # 只有出生年份
        person_alive = Person(
            id="gen01_test_002", 
            name="活着的人",
            gender="女",
            generation=1,
            birth_year=1990
        )
        assert person_alive.age is None  # 没有死亡年份，不计算年龄
    
    def test_person_str_representation(self):
        """测试字符串表示"""
        person = Person(
            id="gen01_test_001",
            name="张三",
            gender="男",
            generation=1,
            birth_year=1900
        )
        assert str(person) == "张三 (gen01_test_001)"


class TestRelationship:
    """Relationship模型测试"""
    
    def test_relationship_creation_valid(self):
        """测试有效关系创建"""
        rel = Relationship(
            person1_id="gen01_father_001",
            person2_id="gen02_son_001", 
            relationship_type=RelationshipType.PARENT_CHILD
        )
        assert rel.person1_id == "gen01_father_001"
        assert rel.person2_id == "gen02_son_001"
        assert rel.relationship_type == RelationshipType.PARENT_CHILD
        assert rel.metadata == {}
    
    def test_relationship_with_metadata(self):
        """测试带元数据的关系"""
        rel = Relationship(
            person1_id="gen03_son_001",
            person2_id="gen02_bio_father_001",
            relationship_type=RelationshipType.ADOPTION_OUT,
            metadata={"target_parent": "gen02_adopt_father_001"}
        )
        assert rel.metadata["target_parent"] == "gen02_adopt_father_001"
    
    def test_relationship_str_representation(self):
        """测试关系字符串表示"""
        rel = Relationship(
            person1_id="person1",
            person2_id="person2",
            relationship_type=RelationshipType.SPOUSE
        )
        assert str(rel) == "person1 -> person2 (SPOUSE)"


class TestGenealogyData:
    """GenealogyData模型测试"""
    
    def test_genealogy_data_creation(self, sample_genealogy_data):
        """测试族谱数据创建"""
        assert len(sample_genealogy_data.persons) == 4
        assert len(sample_genealogy_data.relationships) == 3
    
    def test_get_person_by_id(self, sample_genealogy_data):
        """测试按ID获取人物"""
        person = sample_genealogy_data.get_person_by_id("gen01_始祖_001")
        assert person is not None
        assert person.name == "张始祖"
        
        # 不存在的ID
        assert sample_genealogy_data.get_person_by_id("不存在") is None
    
    def test_get_persons_by_generation(self, sample_genealogy_data):
        """测试按世代获取人物"""
        gen1_persons = sample_genealogy_data.get_persons_by_generation(1)
        assert len(gen1_persons) == 1
        assert gen1_persons[0].name == "张始祖"
        
        gen2_persons = sample_genealogy_data.get_persons_by_generation(2)
        assert len(gen2_persons) == 2
        
        # 不存在的世代
        gen99_persons = sample_genealogy_data.get_persons_by_generation(99)
        assert len(gen99_persons) == 0
    
    def test_get_relationships_for_person(self, sample_genealogy_data):
        """测试获取人物相关关系"""
        # 始祖的关系
        relations = sample_genealogy_data.get_relationships_for_person("gen01_始祖_001")
        assert len(relations) == 2  # 两个儿子
        
        # 守荣的关系
        relations = sample_genealogy_data.get_relationships_for_person("gen03_shourong_001")
        assert len(relations) == 1  # 出嗣关系
    
    def test_get_children(self, sample_genealogy_data):
        """测试获取子女"""
        children = sample_genealogy_data.get_children("gen01_始祖_001")
        assert len(children) == 2
        child_names = {child.name for child in children}
        assert child_names == {"张文昇", "张文起"}
    
    def test_get_parents(self, sample_genealogy_data):
        """测试获取父母"""
        parents = sample_genealogy_data.get_parents("gen02_wensheng_001")
        assert len(parents) == 1
        assert parents[0].name == "张始祖"
    
    def test_complex_relationships(self, complex_family_data):
        """测试复杂关系处理"""
        # 验证5世代数据
        assert len(complex_family_data.persons) == 13
        assert len(complex_family_data.relationships) == 12
        
        # 验证每世代人数
        assert len(complex_family_data.get_persons_by_generation(1)) == 1  # 始祖
        assert len(complex_family_data.get_persons_by_generation(2)) == 3  # 文字辈  
        assert len(complex_family_data.get_persons_by_generation(3)) == 3  # 守字辈
        assert len(complex_family_data.get_persons_by_generation(4)) == 3  # 德字辈
        assert len(complex_family_data.get_persons_by_generation(5)) == 3  # 志字辈
        
        # 验证出嗣关系
        shouxin = complex_family_data.get_person_by_id("gen03_shouxin_001")
        shouxin_relations = complex_family_data.get_relationships_for_person("gen03_shouxin_001")
        adoption_relations = [r for r in shouxin_relations if r.relationship_type == RelationshipType.ADOPTION_OUT]
        assert len(adoption_relations) == 1
        assert adoption_relations[0].metadata.get("target_parent") == "gen02_wenqi_001"
    
    def test_statistics(self, complex_family_data):
        """测试统计功能"""
        # 性别统计
        males = [p for p in complex_family_data.persons if p.gender == "男"]
        females = [p for p in complex_family_data.persons if p.gender == "女"]
        assert len(males) == 10
        assert len(females) == 3
        
        # 关系类型统计
        parent_child_relations = [r for r in complex_family_data.relationships 
                                 if r.relationship_type == RelationshipType.PARENT_CHILD]
        adoption_out_relations = [r for r in complex_family_data.relationships
                                if r.relationship_type == RelationshipType.ADOPTION_OUT]
        assert len(parent_child_relations) == 11
        assert len(adoption_out_relations) == 1
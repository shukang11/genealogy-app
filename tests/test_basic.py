"""基本功能测试"""
import pytest
from genealogy.core.project import Person, Relationship, RelationshipType


class TestBasicModels:
    """基本模型测试"""
    
    def test_person_creation_valid(self):
        """测试有效人物创建"""
        person = Person(
            id="gen01_test_001",
            name="测试人物",
            gender="male",
            birth_year=1900
        )
        assert person.id == "gen01_test_001"
        assert person.name == "测试人物"
        assert person.gender == "male"
        assert person.birth_year == 1900
        assert person.death_year is None
    
    def test_person_creation_invalid_gender(self):
        """测试无效性别"""
        with pytest.raises(ValueError) as exc_info:
            Person(
                id="gen01_test_001",
                name="测试人物", 
                gender="无效性别",
            )
        assert "性别必须是 male 或 female" in str(exc_info.value)
    
    def test_relationship_creation_parent_child(self):
        """测试父子关系创建"""
        rel = Relationship(
            type=RelationshipType.PARENT_CHILD,
            parent="gen01_father_001",
            child="gen02_son_001",
        )
        assert rel.type == RelationshipType.PARENT_CHILD
        assert rel.parent == "gen01_father_001"
        assert rel.child == "gen02_son_001"
    
    def test_relationship_creation_spouse(self):
        """测试配偶关系创建"""
        rel = Relationship(
            type=RelationshipType.SPOUSE,
            person1="gen01_husband_001",
            person2="gen01_wife_001",
        )
        assert rel.type == RelationshipType.SPOUSE
        assert rel.person1 == "gen01_husband_001"
        assert rel.person2 == "gen01_wife_001"
    
    def test_relationship_creation_adoption_out(self):
        """测试出嗣关系创建"""
        rel = Relationship(
            type=RelationshipType.ADOPTION_OUT,
            biological_parent="gen02_bio_parent_001",
            adoptive_parent="gen02_adopt_parent_001",
            adoptive_child="gen03_child_001"
        )
        assert rel.type == RelationshipType.ADOPTION_OUT
        assert rel.biological_parent == "gen02_bio_parent_001"
        assert rel.adoptive_parent == "gen02_adopt_parent_001"
        assert rel.adoptive_child == "gen03_child_001"
    
    def test_relationship_validation_parent_child_missing_fields(self):
        """测试父子关系缺少字段"""
        with pytest.raises(ValueError) as exc_info:
            Relationship(
                type=RelationshipType.PARENT_CHILD,
                parent="gen01_parent_001",
                # 缺少child字段
            )
        assert "亲子关系必须指定parent和child" in str(exc_info.value)
    
    def test_relationship_validation_spouse_same_person(self):
        """测试配偶关系同一人"""
        with pytest.raises(ValueError) as exc_info:
            Relationship(
                type=RelationshipType.SPOUSE,
                person1="gen01_person_001",
                person2="gen01_person_001",  # 同一人
            )
        assert "配偶关系的两个人物不能相同" in str(exc_info.value)
    
    def test_relationship_validation_adoption_out_missing_fields(self):
        """测试出嗣关系缺少字段"""
        with pytest.raises(ValueError) as exc_info:
            Relationship(
                type=RelationshipType.ADOPTION_OUT,
                biological_parent="gen02_bio_parent_001",
                adoptive_parent="gen02_adopt_parent_001",
                # 缺少adoptive_child字段
            )
        assert "出嗣关系必须指定biological_parent、adoptive_parent和adoptive_child" in str(exc_info.value)


class TestIDValidation:
    """ID验证测试"""
    
    def test_valid_id_formats(self):
        """测试有效ID格式"""
        valid_ids = [
            "gen01_始祖_001",
            "gen12_文昇_001",
            "gen03_守荣_123",
        ]
        
        for valid_id in valid_ids:
            person = Person(id=valid_id, name="测试")
            assert person.id == valid_id
    
    def test_invalid_id_formats(self):
        """测试无效ID格式"""
        invalid_ids = [
            ("invalid_format", "ID格式不正确"),
            ("gen_missing_number_001", "ID格式不正确"),
            ("gen01_missing_sequence", "ID格式不正确"),
            ("", "ID不能为空"),
        ]
        
        for invalid_id, expected_msg in invalid_ids:
            with pytest.raises(ValueError) as exc_info:
                Person(id=invalid_id, name="测试")
            assert expected_msg in str(exc_info.value)


class TestYearValidation:
    """年份验证测试"""
    
    def test_valid_years(self):
        """测试有效年份"""
        person = Person(
            id="gen01_test_001",
            name="测试人物",
            birth_year=1900,
            death_year=1980
        )
        assert person.birth_year == 1900
        assert person.death_year == 1980
    
    def test_invalid_death_before_birth(self):
        """测试死亡年份早于出生年份"""
        with pytest.raises(ValueError) as exc_info:
            Person(
                id="gen01_test_001",
                name="测试人物",
                birth_year=1980,
                death_year=1900  # 死亡年份早于出生年份
            )
        assert "去世年份" in str(exc_info.value) and "不能早于或等于出生年份" in str(exc_info.value)
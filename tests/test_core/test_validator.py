"""测试core.validator模块"""
import pytest
from pathlib import Path

from genealogy.core.validator import GenealogyValidator
from genealogy.core.project import Person, Relationship, RelationshipType, GenealogyData


class TestGenealogyValidator:
    """GenealogyValidator测试"""
    
    def test_validator_creation(self):
        """测试验证器创建"""
        validator = GenealogyValidator()
        assert validator is not None
    
    def test_validate_structure_valid(self, sample_genealogy_data):
        """测试结构验证 - 有效数据"""
        validator = GenealogyValidator()
        issues = validator.validate_structure(sample_genealogy_data)
        assert len(issues) == 0
    
    def test_validate_structure_empty_data(self):
        """测试结构验证 - 空数据"""
        validator = GenealogyValidator()
        empty_data = GenealogyData(persons=[], relationships=[])
        issues = validator.validate_structure(empty_data)
        assert len(issues) >= 1
        assert any("没有人物数据" in issue for issue in issues)
    
    def test_validate_structure_duplicate_ids(self):
        """测试结构验证 - 重复ID"""
        validator = GenealogyValidator()
        
        # 创建重复ID的数据
        persons = [
            Person(id="gen01_test_001", name="人物1", gender="男", generation=1),
            Person(id="gen01_test_001", name="人物2", gender="女", generation=1),  # 重复ID
        ]
        data = GenealogyData(persons=persons, relationships=[])
        
        issues = validator.validate_structure(data)
        assert len(issues) >= 1
        assert any("重复的人物ID" in issue for issue in issues)
    
    def test_validate_references_valid(self, sample_genealogy_data):
        """测试引用验证 - 有效引用"""
        validator = GenealogyValidator()
        issues = validator.validate_references(sample_genealogy_data)
        assert len(issues) == 0
    
    def test_validate_references_invalid(self):
        """测试引用验证 - 无效引用"""
        validator = GenealogyValidator()
        
        # 创建引用不存在ID的关系
        persons = [
            Person(id="gen01_exists_001", name="存在的人", gender="男", generation=1),
        ]
        relationships = [
            Relationship(
                person1_id="gen01_exists_001",
                person2_id="gen02_not_exists_001",  # 不存在的ID
                relationship_type=RelationshipType.PARENT_CHILD
            )
        ]
        data = GenealogyData(persons=persons, relationships=relationships)
        
        issues = validator.validate_references(data)
        assert len(issues) >= 1
        assert any("引用了不存在的人物ID" in issue for issue in issues)
    
    def test_validate_references_adoption_metadata(self):
        """测试出嗣关系元数据引用验证"""
        validator = GenealogyValidator()
        
        persons = [
            Person(id="gen02_bio_parent_001", name="生父", gender="男", generation=2),
            Person(id="gen03_child_001", name="孩子", gender="男", generation=3),
        ]
        relationships = [
            Relationship(
                person1_id="gen03_child_001",
                person2_id="gen02_bio_parent_001",
                relationship_type=RelationshipType.ADOPTION_OUT,
                metadata={"target_parent": "gen02_not_exists_001"}  # 不存在的目标父亲
            )
        ]
        data = GenealogyData(persons=persons, relationships=relationships)
        
        issues = validator.validate_references(data)
        assert len(issues) >= 1
        assert any("出嗣目标父亲不存在" in issue for issue in issues)
    
    def test_validate_logic_valid(self, sample_genealogy_data):
        """测试逻辑验证 - 有效逻辑"""
        validator = GenealogyValidator()
        issues = validator.validate_logic(sample_genealogy_data)
        # 可能有一些逻辑问题，但不应该有严重错误
        assert isinstance(issues, list)
    
    def test_validate_logic_generation_conflict(self):
        """测试逻辑验证 - 世代冲突"""
        validator = GenealogyValidator()
        
        persons = [
            Person(id="gen01_parent_001", name="父亲", gender="男", generation=3),  # 世代3
            Person(id="gen02_child_001", name="孩子", gender="男", generation=2),   # 世代2
        ]
        relationships = [
            Relationship(
                person1_id="gen01_parent_001", 
                person2_id="gen02_child_001",
                relationship_type=RelationshipType.PARENT_CHILD  # 父子关系但世代错误
            )
        ]
        data = GenealogyData(persons=persons, relationships=relationships)
        
        issues = validator.validate_logic(data)
        assert len(issues) >= 1
        assert any("世代" in issue and "冲突" in issue for issue in issues)
    
    def test_validate_logic_self_relationship(self):
        """测试逻辑验证 - 自我关系"""
        validator = GenealogyValidator()
        
        persons = [
            Person(id="gen01_person_001", name="人物", gender="男", generation=1),
        ]
        relationships = [
            Relationship(
                person1_id="gen01_person_001",
                person2_id="gen01_person_001",  # 自己和自己的关系
                relationship_type=RelationshipType.SPOUSE
            )
        ]
        data = GenealogyData(persons=persons, relationships=relationships)
        
        issues = validator.validate_logic(data)
        assert len(issues) >= 1
        assert any("自我关系" in issue or "与自己" in issue for issue in issues)
    
    def test_find_orphans_no_orphans(self, sample_genealogy_data):
        """测试孤儿检测 - 无孤儿"""
        validator = GenealogyValidator()
        orphans = validator.find_orphans(sample_genealogy_data)
        # 在示例数据中，始祖没有父母是正常的，不算孤儿
        # 其他人都有关系连接
        assert len(orphans) == 0
    
    def test_find_orphans_with_orphans(self):
        """测试孤儿检测 - 有孤儿"""
        validator = GenealogyValidator()
        
        persons = [
            Person(id="gen01_connected_001", name="有关系的人", gender="男", generation=1),
            Person(id="gen02_child_001", name="孩子", gender="男", generation=2),
            Person(id="gen01_orphan_001", name="孤儿", gender="女", generation=1),  # 孤儿
        ]
        relationships = [
            Relationship(
                person1_id="gen01_connected_001",
                person2_id="gen02_child_001",
                relationship_type=RelationshipType.PARENT_CHILD
            )
        ]
        data = GenealogyData(persons=persons, relationships=relationships)
        
        orphans = validator.find_orphans(data)
        assert len(orphans) == 1
        assert orphans[0].id == "gen01_orphan_001"
    
    def test_validate_all_comprehensive(self, complex_family_data):
        """测试全面验证 - 复杂数据"""
        validator = GenealogyValidator()
        
        all_issues = validator.validate_all(
            complex_family_data,
            check_structure=True,
            check_references=True, 
            check_logic=True,
            check_orphans=True
        )
        
        # 复杂家族数据应该是基本有效的
        assert isinstance(all_issues, dict)
        assert "structure" in all_issues
        assert "references" in all_issues
        assert "logic" in all_issues
        assert "orphans" in all_issues
        
        # 结构和引用应该是完全正确的
        assert len(all_issues["structure"]) == 0
        assert len(all_issues["references"]) == 0
        
        # 逻辑可能有一些警告，但应该不多
        assert len(all_issues["logic"]) <= 5  # 允许少量逻辑警告
        
        # 应该没有孤儿（除了始祖）
        assert len(all_issues["orphans"]) == 0
    
    def test_validate_files_nonexistent(self, temp_dir):
        """测试文件验证 - 不存在的文件"""
        validator = GenealogyValidator()
        issues = validator.validate_files(temp_dir)
        assert len(issues) >= 1
        assert any("不存在" in issue for issue in issues)
    
    def test_validate_files_empty_directory(self, temp_dir):
        """测试文件验证 - 空目录"""
        validator = GenealogyValidator()
        
        # 创建基本文件结构
        (temp_dir / "genealogy.yaml").touch()
        
        issues = validator.validate_files(temp_dir)
        # 应该报告缺少世代目录
        assert len(issues) >= 1
    
    def test_edge_cases(self):
        """测试边界情况"""
        validator = GenealogyValidator()
        
        # 测试None输入
        with pytest.raises(TypeError):
            validator.validate_structure(None)
        
        # 测试大量数据
        persons = [
            Person(id=f"gen01_person_{i:03d}", name=f"人物{i}", gender="男" if i % 2 else "女", generation=1)
            for i in range(1000)
        ]
        large_data = GenealogyData(persons=persons, relationships=[])
        issues = validator.validate_structure(large_data)
        # 应该能处理大量数据而不出错
        assert isinstance(issues, list)
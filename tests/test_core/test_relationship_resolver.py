"""测试core.relationship_resolver模块"""
import pytest

from genealogy.core.relationship_resolver import RelationshipResolver
from genealogy.core.project import Person, Relationship, RelationshipType, GenealogyData


class TestRelationshipResolver:
    """RelationshipResolver测试"""
    
    def test_resolver_creation(self):
        """测试关系解析器创建"""
        resolver = RelationshipResolver()
        assert resolver is not None
    
    def test_resolve_basic_relationships(self, sample_genealogy_data):
        """测试基本关系解析"""
        resolver = RelationshipResolver()
        
        # 解析关系
        resolved_data = resolver.resolve_relationships(sample_genealogy_data)
        
        # 应该包含原始关系加上推导出的关系
        assert len(resolved_data.relationships) >= len(sample_genealogy_data.relationships)
        
        # 验证原始关系仍然存在
        original_relation_types = {r.relationship_type for r in sample_genealogy_data.relationships}
        resolved_relation_types = {r.relationship_type for r in resolved_data.relationships}
        assert original_relation_types.issubset(resolved_relation_types)
    
    def test_infer_sibling_relationships(self):
        """测试推导兄弟姐妹关系"""
        resolver = RelationshipResolver()
        
        # 创建有共同父亲的兄弟
        persons = [
            Person(id="gen01_father_001", name="父亲", gender="男", generation=1),
            Person(id="gen02_brother1_001", name="兄弟1", gender="男", generation=2),
            Person(id="gen02_brother2_001", name="兄弟2", gender="男", generation=2),
            Person(id="gen02_sister1_001", name="姐妹1", gender="女", generation=2),
        ]
        
        relationships = [
            Relationship(
                person1_id="gen01_father_001",
                person2_id="gen02_brother1_001", 
                relationship_type=RelationshipType.PARENT_CHILD
            ),
            Relationship(
                person1_id="gen01_father_001",
                person2_id="gen02_brother2_001",
                relationship_type=RelationshipType.PARENT_CHILD
            ),
            Relationship(
                person1_id="gen01_father_001",
                person2_id="gen02_sister1_001",
                relationship_type=RelationshipType.PARENT_CHILD
            ),
        ]
        
        data = GenealogyData(persons=persons, relationships=relationships)
        resolved_data = resolver.resolve_relationships(data)
        
        # 检查是否推导出了兄弟姐妹关系
        sibling_relations = [
            r for r in resolved_data.relationships 
            if r.relationship_type == RelationshipType.SIBLING
        ]
        
        # 应该有3个兄弟姐妹关系对 (1-2, 1-3, 2-3)
        assert len(sibling_relations) == 3
        
        # 验证关系方向性（应该是双向的或者有特定顺序）
        sibling_pairs = {(r.person1_id, r.person2_id) for r in sibling_relations}
        expected_pairs = {
            ("gen02_brother1_001", "gen02_brother2_001"),
            ("gen02_brother1_001", "gen02_sister1_001"), 
            ("gen02_brother2_001", "gen02_sister1_001"),
        }
        
        # 检查是否包含预期的关系对（可能顺序不同）
        for expected_pair in expected_pairs:
            assert expected_pair in sibling_pairs or (expected_pair[1], expected_pair[0]) in sibling_pairs
    
    def test_resolve_adoption_relationships(self, sample_genealogy_data):
        """测试解析出嗣关系"""
        resolver = RelationshipResolver()
        
        resolved_data = resolver.resolve_relationships(sample_genealogy_data)
        
        # 查找出嗣关系
        adoption_relations = [
            r for r in resolved_data.relationships
            if r.relationship_type == RelationshipType.ADOPTION_OUT
        ]
        
        assert len(adoption_relations) >= 1
        
        # 验证出嗣关系的元数据
        adoption_rel = adoption_relations[0]
        assert "target_parent" in adoption_rel.metadata
        assert adoption_rel.metadata["target_parent"] == "gen02_wenqi_001"
    
    def test_handle_complex_adoption_scenario(self):
        """测试复杂出嗣场景"""
        resolver = RelationshipResolver()
        
        # 创建复杂出嗣场景：A有两个儿子B、C，B的儿子D出嗣给C
        persons = [
            Person(id="gen01_A_001", name="A", gender="男", generation=1),
            Person(id="gen02_B_001", name="B", gender="男", generation=2),
            Person(id="gen02_C_001", name="C", gender="男", generation=2),
            Person(id="gen03_D_001", name="D", gender="男", generation=3),
        ]
        
        relationships = [
            # A -> B, C (父子)
            Relationship(person1_id="gen01_A_001", person2_id="gen02_B_001", relationship_type=RelationshipType.PARENT_CHILD),
            Relationship(person1_id="gen01_A_001", person2_id="gen02_C_001", relationship_type=RelationshipType.PARENT_CHILD),
            
            # B -> D (生父)，但D出嗣给C
            Relationship(person1_id="gen02_B_001", person2_id="gen03_D_001", relationship_type=RelationshipType.PARENT_CHILD),
            Relationship(
                person1_id="gen03_D_001", 
                person2_id="gen02_B_001", 
                relationship_type=RelationshipType.ADOPTION_OUT,
                metadata={"target_parent": "gen02_C_001"}
            ),
        ]
        
        data = GenealogyData(persons=persons, relationships=relationships)
        resolved_data = resolver.resolve_relationships(data)
        
        # 验证解析结果
        # 1. 应该推导出B、C是兄弟
        sibling_relations = [r for r in resolved_data.relationships if r.relationship_type == RelationshipType.SIBLING]
        assert len(sibling_relations) >= 1
        
        # 2. 应该正确处理出嗣关系
        adoption_relations = [r for r in resolved_data.relationships if r.relationship_type == RelationshipType.ADOPTION_OUT]
        assert len(adoption_relations) >= 1
    
    def test_detect_relationship_conflicts(self):
        """测试检测关系冲突"""
        resolver = RelationshipResolver()
        
        # 创建冲突关系：同一个人既是父亲又是儿子
        persons = [
            Person(id="gen01_person1_001", name="人物1", gender="男", generation=1),
            Person(id="gen02_person2_001", name="人物2", gender="男", generation=2),
        ]
        
        relationships = [
            # 人物1是人物2的父亲
            Relationship(person1_id="gen01_person1_001", person2_id="gen02_person2_001", relationship_type=RelationshipType.PARENT_CHILD),
            # 人物2也是人物1的父亲（冲突）
            Relationship(person1_id="gen02_person2_001", person2_id="gen01_person1_001", relationship_type=RelationshipType.PARENT_CHILD),
        ]
        
        data = GenealogyData(persons=persons, relationships=relationships)
        
        # 解析时应该检测到冲突
        conflicts = resolver.detect_conflicts(data)
        assert len(conflicts) >= 1
        assert any("冲突" in conflict or "循环" in conflict for conflict in conflicts)
    
    def test_get_inferred_relationships(self, complex_family_data):
        """测试获取推导的关系"""
        resolver = RelationshipResolver()
        
        # 获取推导的关系
        inferred = resolver.get_inferred_relationships(complex_family_data)
        
        # 应该推导出一些兄弟姐妹关系
        assert len(inferred) > 0
        
        # 所有推导的关系应该是SIBLING类型（在这个简单实现中）
        sibling_inferred = [r for r in inferred if r.relationship_type == RelationshipType.SIBLING]
        assert len(sibling_inferred) > 0
    
    def test_relationship_path_finding(self):
        """测试关系路径查找"""
        resolver = RelationshipResolver()
        
        # 创建多世代家族
        persons = [
            Person(id="gen01_grandpa_001", name="爷爷", gender="男", generation=1),
            Person(id="gen02_father_001", name="父亲", gender="男", generation=2),
            Person(id="gen02_uncle_001", name="叔叔", gender="男", generation=2),
            Person(id="gen03_son_001", name="儿子", gender="男", generation=3),
            Person(id="gen03_cousin_001", name="堂兄", gender="男", generation=3),
        ]
        
        relationships = [
            Relationship(person1_id="gen01_grandpa_001", person2_id="gen02_father_001", relationship_type=RelationshipType.PARENT_CHILD),
            Relationship(person1_id="gen01_grandpa_001", person2_id="gen02_uncle_001", relationship_type=RelationshipType.PARENT_CHILD),
            Relationship(person1_id="gen02_father_001", person2_id="gen03_son_001", relationship_type=RelationshipType.PARENT_CHILD),
            Relationship(person1_id="gen02_uncle_001", person2_id="gen03_cousin_001", relationship_type=RelationshipType.PARENT_CHILD),
        ]
        
        data = GenealogyData(persons=persons, relationships=relationships)
        resolved_data = resolver.resolve_relationships(data)
        
        # 查找儿子和堂兄的关系路径
        path = resolver.find_relationship_path(resolved_data, "gen03_son_001", "gen03_cousin_001")
        
        # 应该能找到关系路径
        assert path is not None
        assert len(path) > 0
    
    def test_relationship_strength_calculation(self, complex_family_data):
        """测试关系强度计算"""
        resolver = RelationshipResolver()
        
        # 计算不同关系的强度
        # 父子关系应该是最强的
        parent_child_strength = resolver.calculate_relationship_strength("gen01_始祖_001", "gen02_wensheng_001", complex_family_data)
        
        # 兄弟关系应该较强
        sibling_strength = resolver.calculate_relationship_strength("gen02_wensheng_001", "gen02_wenqi_001", complex_family_data)
        
        # 隔代关系应该较弱
        grandparent_grandchild_strength = resolver.calculate_relationship_strength("gen01_始祖_001", "gen03_shourong_001", complex_family_data)
        
        # 验证强度关系
        assert parent_child_strength > sibling_strength
        assert sibling_strength > grandparent_grandchild_strength
        assert grandparent_grandchild_strength > 0  # 仍然有关系
    
    def test_edge_cases(self):
        """测试边界情况"""
        resolver = RelationshipResolver()
        
        # 空数据
        empty_data = GenealogyData(persons=[], relationships=[])
        resolved = resolver.resolve_relationships(empty_data)
        assert len(resolved.persons) == 0
        assert len(resolved.relationships) == 0
        
        # 只有人物，没有关系
        persons_only = GenealogyData(
            persons=[Person(id="gen01_alone_001", name="孤独的人", gender="男", generation=1)],
            relationships=[]
        )
        resolved = resolver.resolve_relationships(persons_only)
        assert len(resolved.relationships) == 0
        
        # 大量数据测试
        large_persons = [
            Person(id=f"gen{(i//100)+1:02d}_person_{i:03d}", name=f"人物{i}", gender="男" if i%2 else "女", generation=(i//100)+1)
            for i in range(1000)
        ]
        large_data = GenealogyData(persons=large_persons, relationships=[])
        
        # 应该能处理大量数据而不出错
        resolved = resolver.resolve_relationships(large_data)
        assert len(resolved.persons) == 1000
    
    def test_circular_relationship_detection(self):
        """测试循环关系检测"""
        resolver = RelationshipResolver()
        
        # 创建循环关系：A是B的父亲，B是C的父亲，C是A的父亲
        persons = [
            Person(id="gen01_A_001", name="A", gender="男", generation=1),
            Person(id="gen01_B_001", name="B", gender="男", generation=1),  # 故意相同世代
            Person(id="gen01_C_001", name="C", gender="男", generation=1),  # 故意相同世代
        ]
        
        relationships = [
            Relationship(person1_id="gen01_A_001", person2_id="gen01_B_001", relationship_type=RelationshipType.PARENT_CHILD),
            Relationship(person1_id="gen01_B_001", person2_id="gen01_C_001", relationship_type=RelationshipType.PARENT_CHILD),
            Relationship(person1_id="gen01_C_001", person2_id="gen01_A_001", relationship_type=RelationshipType.PARENT_CHILD),
        ]
        
        data = GenealogyData(persons=persons, relationships=relationships)
        
        # 检测循环关系
        has_cycles = resolver.has_circular_relationships(data)
        assert has_cycles is True
        
        # 获取循环详情
        cycles = resolver.find_circular_relationships(data)
        assert len(cycles) > 0
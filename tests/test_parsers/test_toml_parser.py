"""测试parsers.toml_parser模块"""
import pytest
import tempfile
from pathlib import Path

from genealogy.parsers.toml_parser import TOMLParser
from genealogy.core.project import Person, Relationship, RelationshipType, GenealogyData


class TestTOMLParser:
    """TOMLParser测试"""
    
    def test_parser_creation(self):
        """测试解析器创建"""
        parser = TOMLParser()
        assert parser is not None
    
    def test_parse_basic_toml(self, temp_dir, sample_toml_content):
        """测试基本TOML解析"""
        parser = TOMLParser()
        
        # 创建TOML文件
        toml_file = temp_dir / "test.toml"
        toml_file.write_text(sample_toml_content, encoding='utf-8')
        
        # 解析文件
        data = parser.parse_file(toml_file)
        
        assert data is not None
        assert len(data.persons) == 2
        assert len(data.relationships) == 1
        
        # 验证人物数据
        person1 = data.get_person_by_id("gen01_始祖_001")
        assert person1 is not None
        assert person1.name == "张始祖"
        assert person1.gender == "男"
        assert person1.birth_year == 1800
        assert person1.death_year == 1880
        assert person1.generation == 1
        
        person2 = data.get_person_by_id("gen02_wensheng_001") 
        assert person2 is not None
        assert person2.name == "张文昇"
        
        # 验证关系数据
        assert data.relationships[0].person1_id == "gen01_始祖_001"
        assert data.relationships[0].person2_id == "gen02_wensheng_001"
        assert data.relationships[0].relationship_type == RelationshipType.PARENT_CHILD
    
    def test_parse_complex_toml(self, temp_dir):
        """测试复杂TOML解析"""
        parser = TOMLParser()
        
        complex_toml = '''
# 复杂族谱数据测试
[[persons]]
id = "gen01_ancestor_001"
name = "张始祖"
gender = "男"
birth_year = 1800
death_year = 1880
generation = 1
birth_place = "山东济南"
occupation = "农民"
story = "勤劳一生，养育五子"

[[persons]]
id = "gen02_son1_001"
name = "张文昇"
gender = "男"
birth_year = 1830
death_year = 1910
generation = 2
rank = 1
courtesy_name = "德明"

[[persons]]
id = "gen02_son2_001"
name = "张文起"
gender = "男"
birth_year = 1835
death_year = 1915
generation = 2
rank = 2

[[persons]]
id = "gen03_grandson_001"
name = "张守荣"
gender = "男"
birth_year = 1860
death_year = 1940
generation = 3

[[relationships]]
person1_id = "gen01_ancestor_001"
person2_id = "gen02_son1_001"
relationship_type = "PARENT_CHILD"

[[relationships]]
person1_id = "gen01_ancestor_001"
person2_id = "gen02_son2_001" 
relationship_type = "PARENT_CHILD"

[[relationships]]
person1_id = "gen03_grandson_001"
person2_id = "gen02_son1_001"
relationship_type = "ADOPTION_OUT"

[relationships.metadata]
target_parent = "gen02_son2_001"
adoption_year = 1865
reason = "承继香火"
'''
        
        toml_file = temp_dir / "complex.toml"
        toml_file.write_text(complex_toml, encoding='utf-8')
        
        data = parser.parse_file(toml_file)
        
        assert len(data.persons) == 4
        assert len(data.relationships) == 3
        
        # 验证复杂字段
        ancestor = data.get_person_by_id("gen01_ancestor_001")
        assert ancestor.birth_place == "山东济南"
        assert ancestor.occupation == "农民"
        assert ancestor.story == "勤劳一生，养育五子"
        
        son1 = data.get_person_by_id("gen02_son1_001")
        assert son1.rank == 1
        assert son1.courtesy_name == "德明"
        
        # 验证出嗣关系元数据
        adoption_rel = None
        for rel in data.relationships:
            if rel.relationship_type == RelationshipType.ADOPTION_OUT:
                adoption_rel = rel
                break
        
        assert adoption_rel is not None
        assert adoption_rel.metadata.get("target_parent") == "gen02_son2_001"
        assert adoption_rel.metadata.get("adoption_year") == 1865
        assert adoption_rel.metadata.get("reason") == "承继香火"
    
    def test_parse_invalid_toml(self, temp_dir):
        """测试无效TOML解析"""
        parser = TOMLParser()
        
        # 语法错误的TOML
        invalid_toml = '''
[[persons]
id = "missing_bracket"
name = "语法错误"
'''
        
        toml_file = temp_dir / "invalid.toml"
        toml_file.write_text(invalid_toml, encoding='utf-8')
        
        with pytest.raises(Exception):
            parser.parse_file(toml_file)
    
    def test_parse_missing_required_fields(self, temp_dir):
        """测试缺少必需字段"""
        parser = TOMLParser()
        
        # 缺少必需字段的TOML
        incomplete_toml = '''
[[persons]]
# 缺少id字段
name = "张三"
gender = "男"
generation = 1

[[persons]]
id = "gen01_test_002"
# 缺少name字段
gender = "女"
generation = 1
'''
        
        toml_file = temp_dir / "incomplete.toml"
        toml_file.write_text(incomplete_toml, encoding='utf-8')
        
        with pytest.raises(Exception):
            parser.parse_file(toml_file)
    
    def test_write_toml_basic(self, temp_dir, sample_genealogy_data):
        """测试基本TOML写入"""
        parser = TOMLParser()
        
        output_file = temp_dir / "output.toml"
        parser.write_file(sample_genealogy_data, output_file)
        
        # 验证文件存在
        assert output_file.exists()
        
        # 读取并验证内容
        parsed_data = parser.parse_file(output_file)
        
        assert len(parsed_data.persons) == len(sample_genealogy_data.persons)
        assert len(parsed_data.relationships) == len(sample_genealogy_data.relationships)
        
        # 验证数据一致性
        for original_person in sample_genealogy_data.persons:
            parsed_person = parsed_data.get_person_by_id(original_person.id)
            assert parsed_person is not None
            assert parsed_person.name == original_person.name
            assert parsed_person.gender == original_person.gender
            assert parsed_person.generation == original_person.generation
    
    def test_write_toml_complex(self, temp_dir, complex_family_data):
        """测试复杂TOML写入"""
        parser = TOMLParser()
        
        output_file = temp_dir / "complex_output.toml"
        parser.write_file(complex_family_data, output_file)
        
        # 读取并验证
        parsed_data = parser.parse_file(output_file)
        
        assert len(parsed_data.persons) == len(complex_family_data.persons)
        assert len(parsed_data.relationships) == len(complex_family_data.relationships)
        
        # 验证出嗣关系元数据保持
        original_adoptions = [r for r in complex_family_data.relationships if r.relationship_type == RelationshipType.ADOPTION_OUT]
        parsed_adoptions = [r for r in parsed_data.relationships if r.relationship_type == RelationshipType.ADOPTION_OUT]
        
        assert len(original_adoptions) == len(parsed_adoptions)
        
        if original_adoptions:
            orig_adoption = original_adoptions[0]
            parsed_adoption = parsed_adoptions[0]
            assert orig_adoption.metadata.get("target_parent") == parsed_adoption.metadata.get("target_parent")
    
    def test_roundtrip_consistency(self, temp_dir, complex_family_data):
        """测试读写一致性"""
        parser = TOMLParser()
        
        # 写入 -> 读取 -> 再写入 -> 再读取
        file1 = temp_dir / "roundtrip1.toml"
        file2 = temp_dir / "roundtrip2.toml"
        
        parser.write_file(complex_family_data, file1)
        data1 = parser.parse_file(file1)
        parser.write_file(data1, file2)
        data2 = parser.parse_file(file2)
        
        # 验证数据一致性
        assert len(data2.persons) == len(complex_family_data.persons)
        assert len(data2.relationships) == len(complex_family_data.relationships)
        
        # 验证每个人物
        for original_person in complex_family_data.persons:
            final_person = data2.get_person_by_id(original_person.id)
            assert final_person is not None
            assert final_person.name == original_person.name
            assert final_person.gender == original_person.gender
            assert final_person.generation == original_person.generation
    
    def test_parse_nonexistent_file(self, temp_dir):
        """测试解析不存在的文件"""
        parser = TOMLParser()
        
        nonexistent_file = temp_dir / "does_not_exist.toml"
        
        with pytest.raises(FileNotFoundError):
            parser.parse_file(nonexistent_file)
    
    def test_write_to_readonly_location(self, temp_dir):
        """测试写入只读位置"""
        parser = TOMLParser()
        
        # 创建只读目录（在某些系统上可能不工作）
        readonly_dir = temp_dir / "readonly"
        readonly_dir.mkdir()
        
        try:
            readonly_dir.chmod(0o444)  # 只读权限
            readonly_file = readonly_dir / "readonly.toml"
            
            empty_data = GenealogyData(persons=[], relationships=[])
            
            # 应该抛出权限错误
            with pytest.raises(PermissionError):
                parser.write_file(empty_data, readonly_file)
        finally:
            # 恢复权限以便清理
            readonly_dir.chmod(0o755)
    
    def test_parse_empty_file(self, temp_dir):
        """测试解析空文件"""
        parser = TOMLParser()
        
        empty_file = temp_dir / "empty.toml"
        empty_file.write_text("", encoding='utf-8')
        
        data = parser.parse_file(empty_file)
        assert len(data.persons) == 0
        assert len(data.relationships) == 0
    
    def test_parse_comments_and_formatting(self, temp_dir):
        """测试解析带注释和格式的TOML"""
        parser = TOMLParser()
        
        formatted_toml = '''
# 这是族谱文件注释
# 作者：族谱维护者
# 创建时间：2024年

## 第一世代 - 始祖
[[persons]]
id = "gen01_始祖_001"
name = "张始祖"           # 始祖姓名
gender = "男"             # 性别
birth_year = 1800         # 出生年份
death_year = 1880         # 去世年份  
generation = 1            # 世代

## 第二世代 - 文字辈
[[persons]]
id = "gen02_wensheng_001"
name = "张文昇"
gender = "男"
birth_year = 1830
generation = 2

## 关系定义
[[relationships]]
person1_id = "gen01_始祖_001"    # 父亲
person2_id = "gen02_wensheng_001"  # 儿子
relationship_type = "PARENT_CHILD"  # 父子关系
'''
        
        toml_file = temp_dir / "formatted.toml"
        toml_file.write_text(formatted_toml, encoding='utf-8')
        
        data = parser.parse_file(toml_file)
        
        assert len(data.persons) == 2
        assert len(data.relationships) == 1
        
        # 验证数据正确性不受注释影响
        person1 = data.get_person_by_id("gen01_始祖_001")
        assert person1.name == "张始祖"
        assert person1.birth_year == 1800
    
    def test_parse_different_encodings(self, temp_dir):
        """测试不同编码的TOML文件"""
        parser = TOMLParser()
        
        toml_content = '''
[[persons]]
id = "gen01_测试_001"
name = "张三丰"
gender = "男" 
generation = 1
story = "武当派创始人，太极拳祖师"
'''
        
        # 测试UTF-8编码
        utf8_file = temp_dir / "utf8.toml"
        utf8_file.write_text(toml_content, encoding='utf-8')
        
        data = parser.parse_file(utf8_file)
        person = data.get_person_by_id("gen01_测试_001")
        assert person.name == "张三丰"
        assert person.story == "武当派创始人，太极拳祖师"
    
    def test_validate_relationship_types(self, temp_dir):
        """测试关系类型验证"""
        parser = TOMLParser()
        
        # 无效关系类型
        invalid_relation_toml = '''
[[persons]]
id = "gen01_person1_001"
name = "人物1"
gender = "男"
generation = 1

[[persons]]
id = "gen02_person2_001"
name = "人物2"
gender = "女"
generation = 2

[[relationships]]
person1_id = "gen01_person1_001"
person2_id = "gen02_person2_001"
relationship_type = "INVALID_RELATIONSHIP_TYPE"
'''
        
        toml_file = temp_dir / "invalid_relation.toml"
        toml_file.write_text(invalid_relation_toml, encoding='utf-8')
        
        with pytest.raises(Exception):
            parser.parse_file(toml_file)
    
    def test_large_file_handling(self, temp_dir):
        """测试大文件处理"""
        parser = TOMLParser()
        
        # 生成大量数据
        large_persons = []
        large_relationships = []
        
        for i in range(100):
            large_persons.append(Person(
                id=f"gen{(i//10)+1:02d}_person_{i:03d}",
                name=f"人物{i}",
                gender="男" if i % 2 else "女",
                generation=(i//10)+1,
                birth_year=1800 + i
            ))
            
            if i > 0:
                # 添加一些关系
                large_relationships.append(Relationship(
                    person1_id=f"gen{((i-1)//10)+1:02d}_person_{i-1:03d}",
                    person2_id=f"gen{(i//10)+1:02d}_person_{i:03d}",
                    relationship_type=RelationshipType.PARENT_CHILD
                ))
        
        large_data = GenealogyData(persons=large_persons, relationships=large_relationships)
        
        # 写入大文件
        large_file = temp_dir / "large.toml"
        parser.write_file(large_data, large_file)
        
        # 读取大文件
        parsed_data = parser.parse_file(large_file)
        
        assert len(parsed_data.persons) == 100
        assert len(parsed_data.relationships) == 99
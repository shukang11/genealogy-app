"""测试core.id_manager模块"""
import pytest

from genealogy.core.id_manager import IDManager, IDComponents


class TestIDComponents:
    """IDComponents测试"""
    
    def test_id_components_creation(self):
        """测试ID组件创建"""
        components = IDComponents(
            generation=1,
            name_part="张三",
            sequence="001"
        )
        assert components.generation == 1
        assert components.name_part == "张三"
        assert components.sequence == "001"
    
    def test_id_components_to_string(self):
        """测试ID组件转换为字符串"""
        components = IDComponents(
            generation=2,
            name_part="文昇", 
            sequence="001"
        )
        result = components.to_string()
        assert result == "gen02_文昇_001"
    
    def test_id_components_edge_cases(self):
        """测试边界情况"""
        # 长名字
        components = IDComponents(
            generation=10,
            name_part="非常长的名字测试",
            sequence="999"
        )
        assert components.to_string() == "gen10_非常长的名字测试_999"
        
        # 单字名
        components = IDComponents(
            generation=1,
            name_part="张",
            sequence="001"
        )
        assert components.to_string() == "gen01_张_001"


class TestIDManager:
    """IDManager测试"""
    
    def test_id_manager_creation(self):
        """测试ID管理器创建"""
        manager = IDManager()
        assert manager is not None
    
    def test_parse_id_valid_formats(self):
        """测试解析有效ID格式"""
        manager = IDManager()
        
        # 标准格式
        components = manager.parse_id("gen01_始祖_001")
        assert components.generation == 1
        assert components.name_part == "始祖"
        assert components.sequence == "001"
        
        # 多位世代
        components = manager.parse_id("gen12_文昇_001")
        assert components.generation == 12
        assert components.name_part == "文昇"
        assert components.sequence == "001"
        
        # 多位序号
        components = manager.parse_id("gen01_守荣_123")
        assert components.generation == 1
        assert components.name_part == "守荣"
        assert components.sequence == "123"
        
        # 复杂名字
        components = manager.parse_id("gen03_德华明_001")
        assert components.generation == 3
        assert components.name_part == "德华明"
        assert components.sequence == "001"
    
    def test_parse_id_invalid_formats(self):
        """测试解析无效ID格式"""
        manager = IDManager()
        
        # 格式错误的ID
        invalid_ids = [
            "invalid_format",
            "gen_missing_number_001",
            "gen01_missing_sequence",
            "gen01__empty_name_001",
            "",
            "gen00_negative_generation_001",
            "gen01_name_abc",  # 非数字序号
        ]
        
        for invalid_id in invalid_ids:
            with pytest.raises(ValueError) as exc_info:
                manager.parse_id(invalid_id)
            assert "无效的ID格式" in str(exc_info.value)
    
    def test_create_id_basic(self):
        """测试基本ID创建"""
        manager = IDManager()
        
        id_str = manager.create_id(generation=1, name="张三")
        assert id_str == "gen01_张三_001"
        
        id_str = manager.create_id(generation=10, name="李四")
        assert id_str == "gen10_李四_001"
    
    def test_create_id_with_sequence(self):
        """测试指定序号的ID创建"""
        manager = IDManager()
        
        id_str = manager.create_id(generation=2, name="王五", sequence=5)
        assert id_str == "gen02_王五_005"
        
        id_str = manager.create_id(generation=3, name="赵六", sequence=99)
        assert id_str == "gen03_赵六_099"
    
    def test_create_id_with_existing_ids(self):
        """测试在已有ID列表中创建新ID"""
        manager = IDManager()
        
        existing_ids = [
            "gen01_张三_001",
            "gen01_张三_002", 
            "gen02_李四_001",
        ]
        
        # 为张三创建新ID，应该是003
        new_id = manager.create_id(generation=1, name="张三", existing_ids=existing_ids)
        assert new_id == "gen01_张三_003"
        
        # 为王五创建ID，应该是001
        new_id = manager.create_id(generation=1, name="王五", existing_ids=existing_ids)
        assert new_id == "gen01_王五_001"
        
        # 为李四创建新ID，应该是002
        new_id = manager.create_id(generation=2, name="李四", existing_ids=existing_ids)
        assert new_id == "gen02_李四_002"
    
    def test_create_id_invalid_parameters(self):
        """测试无效参数的ID创建"""
        manager = IDManager()
        
        # 无效世代
        with pytest.raises(ValueError):
            manager.create_id(generation=0, name="张三")
        
        with pytest.raises(ValueError):
            manager.create_id(generation=-1, name="张三")
        
        # 空名字
        with pytest.raises(ValueError):
            manager.create_id(generation=1, name="")
        
        with pytest.raises(ValueError):
            manager.create_id(generation=1, name="   ")
        
        # 无效序号
        with pytest.raises(ValueError):
            manager.create_id(generation=1, name="张三", sequence=0)
        
        with pytest.raises(ValueError):
            manager.create_id(generation=1, name="张三", sequence=-1)
    
    def test_validate_id_format_valid(self):
        """测试有效ID格式验证"""
        manager = IDManager()
        
        valid_ids = [
            "gen01_始祖_001",
            "gen12_文昇_001", 
            "gen03_守荣_123",
            "gen99_很长的名字测试_999",
        ]
        
        for valid_id in valid_ids:
            assert manager.validate_id_format(valid_id) is True
    
    def test_validate_id_format_invalid(self):
        """测试无效ID格式验证"""
        manager = IDManager()
        
        invalid_ids = [
            "invalid_format",
            "gen_missing_number_001",
            "gen01_missing_sequence", 
            "gen01__empty_name_001",
            "",
            "gen00_negative_generation_001",
            "gen01_name_abc",
            "GEN01_uppercase_001",
            "gen01-wrong-separator-001",
        ]
        
        for invalid_id in invalid_ids:
            assert manager.validate_id_format(invalid_id) is False
    
    def test_normalize_name(self):
        """测试名字标准化"""
        manager = IDManager()
        
        # 基本标准化
        assert manager.normalize_name("张三") == "zhangsan"
        assert manager.normalize_name("李四") == "lisi"
        
        # 处理空格
        assert manager.normalize_name(" 王五 ") == "wangwu"
        assert manager.normalize_name("赵 六") == "zhaoliu"
        
        # 处理特殊字符
        assert manager.normalize_name("钱七@#") == "qianqi"
        assert manager.normalize_name("孙八（测试）") == "sunba"
        
        # 空字符串
        with pytest.raises(ValueError):
            manager.normalize_name("")
            
        with pytest.raises(ValueError):
            manager.normalize_name("   ")
    
    def test_extract_generation_from_id(self):
        """测试从ID提取世代"""
        manager = IDManager()
        
        assert manager.extract_generation_from_id("gen01_始祖_001") == 1
        assert manager.extract_generation_from_id("gen12_文昇_001") == 12
        assert manager.extract_generation_from_id("gen99_测试_999") == 99
        
        # 无效ID
        with pytest.raises(ValueError):
            manager.extract_generation_from_id("invalid_id")
    
    def test_extract_name_from_id(self):
        """测试从ID提取名字"""
        manager = IDManager()
        
        assert manager.extract_name_from_id("gen01_始祖_001") == "始祖"
        assert manager.extract_name_from_id("gen02_文昇_001") == "文昇"
        assert manager.extract_name_from_id("gen03_很长的名字_001") == "很长的名字"
        
        # 无效ID
        with pytest.raises(ValueError):
            manager.extract_name_from_id("invalid_id")
    
    def test_extract_sequence_from_id(self):
        """测试从ID提取序号"""
        manager = IDManager()
        
        assert manager.extract_sequence_from_id("gen01_始祖_001") == "001"
        assert manager.extract_sequence_from_id("gen02_文昇_123") == "123"
        assert manager.extract_sequence_from_id("gen03_测试_999") == "999"
        
        # 无效ID
        with pytest.raises(ValueError):
            manager.extract_sequence_from_id("invalid_id")
    
    def test_batch_operations(self):
        """测试批量操作"""
        manager = IDManager()
        
        # 批量验证
        ids = ["gen01_始祖_001", "gen02_文昇_001", "invalid_id", "gen03_守荣_001"]
        valid_ids = [id for id in ids if manager.validate_id_format(id)]
        assert len(valid_ids) == 3
        
        # 批量解析
        valid_components = []
        for id in valid_ids:
            try:
                components = manager.parse_id(id)
                valid_components.append(components)
            except ValueError:
                pass
        
        assert len(valid_components) == 3
        assert valid_components[0].generation == 1
        assert valid_components[1].generation == 2
        assert valid_components[2].generation == 3
    
    def test_edge_cases_and_stress(self):
        """测试边界情况和压力测试"""
        manager = IDManager()
        
        # 极大世代数
        id_str = manager.create_id(generation=9999, name="测试")
        assert id_str.startswith("gen9999_")
        
        # 极长名字
        long_name = "非常非常非常长的名字测试" * 5
        id_str = manager.create_id(generation=1, name=long_name)
        components = manager.parse_id(id_str)
        assert components.name_part == long_name
        
        # 大量现有ID
        existing_ids = [f"gen01_测试_{i:03d}" for i in range(1, 1000)]
        new_id = manager.create_id(generation=1, name="测试", existing_ids=existing_ids)
        assert new_id == "gen01_测试_1000"
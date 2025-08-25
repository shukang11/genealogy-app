"""测试core.id_manager模块 - 简化版本"""
import pytest
from pathlib import Path

from genealogy.core.id_manager import IDManager


class TestIDManager:
    """IDManager测试"""
    
    def test_id_manager_creation(self, temp_dir):
        """测试ID管理器创建"""
        manager = IDManager(temp_dir)
        assert manager is not None
        assert manager.project_path == temp_dir
    
    def test_generate_id_old_format(self):
        """测试生成旧格式ID"""
        id_str = IDManager.generate_id(generation=1, name="张三", suffix="main", format_type="old")
        assert id_str == "geneal_01_张三_main"
        
        id_str = IDManager.generate_id(generation=12, name="李四", suffix="second", format_type="old")
        assert id_str == "geneal_12_李四_second"
    
    def test_generate_id_new_format(self):
        """测试生成新格式ID"""
        id_str = IDManager.generate_id(generation=1, name="张三", suffix="1", format_type="new")
        assert id_str == "gen01_张三_001"
        
        id_str = IDManager.generate_id(generation=10, name="李四", suffix="123", format_type="new")
        assert id_str == "gen10_李四_123"
    
    def test_parse_id_new_format(self):
        """测试解析新格式ID"""
        result = IDManager.parse_id("gen01_张三_001")
        assert result is not None
        assert result["generation"] == 1
        assert result["name"] == "张三"
        assert result["suffix"] == "001"
        assert result["format"] == "new"
        
        result = IDManager.parse_id("gen12_文昇_123")
        assert result is not None
        assert result["generation"] == 12
        assert result["name"] == "文昇"
        assert result["suffix"] == "123"
    
    def test_parse_id_old_format(self):
        """测试解析旧格式ID"""
        result = IDManager.parse_id("geneal_01_张三_main")
        assert result is not None
        assert result["generation"] == 1
        assert result["name"] == "张三"
        assert result["suffix"] == "main"
        assert result["format"] == "old"
    
    def test_parse_id_invalid_formats(self):
        """测试解析无效ID格式"""
        invalid_ids = [
            "invalid_format",
            "gen_missing_number_001",
            "gen01_missing_sequence",
            "",
            "gen01__empty_name_001",
        ]
        
        for invalid_id in invalid_ids:
            result = IDManager.parse_id(invalid_id)
            assert result is None
    
    def test_is_valid_id(self, temp_dir):
        """测试ID格式验证"""
        manager = IDManager(temp_dir)
        
        # 有效的ID
        assert manager.is_valid_id("gen01_张三_001") is True
        assert manager.is_valid_id("geneal_01_张三_main") is True
        assert manager.is_valid_id("gen12_文昇_123") is True
        
        # 无效的ID
        assert manager.is_valid_id("invalid_id") is False
        assert manager.is_valid_id("") is False
        assert manager.is_valid_id("gen01_missing_seq") is False
    
    def test_register_id(self, temp_dir):
        """测试ID注册"""
        manager = IDManager(temp_dir)
        
        # 注册新ID
        result = manager.register_id("gen01_张三_001", 1, str(temp_dir / "test.toml"))
        assert result is True
        assert manager.check_id_exists("gen01_张三_001") is True
        
        # 重复注册
        result = manager.register_id("gen01_张三_001", 1, str(temp_dir / "test2.toml"))
        assert result is False
    
    def test_check_id_exists(self, temp_dir):
        """测试检查ID存在性"""
        manager = IDManager(temp_dir)
        
        # 不存在的ID
        assert manager.check_id_exists("gen01_不存在_001") is False
        
        # 注册ID后检查
        manager.register_id("gen01_张三_001", 1, str(temp_dir / "test.toml"))
        assert manager.check_id_exists("gen01_张三_001") is True
    
    def test_get_id_info(self, temp_dir):
        """测试获取ID信息"""
        manager = IDManager(temp_dir)
        
        # 不存在的ID
        info = manager.get_id_info("gen01_不存在_001")
        assert info is None
        
        # 注册ID后获取信息
        test_file = str(temp_dir / "test.toml")
        manager.register_id("gen01_张三_001", 1, test_file)
        info = manager.get_id_info("gen01_张三_001")
        
        assert info is not None
        assert info["generation"] == 1
        assert info["file_path"] == test_file
        assert info["parsed"]["name"] == "张三"
    
    def test_find_ids_by_generation(self, temp_dir):
        """测试按世代查找ID"""
        manager = IDManager(temp_dir)
        
        # 注册多个ID
        manager.register_id("gen01_张一_001", 1, str(temp_dir / "gen1.toml"))
        manager.register_id("gen01_张二_001", 1, str(temp_dir / "gen1.toml"))
        manager.register_id("gen02_张三_001", 2, str(temp_dir / "gen2.toml"))
        
        # 查找世代1的ID
        gen1_ids = manager.find_ids_by_generation(1)
        assert len(gen1_ids) == 2
        assert "gen01_张一_001" in gen1_ids
        assert "gen01_张二_001" in gen1_ids
        
        # 查找世代2的ID
        gen2_ids = manager.find_ids_by_generation(2)
        assert len(gen2_ids) == 1
        assert "gen02_张三_001" in gen2_ids
        
        # 查找不存在的世代
        gen99_ids = manager.find_ids_by_generation(99)
        assert len(gen99_ids) == 0
    
    def test_find_ids_by_name(self, temp_dir):
        """测试按姓名查找ID"""
        manager = IDManager(temp_dir)
        
        # 注册相同姓名的ID
        manager.register_id("gen01_张三_001", 1, str(temp_dir / "gen1.toml"))
        manager.register_id("gen02_张三_001", 2, str(temp_dir / "gen2.toml"))
        manager.register_id("gen01_李四_001", 1, str(temp_dir / "gen1.toml"))
        
        # 查找姓名为"张三"的ID
        zhangsan_ids = manager.find_ids_by_name("张三")
        assert len(zhangsan_ids) == 2
        assert "gen01_张三_001" in zhangsan_ids
        assert "gen02_张三_001" in zhangsan_ids
        
        # 查找姓名为"李四"的ID
        lisi_ids = manager.find_ids_by_name("李四")
        assert len(lisi_ids) == 1
        assert "gen01_李四_001" in lisi_ids
        
        # 查找不存在的姓名
        nonexistent_ids = manager.find_ids_by_name("不存在")
        assert len(nonexistent_ids) == 0
    
    def test_suggest_unique_id(self, temp_dir):
        """测试建议唯一ID"""
        manager = IDManager(temp_dir)
        
        # 第一次建议，应该返回基础ID
        suggested = manager.suggest_unique_id(1, "张三", "main")
        assert suggested == "geneal_01_张三_main"
        
        # 注册这个ID
        manager.register_id(suggested, 1, str(temp_dir / "test.toml"))
        
        # 再次建议，应该返回带数字后缀的ID
        suggested2 = manager.suggest_unique_id(1, "张三", "main")
        assert suggested2 == "geneal_01_张三_main1"
        
        # 注册第二个ID
        manager.register_id(suggested2, 1, str(temp_dir / "test.toml"))
        
        # 第三次建议
        suggested3 = manager.suggest_unique_id(1, "张三", "main")
        assert suggested3 == "geneal_01_张三_main2"
    
    def test_validate_cross_references(self, temp_dir):
        """测试跨引用验证"""
        manager = IDManager(temp_dir)
        
        # 注册一些ID
        manager.register_id("gen01_父亲_001", 1, str(temp_dir / "gen1.toml"))
        manager.register_id("gen02_儿子_001", 2, str(temp_dir / "gen2.toml"))
        
        # 有效的关系
        valid_relationships = [
            {"parent": "gen01_父亲_001", "child": "gen02_儿子_001"},
            {"person1": "gen01_父亲_001", "person2": "gen02_儿子_001"},
        ]
        
        errors = manager.validate_cross_references(valid_relationships)
        assert len(errors) == 0
        
        # 无效的关系（引用不存在的ID）
        invalid_relationships = [
            {"parent": "gen01_不存在_001", "child": "gen02_儿子_001"},
            {"parent": "gen01_父亲_001", "child": "gen02_不存在_001"},
            {"person1": "gen01_不存在1_001", "person2": "gen01_不存在2_001"},
        ]
        
        errors = manager.validate_cross_references(invalid_relationships)
        assert len(errors) == 4  # 应该有4个错误
        assert any("引用的父亲ID不存在" in error for error in errors)
        assert any("引用的子女ID不存在" in error for error in errors)
        assert any("引用的人物ID不存在" in error for error in errors)
    
    def test_export_registry(self, temp_dir):
        """测试导出注册表"""
        manager = IDManager(temp_dir)
        
        # 注册一些ID
        manager.register_id("gen01_张一_001", 1, str(temp_dir / "gen1.toml"))
        manager.register_id("gen01_张二_001", 1, str(temp_dir / "gen1.toml"))
        manager.register_id("gen02_张三_001", 2, str(temp_dir / "gen2.toml"))
        
        registry = manager.export_registry()
        
        assert registry["total_ids"] == 3
        assert "1" in registry["by_generation"]
        assert "2" in registry["by_generation"]
        assert len(registry["by_generation"]["1"]) == 2
        assert len(registry["by_generation"]["2"]) == 1
        
        assert "registry" in registry
        assert "gen01_张一_001" in registry["registry"]
    
    def test_edge_cases(self, temp_dir):
        """测试边界情况"""
        manager = IDManager(temp_dir)
        
        # 测试特殊字符清理
        id_with_special = IDManager.generate_id(1, "张@三#", "main", "old")
        assert id_with_special == "geneal_01_张三_main"
        
        # 测试极大世代数
        large_gen_id = IDManager.generate_id(99, "测试", "main", "old")
        assert large_gen_id.startswith("geneal_99_")
        
        # 测试空注册表操作
        assert len(manager.find_ids_by_generation(1)) == 0
        assert len(manager.find_ids_by_name("任何人")) == 0
        assert manager.get_id_info("任何ID") is None
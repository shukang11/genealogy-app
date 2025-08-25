"""
ID管理和生成系统
"""

import re
from typing import Dict, List, Optional, Tuple
from pathlib import Path


class IDManager:
    """ID管理器，负责生成和验证唯一标识符"""

    # 支持两种ID格式：旧格式(geneal_)和新TOML格式(gen)
    OLD_ID_PATTERN = re.compile(r"^geneal_(\d{2})_([^_]+)_([^_]+)$")
    NEW_ID_PATTERN = re.compile(r"^gen(\d{2})_([^_]+)_(\d{3})$")

    def __init__(self, project_path: Path):
        self.project_path = Path(project_path)
        self._id_registry: Dict[str, Dict] = {}
        self._load_id_registry()

    @staticmethod
    def generate_id(
        generation: int, name: str, suffix: str = "main", format_type: str = "old"
    ) -> str:
        """
        生成标准格式的ID

        Args:
            generation: 世代序号
            name: 人物姓名
            suffix: 后缀标识
            format_type: ID格式类型 ("old" for geneal_ format, "new" for gen format)

        Returns:
            格式化的ID字符串
        """
        # 清理名称中的特殊字符
        clean_name = re.sub(r"[^\u4e00-\u9fff\w]", "", name)

        if format_type == "new":
            # 新TOML格式：gen01_zhang_san_001
            # suffix应该是数字序号
            try:
                sequence = int(suffix) if suffix.isdigit() else 1
            except (ValueError, AttributeError):
                sequence = 1
            return f"gen{generation:02d}_{clean_name}_{sequence:03d}"
        else:
            # 旧格式：geneal_01_张三_main
            clean_suffix = re.sub(r"[^\w]", "", suffix)
            return f"geneal_{generation:02d}_{clean_name}_{clean_suffix}"

    @staticmethod
    def parse_id(person_id: str) -> Optional[Dict[str, any]]:
        """
        解析ID格式，支持新旧两种格式

        Args:
            person_id: 人物ID

        Returns:
            包含generation, name, suffix的字典，解析失败返回None
        """
        # 尝试新格式 gen01_zhang_san_001
        new_match = IDManager.NEW_ID_PATTERN.match(person_id)
        if new_match:
            return {
                "generation": int(new_match.group(1)),
                "name": new_match.group(2),
                "suffix": new_match.group(3),
                "format": "new",
            }

        # 尝试旧格式 geneal_01_张三_main
        old_match = IDManager.OLD_ID_PATTERN.match(person_id)
        if old_match:
            return {
                "generation": int(old_match.group(1)),
                "name": old_match.group(2),
                "suffix": old_match.group(3),
                "format": "old",
            }

        return None

    def register_id(self, person_id: str, generation: int, file_path: str) -> bool:
        """
        注册ID到注册表

        Args:
            person_id: 人物ID
            generation: 世代序号
            file_path: 文件路径

        Returns:
            注册成功返回True，ID冲突返回False
        """
        if person_id in self._id_registry:
            return False

        self._id_registry[person_id] = {
            "generation": generation,
            "file_path": file_path,
            "parsed": self.parse_id(person_id),
        }
        return True

    def is_valid_id(self, person_id: str) -> bool:
        """验证ID格式是否正确"""
        return bool(self.parse_id(person_id))

    def check_id_exists(self, person_id: str) -> bool:
        """检查ID是否已存在"""
        return person_id in self._id_registry

    def get_id_info(self, person_id: str) -> Optional[Dict]:
        """获取ID详细信息"""
        return self._id_registry.get(person_id)

    def find_ids_by_generation(self, generation: int) -> List[str]:
        """查找指定世代的所有ID"""
        return [
            pid
            for pid, info in self._id_registry.items()
            if info["generation"] == generation
        ]

    def find_ids_by_name(self, name: str) -> List[str]:
        """查找指定姓名的所有ID"""
        return [
            pid
            for pid, info in self._id_registry.items()
            if info["parsed"] and info["parsed"]["name"] == name
        ]

    def suggest_unique_id(
        self, generation: int, name: str, preferred_suffix: str = "main"
    ) -> str:
        """
        建议唯一ID，如果冲突则自动调整后缀

        Args:
            generation: 世代序号
            name: 人物姓名
            preferred_suffix: 首选后缀

        Returns:
            唯一的ID字符串
        """
        base_id = self.generate_id(generation, name, preferred_suffix)

        if not self.check_id_exists(base_id):
            return base_id

        # 如果冲突，尝试添加数字后缀
        counter = 1
        while True:
            suggested_id = self.generate_id(
                generation, name, f"{preferred_suffix}{counter}"
            )
            if not self.check_id_exists(suggested_id):
                return suggested_id
            counter += 1

    def validate_cross_references(self, all_relationships: List[Dict]) -> List[str]:
        """
        验证跨世代引用的完整性

        Args:
            all_relationships: 所有关系列表

        Returns:
            错误信息列表
        """
        errors = []

        for rel in all_relationships:
            # 检查父子关系中的引用
            if "parent" in rel and not self.check_id_exists(rel["parent"]):
                errors.append(f"引用的父亲ID不存在: {rel['parent']}")

            if "child" in rel and not self.check_id_exists(rel["child"]):
                errors.append(f"引用的子女ID不存在: {rel['child']}")

            # 检查配偶关系中的引用
            if "person1" in rel and not self.check_id_exists(rel["person1"]):
                errors.append(f"引用的人物ID不存在: {rel['person1']}")

            if "person2" in rel and not self.check_id_exists(rel["person2"]):
                errors.append(f"引用的人物ID不存在: {rel['person2']}")

        return errors

    def _load_id_registry(self):
        """初始化ID注册表"""
        self._id_registry.clear()
        # 实际的ID注册由Project类通过register_id方法完成

    def export_registry(self) -> Dict:
        """导出ID注册表用于调试"""
        return {
            "total_ids": len(self._id_registry),
            "by_generation": {
                str(gen): [pid for pid in self.find_ids_by_generation(gen)]
                for gen in range(1, 20)
                if self.find_ids_by_generation(gen)
            },
            "registry": self._id_registry,
        }

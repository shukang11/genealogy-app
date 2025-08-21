"""
数据验证器
"""

from typing import List, Dict, Set, Optional
from pathlib import Path

from .project import Project, Person, Relationship


class Validator:
    """项目数据验证器"""
    
    def __init__(self, project: Project):
        self.project = project
    
    def validate_project(self) -> List[str]:
        """
        验证整个项目的数据完整性
        
        Returns:
            错误信息列表
        """
        errors = []
        
        # 验证基础结构
        errors.extend(self._validate_basic_structure())
        
        # 验证世代数据
        errors.extend(self._validate_generations())
        
        # 验证人物数据
        errors.extend(self._validate_persons())
        
        # 验证关系数据
        errors.extend(self._validate_relationships())
        
        return errors
    
    def validate_cross_references(self) -> List[str]:
        """
        验证跨世代引用完整性
        
        Returns:
            引用错误列表
        """
        all_relationships = self.project.get_all_relationships()
        return self.project.id_manager.validate_cross_references([
            rel.__dict__ for rel in all_relationships
        ])
    
    def check_orphaned_records(self) -> List[str]:
        """
        检查孤儿记录（没有任何关系连接的人物）
        
        Returns:
            孤儿记录列表
        """
        errors = []
        all_persons = self.project.get_all_persons()
        all_relationships = self.project.get_all_relationships()
        
        # 收集所有在关系中出现的人物ID
        connected_ids = set()
        
        for rel in all_relationships:
            if rel.person1:
                connected_ids.add(rel.person1)
            if rel.person2:
                connected_ids.add(rel.person2)
            if rel.parent:
                connected_ids.add(rel.parent)
            if rel.child:
                connected_ids.add(rel.child)
        
        # 检查没有关系连接的人物
        for person in all_persons:
            if person.id not in connected_ids:
                # 第一世的人物可以没有父母关系，这不是错误
                parsed_id = self.project.id_manager.parse_id(person.id)
                if parsed_id and parsed_id['generation'] == 1:
                    continue
                
                errors.append(f"孤儿记录: {person.name} ({person.id}) 没有任何关系连接")
        
        return errors
    
    def _validate_basic_structure(self) -> List[str]:
        """验证基础项目结构"""
        errors = []
        
        # 检查必需文件
        required_files = ['genealogy.yaml', 'family-index.yaml']
        for filename in required_files:
            filepath = self.project.project_path / filename
            if not filepath.exists():
                errors.append(f"缺少必需文件: {filename}")
        
        # 检查输出目录
        output_dir = self.project.project_path / "output"
        if not output_dir.exists():
            errors.append("缺少输出目录: output/")
        
        return errors
    
    def _validate_generations(self) -> List[str]:
        """验证世代数据结构"""
        errors = []
        
        if not self.project.generations:
            errors.append("项目中没有找到任何世代数据")
            return errors
        
        # 检查世代编号连续性
        gen_numbers = sorted(self.project.generations.keys())
        expected = 1
        
        for gen_num in gen_numbers:
            if gen_num != expected:
                errors.append(f"世代编号不连续: 缺少世代{expected}")
            expected = gen_num + 1
        
        # 验证世代目录结构
        for gen_num, generation in self.project.generations.items():
            gen_dir = self.project.project_path / f"世代{gen_num}"
            
            # 检查必需文件
            required_files = ['persons.json', 'relationships.json']
            for filename in required_files:
                filepath = gen_dir / filename
                if not filepath.exists():
                    errors.append(f"世代{gen_num}缺少文件: {filename}")
            
            # 检查资源目录
            resources_dir = gen_dir / "resources"
            if not resources_dir.exists():
                errors.append(f"世代{gen_num}缺少资源目录: resources/")
        
        return errors
    
    def _validate_persons(self) -> List[str]:
        """验证人物数据"""
        errors = []
        
        all_persons = self.project.get_all_persons()
        seen_ids = set()
        
        for person in all_persons:
            # 检查ID格式
            if not self.project.id_manager.is_valid_id(person.id):
                errors.append(f"人物ID格式无效: {person.id}")
            
            # 检查ID唯一性
            if person.id in seen_ids:
                errors.append(f"人物ID重复: {person.id}")
            seen_ids.add(person.id)
            
            # 检查必需字段
            if not person.name or not person.name.strip():
                errors.append(f"人物姓名为空: {person.id}")
            
            # 检查年份合理性
            if person.birth_year and (person.birth_year < 1000 or person.birth_year > 2100):
                errors.append(f"出生年份不合理: {person.name} ({person.birth_year})")
            
            if person.death_year and (person.death_year < 1000 or person.death_year > 2100):
                errors.append(f"死亡年份不合理: {person.name} ({person.death_year})")
            
            if (person.birth_year and person.death_year and 
                person.death_year <= person.birth_year):
                errors.append(f"死亡年份早于或等于出生年份: {person.name}")
            
            # 检查照片文件存在性
            self._validate_person_resources(person, errors)
        
        return errors
    
    def _validate_person_resources(self, person: Person, errors: List[str]):
        """验证人物资源文件"""
        parsed_id = self.project.id_manager.parse_id(person.id)
        if not parsed_id:
            return
        
        gen_dir = self.project.project_path / f"世代{parsed_id['generation']}"
        resources_dir = gen_dir / "resources"
        
        for photo_path in person.photos:
            # 支持相对路径和绝对路径
            if not photo_path.startswith('/'):
                # 相对路径，相对于世代的resources目录
                full_path = resources_dir / photo_path
            else:
                # 绝对路径
                full_path = Path(photo_path)
            
            if not full_path.exists():
                errors.append(f"照片文件不存在: {person.name} -> {photo_path}")
    
    def _validate_relationships(self) -> List[str]:
        """验证关系数据"""
        errors = []
        
        all_relationships = self.project.get_all_relationships()
        all_person_ids = {person.id for person in self.project.get_all_persons()}
        
        for i, rel in enumerate(all_relationships):
            # 检查关系类型
            valid_types = ['spouse', 'parent_child', 'sibling']
            if rel.type not in valid_types:
                errors.append(f"关系类型无效: {rel.type} (关系{i+1})")
            
            # 根据关系类型验证字段
            if rel.type == 'spouse':
                if not rel.person1 or not rel.person2:
                    errors.append(f"配偶关系缺少person1或person2字段 (关系{i+1})")
                else:
                    if rel.person1 not in all_person_ids:
                        errors.append(f"配偶关系引用的人物不存在: {rel.person1}")
                    if rel.person2 not in all_person_ids:
                        errors.append(f"配偶关系引用的人物不存在: {rel.person2}")
            
            elif rel.type == 'parent_child':
                if not rel.parent or not rel.child:
                    errors.append(f"父子关系缺少parent或child字段 (关系{i+1})")
                else:
                    if rel.parent not in all_person_ids:
                        errors.append(f"父子关系引用的父母不存在: {rel.parent}")
                    if rel.child not in all_person_ids:
                        errors.append(f"父子关系引用的子女不存在: {rel.child}")
            
            elif rel.type == 'sibling':
                if not rel.person1 or not rel.person2:
                    errors.append(f"兄弟关系缺少person1或person2字段 (关系{i+1})")
                else:
                    if rel.person1 not in all_person_ids:
                        errors.append(f"兄弟关系引用的人物不存在: {rel.person1}")
                    if rel.person2 not in all_person_ids:
                        errors.append(f"兄弟关系引用的人物不存在: {rel.person2}")
        
        # 检查关系逻辑一致性
        errors.extend(self._validate_relationship_logic())
        
        return errors
    
    def _validate_relationship_logic(self) -> List[str]:
        """验证关系逻辑一致性"""
        errors = []
        
        # 构建关系图
        parent_child_map = {}  # parent_id -> [child_ids]
        child_parent_map = {}  # child_id -> [parent_ids]
        spouse_map = {}        # person_id -> [spouse_ids]
        
        for rel in self.project.get_all_relationships():
            if rel.type == 'parent_child' and rel.parent and rel.child:
                if rel.parent not in parent_child_map:
                    parent_child_map[rel.parent] = []
                parent_child_map[rel.parent].append(rel.child)
                
                if rel.child not in child_parent_map:
                    child_parent_map[rel.child] = []
                child_parent_map[rel.child].append(rel.parent)
            
            elif rel.type == 'spouse' and rel.person1 and rel.person2:
                if rel.person1 not in spouse_map:
                    spouse_map[rel.person1] = []
                spouse_map[rel.person1].append(rel.person2)
                
                if rel.person2 not in spouse_map:
                    spouse_map[rel.person2] = []
                spouse_map[rel.person2].append(rel.person1)
        
        # 检查是否有人既是某人的父母又是子女（不可能）
        for person_id in parent_child_map:
            if person_id in child_parent_map:
                children = set(parent_child_map[person_id])
                parents = set(child_parent_map[person_id])
                
                # 检查是否存在循环关系
                if children & parents:  # 交集不为空
                    conflicts = children & parents
                    for conflict_id in conflicts:
                        person_name = self._get_person_name(person_id)
                        conflict_name = self._get_person_name(conflict_id)
                        errors.append(f"关系循环: {person_name} 与 {conflict_name} 既是父子又是子父关系")
        
        return errors
    
    def _get_person_name(self, person_id: str) -> str:
        """根据ID获取人物姓名"""
        person = self.project.get_person_by_id(person_id)
        return person.name if person else f"未知({person_id})"
"""
数据验证器
"""

from typing import List, Dict, Set, Optional
from pathlib import Path

from .project import Project, RelationshipType, Person, Relationship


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
        
        # 验证TOML文件格式
        errors.extend(self._validate_toml_files())
        
        # 验证世代数据
        errors.extend(self._validate_generations())
        
        # 验证人物数据
        errors.extend(self._validate_persons())
        
        # 验证关系数据
        errors.extend(self._validate_relationships())
        
        # 验证TOML关系一致性
        errors.extend(self._validate_toml_relationships())
        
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
            # 检查TOML格式的世代目录
            toml_gen_dirs = list(self.project.project_path.glob(f"gen{gen_num:02d}_*"))
            
            if toml_gen_dirs:
                # TOML格式验证
                for toml_gen_dir in toml_gen_dirs:
                    persons_toml = toml_gen_dir / "persons.toml"
                    if not persons_toml.exists():
                        errors.append(f"{toml_gen_dir.name}缺少文件: persons.toml")
                    
                    # 检查资源目录
                    resources_dir = toml_gen_dir / "resources"
                    if not resources_dir.exists():
                        errors.append(f"{toml_gen_dir.name}缺少资源目录: resources/")
            else:
                errors.append(f"世代{gen_num}目录不存在")
        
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
        
        # 确定资源目录位置
        generation = parsed_id['generation']
        
        # 查找TOML格式目录
        toml_gen_dirs = list(self.project.project_path.glob(f"gen{generation:02d}_*"))
        
        resources_dir = None
        if toml_gen_dirs:
            resources_dir = toml_gen_dirs[0] / "resources"
        
        if not resources_dir:
            return
        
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
            # 根据关系类型验证字段
            if rel.type == RelationshipType.SPOUSE:
                if not rel.person1 or not rel.person2:
                    errors.append(f"配偶关系缺少person1或person2字段 (关系{i+1})")
                else:
                    if rel.person1 not in all_person_ids:
                        errors.append(f"配偶关系引用的人物不存在: {rel.person1}")
                    if rel.person2 not in all_person_ids:
                        errors.append(f"配偶关系引用的人物不存在: {rel.person2}")
            
            elif rel.type == RelationshipType.PARENT_CHILD:
                if not rel.parent or not rel.child:
                    errors.append(f"父子关系缺少parent或child字段 (关系{i+1})")
                else:
                    if rel.parent not in all_person_ids:
                        errors.append(f"父子关系引用的父母不存在: {rel.parent}")
                    if rel.child not in all_person_ids:
                        errors.append(f"父子关系引用的子女不存在: {rel.child}")
            
            elif rel.type == RelationshipType.ADOPTION_OUT:
                if not rel.biological_parent or not rel.adoptive_parent or not rel.adoptive_child:
                    errors.append(f"出嗣关系缺少必需字段 (关系{i+1})")
                else:
                    if rel.biological_parent not in all_person_ids:
                        errors.append(f"出嗣关系引用的生父不存在: {rel.biological_parent}")
                    if rel.adoptive_parent not in all_person_ids:
                        errors.append(f"出嗣关系引用的养父不存在: {rel.adoptive_parent}")
                    if rel.adoptive_child not in all_person_ids:
                        errors.append(f"出嗣关系引用的子女不存在: {rel.adoptive_child}")
            
            elif rel.type == RelationshipType.ADOPTION:
                if not rel.adoptive_parent or not rel.adoptive_child:
                    errors.append(f"过继关系缺少adoptive_parent或adoptive_child字段 (关系{i+1})")
                else:
                    if rel.adoptive_parent not in all_person_ids:
                        errors.append(f"过继关系引用的养父不存在: {rel.adoptive_parent}")
                    if rel.adoptive_child not in all_person_ids:
                        errors.append(f"过继关系引用的子女不存在: {rel.adoptive_child}")
            
            elif rel.type == RelationshipType.SIBLING:
                if not rel.person1 or not rel.person2:
                    errors.append(f"兄弟姐妹关系缺少person1或person2字段 (关系{i+1})")
                else:
                    if rel.person1 not in all_person_ids:
                        errors.append(f"兄弟姐妹关系引用的人物不存在: {rel.person1}")
                    if rel.person2 not in all_person_ids:
                        errors.append(f"兄弟姐妹关系引用的人物不存在: {rel.person2}")
        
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
    
    def _validate_toml_files(self) -> List[str]:
        """验证TOML文件格式"""
        errors = []
        
        # 检查所有gen*_*目录中的persons.toml文件
        for gen_dir in self.project.project_path.glob("gen*_*"):
            if not gen_dir.is_dir():
                continue
            
            persons_toml = gen_dir / "persons.toml"
            if persons_toml.exists():
                from ..parsers.toml_parser import TomlParser
                toml_errors = TomlParser.validate_toml_structure(persons_toml)
                for error in toml_errors:
                    errors.append(f"{gen_dir.name}: {error}")
        
        return errors
    
    def _validate_toml_relationships(self) -> List[str]:
        """验证TOML格式中的关系一致性"""
        errors = []
        
        all_persons = self.project.get_all_persons()
        all_person_ids = {person.id for person in all_persons}
        
        # 检查关系引用的有效性
        for person in all_persons:
            if hasattr(person, 'spouses'):
                for spouse_id in person.spouses:
                    if spouse_id not in all_person_ids:
                        errors.append(f"配偶关系引用无效: {person.name} -> {spouse_id}")
            
            if hasattr(person, 'children'):
                for child_id in person.children:
                    if child_id not in all_person_ids:
                        errors.append(f"子女关系引用无效: {person.name} -> {child_id}")
        
        # 检查配偶关系双向一致性
        errors.extend(self._validate_spouse_bidirectional())
        
        # 检查父子关系一致性
        errors.extend(self._validate_parent_child_consistency())
        
        return errors
    
    def _validate_spouse_bidirectional(self) -> List[str]:
        """验证配偶关系双向一致性"""
        errors = []
        
        all_persons = self.project.get_all_persons()
        person_map = {p.id: p for p in all_persons}
        
        for person in all_persons:
            if hasattr(person, 'spouses'):
                for spouse_id in person.spouses:
                    spouse = person_map.get(spouse_id)
                    if spouse and hasattr(spouse, 'spouses'):
                        if person.id not in spouse.spouses:
                            errors.append(f"配偶关系不对称: {person.name} 指向 {spouse.name}，但反向关系不存在")
        
        return errors
    
    def _validate_parent_child_consistency(self) -> List[str]:
        """验证父子关系一致性"""
        errors = []
        
        all_persons = self.project.get_all_persons()
        person_map = {p.id: p for p in all_persons}
        
        # 从children字段推导parents，验证一致性
        for person in all_persons:
            if hasattr(person, 'children'):
                for child_id in person.children:
                    child = person_map.get(child_id)
                    if child and hasattr(child, 'parents'):
                        if person.id not in child.parents:
                            # 这是警告，因为parents是推导字段
                            errors.append(f"父子关系不一致: {person.name} 有子女 {child.name}，但 {child.name} 的父母列表中没有 {person.name}")
        
        return errors
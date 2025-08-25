"""
关系推导引擎
自动从parents的children字段推导子女的parents关系
"""

from typing import Dict, List, Set
from .project import Project, Person, Relationship, RelationshipType


class RelationshipResolver:
    """关系推导和解析器"""
    
    def __init__(self, project: Project):
        self.project = project
    
    def resolve_all_relationships(self) -> None:
        """
        解析和推导所有关系
        基于独立的Relationship对象进行关系处理：
        1. 验证关系的一致性和完整性
        2. 处理出嗣关系的特殊逻辑
        3. 推导隐含的兄弟姐妹关系
        """
        self._validate_relationships()
        self._process_adoption_out_relationships()
        self._infer_sibling_relationships()
    
    def _validate_relationships(self) -> None:
        """验证关系的一致性和完整性"""
        all_relationships = self.project.get_all_relationships()
        all_persons = self.project.get_all_persons()
        person_ids = {p.id for p in all_persons}
        
        for relationship in all_relationships:
            # 验证关系中涉及的人物ID是否存在
            involved_ids = []
            
            if relationship.person1:
                involved_ids.append(relationship.person1)
            if relationship.person2:
                involved_ids.append(relationship.person2)
            if relationship.parent:
                involved_ids.append(relationship.parent)
            if relationship.child:
                involved_ids.append(relationship.child)
            if relationship.biological_parent:
                involved_ids.append(relationship.biological_parent)
            if relationship.adoptive_parent:
                involved_ids.append(relationship.adoptive_parent)
            if relationship.adoptive_child:
                involved_ids.append(relationship.adoptive_child)
            
            for person_id in involved_ids:
                if person_id not in person_ids:
                    print(f"警告：关系中引用的人物ID不存在: {person_id} in {relationship}")
    
    def _process_adoption_out_relationships(self) -> None:
        """处理出嗣关系的特殊逻辑"""
        all_relationships = self.project.get_all_relationships()
        
        for relationship in all_relationships:
            if relationship.type == RelationshipType.ADOPTION_OUT:
                # 出嗣关系的处理逻辑
                print(f"处理出嗣关系: {relationship.adoptive_child} 从 {relationship.biological_parent} 出嗣给 {relationship.adoptive_parent}")
                
                # 这里可以添加特殊的出嗣处理逻辑
                # 例如：标记法定父母关系，保留生物学父母记录等
    
    def _infer_sibling_relationships(self) -> None:
        """基于父子关系推导兄弟姐妹关系"""
        # 找到所有父子关系
        parent_children_map = {}
        all_relationships = self.project.get_all_relationships()
        
        for relationship in all_relationships:
            if relationship.type == RelationshipType.PARENT_CHILD:
                parent_id = relationship.parent
                child_id = relationship.child
                
                if parent_id not in parent_children_map:
                    parent_children_map[parent_id] = []
                parent_children_map[parent_id].append(child_id)
        
        # 为每个父母的多个子女创建兄弟姐妹关系
        existing_siblings = set()
        for parent_id, children in parent_children_map.items():
            if len(children) > 1:
                for i in range(len(children)):
                    for j in range(i + 1, len(children)):
                        child1, child2 = children[i], children[j]
                        # 避免重复创建
                        sibling_key = tuple(sorted([child1, child2]))
                        if sibling_key not in existing_siblings:
                            existing_siblings.add(sibling_key)
                            print(f"推导兄弟姐妹关系: {child1} <-> {child2} (共同父母: {parent_id})")
    
    def get_children_of(self, person_id: str) -> List[Person]:
        """获取某人的所有子女（基于关系数据）"""
        children = []
        all_relationships = self.project.get_all_relationships()
        
        for relationship in all_relationships:
            if (relationship.type == RelationshipType.PARENT_CHILD and 
                relationship.parent == person_id):
                child = self.project.get_person_by_id(relationship.child)
                if child:
                    children.append(child)
        
        return children
    
    def get_parents_of(self, person_id: str) -> List[Person]:
        """获取某人的所有父母（基于关系数据）"""
        parents = []
        all_relationships = self.project.get_all_relationships()
        
        for relationship in all_relationships:
            if (relationship.type == RelationshipType.PARENT_CHILD and 
                relationship.child == person_id):
                parent = self.project.get_person_by_id(relationship.parent)
                if parent:
                    parents.append(parent)
        
        return parents
    
    def get_spouses_of(self, person_id: str) -> List[Person]:
        """获取某人的所有配偶（基于关系数据）"""
        spouses = []
        all_relationships = self.project.get_all_relationships()
        
        for relationship in all_relationships:
            if relationship.type == RelationshipType.SPOUSE:
                if relationship.person1 == person_id:
                    spouse = self.project.get_person_by_id(relationship.person2)
                    if spouse:
                        spouses.append(spouse)
                elif relationship.person2 == person_id:
                    spouse = self.project.get_person_by_id(relationship.person1)
                    if spouse:
                        spouses.append(spouse)
        
        return spouses
    
    def get_siblings_of(self, person_id: str) -> List[Person]:
        """获取某人的兄弟姐妹（基于关系数据）"""
        siblings = []
        all_relationships = self.project.get_all_relationships()
        
        for relationship in all_relationships:
            if relationship.type == RelationshipType.SIBLING:
                if relationship.person1 == person_id:
                    sibling = self.project.get_person_by_id(relationship.person2)
                    if sibling:
                        siblings.append(sibling)
                elif relationship.person2 == person_id:
                    sibling = self.project.get_person_by_id(relationship.person1)
                    if sibling:
                        siblings.append(sibling)
        
        return siblings
    
    def build_family_tree(self) -> Dict:
        """构建完整的家族树数据结构"""
        all_persons = self.project.get_all_persons()
        
        family_tree = {
            'persons': {},
            'relationships': {
                'parent_child': [],
                'spouse': [],
                'sibling': []
            }
        }
        
        # 添加所有人物
        for person in all_persons:
            family_tree['persons'][person.id] = {
                'id': person.id,
                'name': person.name,
                'gender': person.gender,
                'birth_year': person.birth_year,
                'death_year': person.death_year,
                'story': person.story,
                'photos': person.photos
            }
        
        # 添加关系
        for person in all_persons:
            # 父子关系
            if hasattr(person, 'children'):
                for child_id in person.children:
                    family_tree['relationships']['parent_child'].append({
                        'parent': person.id,
                        'child': child_id
                    })
            
            # 配偶关系（避免重复）
            if hasattr(person, 'spouses'):
                for spouse_id in person.spouses:
                    # 只在person.id < spouse_id时添加，避免重复
                    if person.id < spouse_id:
                        family_tree['relationships']['spouse'].append({
                            'person1': person.id,
                            'person2': spouse_id
                        })
            
            # 兄弟关系（通过共同父母推导）
            siblings = self.get_siblings_of(person.id)
            for sibling in siblings:
                # 只在person.id < sibling.id时添加，避免重复
                if person.id < sibling.id:
                    family_tree['relationships']['sibling'].append({
                        'person1': person.id,
                        'person2': sibling.id
                    })
        
        return family_tree
    
    def find_family_patriarch(self) -> List[Person]:
        """找到家族的始祖（没有父母记录的第一代人物）"""
        patriarchs = []
        all_persons = self.project.get_all_persons()
        
        for person in all_persons:
            parents = self.get_parents_of(person.id)
            if not parents:
                # 检查是否是第一代
                parsed_id = self.project.id_manager.parse_id(person.id)
                if parsed_id and parsed_id['generation'] == 1:
                    patriarchs.append(person)
        
        return patriarchs
    
    def get_generation_statistics(self) -> Dict:
        """获取各世代统计信息"""
        stats = {}
        all_persons = self.project.get_all_persons()
        
        for person in all_persons:
            parsed_id = self.project.id_manager.parse_id(person.id)
            if parsed_id:
                generation = parsed_id['generation']
                if generation not in stats:
                    stats[generation] = {
                        'total': 0,
                        'male': 0,
                        'female': 0,
                        'unknown': 0,
                        'with_children': 0,
                        'with_spouses': 0
                    }
                
                stats[generation]['total'] += 1
                
                if person.gender == 'male':
                    stats[generation]['male'] += 1
                elif person.gender == 'female':
                    stats[generation]['female'] += 1
                else:
                    stats[generation]['unknown'] += 1
                
                if hasattr(person, 'children') and person.children:
                    stats[generation]['with_children'] += 1
                
                if hasattr(person, 'spouses') and person.spouses:
                    stats[generation]['with_spouses'] += 1
        
        return stats
    
    def _process_adoption_relationships(self) -> None:
        """处理过继和出嗣关系"""
        all_relationships = self.project.get_all_relationships()
        
        for relationship in all_relationships:
            if relationship.type == RelationshipType.ADOPTION_OUT:
                # 出嗣关系：将子女从原生父母转移到养父母
                self._handle_adoption_out_relationship(relationship)
            elif relationship.type == RelationshipType.ADOPTION:
                # 过继关系：添加养父母关系，保留原生父母关系
                self._handle_adoption_relationship(relationship)
    
    def _handle_adoption_out_relationship(self, relationship: Relationship) -> None:
        """
        处理出嗣关系
        出嗣：将儿子过继给兄弟或其他人作为子嗣
        - 子女从原生父母的children列表中移除
        - 添加到养父母的children列表中
        - 更新子女的parents列表
        """
        if not (relationship.adoptive_parent and relationship.adoptive_child):
            return
        
        all_persons = self.project.get_all_persons()
        person_map = {p.id: p for p in all_persons}
        
        adoptive_parent = person_map.get(relationship.adoptive_parent)
        adoptive_child = person_map.get(relationship.adoptive_child)
        
        if not (adoptive_parent and adoptive_child):
            return
        
        # 将子女添加到养父母的children列表
        if not hasattr(adoptive_parent, 'children'):
            adoptive_parent.children = []
        if relationship.adoptive_child not in adoptive_parent.children:
            adoptive_parent.children.append(relationship.adoptive_child)
        
        # 从原生父母的children列表中移除（出嗣的特点）
        for person in all_persons:
            if hasattr(person, 'children') and relationship.adoptive_child in person.children:
                if person.id != relationship.adoptive_parent:  # 不是养父母
                    person.children.remove(relationship.adoptive_child)
        
        # 更新子女的parents列表（替换为养父母）
        if not hasattr(adoptive_child, 'parents'):
            adoptive_child.parents = []
        adoptive_child.parents.clear()
        adoptive_child.parents.append(relationship.adoptive_parent)
    
    def _handle_adoption_relationship(self, relationship: Relationship) -> None:
        """
        处理过继关系
        过继：添加养父母关系，但保留原生父母关系
        - 子女同时有原生父母和养父母
        - 养父母和原生父母都在parents列表中
        """
        if not (relationship.adoptive_parent and relationship.adoptive_child):
            return
        
        all_persons = self.project.get_all_persons()
        person_map = {p.id: p for p in all_persons}
        
        adoptive_parent = person_map.get(relationship.adoptive_parent)
        adoptive_child = person_map.get(relationship.adoptive_child)
        
        if not (adoptive_parent and adoptive_child):
            return
        
        # 将子女添加到养父母的children列表
        if not hasattr(adoptive_parent, 'children'):
            adoptive_parent.children = []
        if relationship.adoptive_child not in adoptive_parent.children:
            adoptive_parent.children.append(relationship.adoptive_child)
        
        # 将养父母添加到子女的parents列表（不移除原生父母）
        if not hasattr(adoptive_child, 'parents'):
            adoptive_child.parents = []
        if relationship.adoptive_parent not in adoptive_child.parents:
            adoptive_child.parents.append(relationship.adoptive_parent)
    
    def get_adoptive_parents_of(self, person_id: str) -> List[Person]:
        """获取某人的所有养父母"""
        adoptive_parents = []
        all_relationships = self.project.get_all_relationships()
        
        for rel in all_relationships:
            if (rel.type in [RelationshipType.ADOPTION, RelationshipType.ADOPTION_OUT] and 
                rel.adoptive_child == person_id):
                adoptive_parent = self.project.get_person_by_id(rel.adoptive_parent)
                if adoptive_parent:
                    adoptive_parents.append(adoptive_parent)
        
        return adoptive_parents
    
    def get_adoptive_children_of(self, person_id: str) -> List[Person]:
        """获取某人的所有养子女"""
        adoptive_children = []
        all_relationships = self.project.get_all_relationships()
        
        for rel in all_relationships:
            if (rel.type in [RelationshipType.ADOPTION, RelationshipType.ADOPTION_OUT] and 
                rel.adoptive_parent == person_id):
                adoptive_child = self.project.get_person_by_id(rel.adoptive_child)
                if adoptive_child:
                    adoptive_children.append(adoptive_child)
        
        return adoptive_children
    
    def get_adoption_out_relationships(self) -> List[Relationship]:
        """获取所有出嗣关系"""
        all_relationships = self.project.get_all_relationships()
        return [rel for rel in all_relationships if rel.type == RelationshipType.ADOPTION_OUT]
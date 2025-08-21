"""
项目管理和世代数据加载
"""

import json
import yaml
import re
from pathlib import Path
from typing import Dict, List, Optional, Any
from dataclasses import dataclass, field

from .id_manager import IDManager


@dataclass
class Person:
    """人物数据模型"""
    id: str
    name: str
    gender: Optional[str] = None
    birth_year: Optional[int] = None
    death_year: Optional[int] = None
    story: Optional[str] = None
    photos: List[str] = field(default_factory=list)
    courtesy_name: Optional[str] = None
    birth_order: Optional[int] = None
    birth_order_text: Optional[str] = None


@dataclass
class Relationship:
    """关系数据模型"""
    type: str  # spouse, parent_child, sibling
    person1: Optional[str] = None
    person2: Optional[str] = None
    parent: Optional[str] = None
    child: Optional[str] = None
    notes: Optional[str] = None


@dataclass
class Generation:
    """世代数据模型"""
    number: int
    name: str
    persons: List[Person] = field(default_factory=list)
    relationships: List[Relationship] = field(default_factory=list)
    character: Optional[str] = None  # 世代字辈


@dataclass
class ProjectMetadata:
    """项目元数据"""
    name: str
    description: Optional[str] = None
    created_date: Optional[str] = None
    author: Optional[str] = None
    total_generations: int = 0
    total_persons: int = 0


class Project:
    """族谱项目管理器"""
    
    def __init__(self, project_path: Path):
        self.project_path = Path(project_path)
        self.metadata: Optional[ProjectMetadata] = None
        self.generations: Dict[int, Generation] = {}
        self.id_manager = IDManager(self.project_path)
        
        # 如果项目存在，加载数据
        if self.exists():
            self.load_project()
    
    def exists(self) -> bool:
        """检查项目是否存在"""
        return (self.project_path / "genealogy.yaml").exists()
    
    def create_project(self, name: str, description: str = "") -> bool:
        """
        创建新项目
        
        Args:
            name: 项目名称
            description: 项目描述
            
        Returns:
            创建成功返回True
        """
        if self.exists():
            return False
        
        # 创建目录结构
        self.project_path.mkdir(parents=True, exist_ok=True)
        (self.project_path / "output").mkdir(exist_ok=True)
        
        # 创建项目配置
        self.metadata = ProjectMetadata(
            name=name,
            description=description
        )
        
        # 创建配置文件
        config = {
            'project': {
                'name': name,
                'description': description,
                'version': '1.0'
            },
            'output': {
                'html': {
                    'template': 'modern',
                    'theme': 'default'
                }
            }
        }
        
        with open(self.project_path / "genealogy.yaml", 'w', encoding='utf-8') as f:
            yaml.dump(config, f, default_flow_style=False, allow_unicode=True)
        
        # 创建索引文件
        index = {
            'metadata': {
                'name': name,
                'total_generations': 0,
                'total_persons': 0
            },
            'persons_index': {},
            'relationships_summary': []
        }
        
        with open(self.project_path / "family-index.yaml", 'w', encoding='utf-8') as f:
            yaml.dump(index, f, default_flow_style=False, allow_unicode=True)
        
        # 创建README
        readme_content = f"""# {name}

这是一个使用族谱生成器创建的项目。

## 目录结构

- `genealogy.yaml` - 项目配置文件
- `family-index.yaml` - 人物和关系索引
- `世代N/` - 各世代数据目录
  - `persons.json` - 人物数据
  - `relationships.json` - 关系数据  
  - `resources/` - 媒体资源
- `output/` - 生成的族谱文件

## 使用方法

```bash
# 添加新世代
genealogy generation add 1

# 验证数据
genealogy validate

# 生成族谱
genealogy generate

# 本地预览
genealogy serve
```
"""
        
        with open(self.project_path / "README.md", 'w', encoding='utf-8') as f:
            f.write(readme_content)
        
        return True
    
    def add_generation(self, generation_num: int, name: str = "", character: str = "") -> bool:
        """
        添加新世代
        
        Args:
            generation_num: 世代序号
            name: 世代名称
            character: 世代字辈
            
        Returns:
            创建成功返回True
        """
        gen_dir = self.project_path / f"世代{generation_num}"
        
        if gen_dir.exists():
            return False
        
        # 创建世代目录
        gen_dir.mkdir()
        (gen_dir / "resources").mkdir()
        
        # 创建默认的persons.json
        persons_data = {
            "generation": generation_num,
            "generation_name": name or f"第{generation_num}世",
            "character": character,
            "persons": []
        }
        
        with open(gen_dir / "persons.json", 'w', encoding='utf-8') as f:
            json.dump(persons_data, f, ensure_ascii=False, indent=2)
        
        # 创建默认的relationships.json
        relationships_data = {
            "generation": generation_num,
            "relationships": []
        }
        
        with open(gen_dir / "relationships.json", 'w', encoding='utf-8') as f:
            json.dump(relationships_data, f, ensure_ascii=False, indent=2)
        
        # 更新项目索引
        self._update_project_index()
        
        return True
    
    def load_project(self):
        """加载项目数据"""
        if not self.exists():
            return
        
        # 加载项目配置
        with open(self.project_path / "genealogy.yaml", 'r', encoding='utf-8') as f:
            config = yaml.safe_load(f)
            project_config = config.get('project', {})
            self.metadata = ProjectMetadata(
                name=project_config.get('name', ''),
                description=project_config.get('description', ''),
            )
        
        # 加载所有世代数据
        self._load_all_generations()
    
    def _load_all_generations(self):
        """加载所有世代数据"""
        self.generations.clear()
        
        # 扫描世代目录
        for gen_dir in sorted(self.project_path.glob("世代*")):
            if not gen_dir.is_dir():
                continue
            
            # 提取世代序号
            gen_match = re.match(r"世代(\d+)", gen_dir.name)
            if not gen_match:
                continue
            
            generation_num = int(gen_match.group(1))
            generation = self._load_generation(generation_num, gen_dir)
            
            if generation:
                self.generations[generation_num] = generation
    
    def _load_generation(self, generation_num: int, gen_dir: Path) -> Optional[Generation]:
        """加载单个世代数据"""
        persons_file = gen_dir / "persons.json"
        relationships_file = gen_dir / "relationships.json"
        
        if not persons_file.exists():
            return None
        
        try:
            # 加载人物数据
            with open(persons_file, 'r', encoding='utf-8') as f:
                persons_data = json.load(f)
            
            persons = []
            for person_data in persons_data.get('persons', []):
                person = Person(
                    id=person_data['id'],
                    name=person_data['name'],
                    gender=person_data.get('gender'),
                    birth_year=person_data.get('birth_year'),
                    death_year=person_data.get('death_year'),
                    story=person_data.get('story'),
                    photos=person_data.get('photos', []),
                    courtesy_name=person_data.get('courtesy_name'),
                    birth_order=person_data.get('birth_order'),
                    birth_order_text=person_data.get('birth_order_text')
                )
                persons.append(person)
                
                # 注册ID
                self.id_manager.register_id(
                    person.id, 
                    generation_num, 
                    str(persons_file)
                )
            
            # 加载关系数据
            relationships = []
            if relationships_file.exists():
                with open(relationships_file, 'r', encoding='utf-8') as f:
                    relationships_data = json.load(f)
                
                for rel_data in relationships_data.get('relationships', []):
                    relationship = Relationship(
                        type=rel_data['type'],
                        person1=rel_data.get('person1'),
                        person2=rel_data.get('person2'),
                        parent=rel_data.get('parent'),
                        child=rel_data.get('child'),
                        notes=rel_data.get('notes')
                    )
                    relationships.append(relationship)
            
            # 创建世代对象
            generation = Generation(
                number=generation_num,
                name=persons_data.get('generation_name', f"第{generation_num}世"),
                persons=persons,
                relationships=relationships,
                character=persons_data.get('character')
            )
            
            return generation
            
        except (json.JSONDecodeError, KeyError) as e:
            print(f"加载世代{generation_num}数据失败: {e}")
            return None
    
    def get_all_persons(self) -> List[Person]:
        """获取所有人物数据"""
        all_persons = []
        for generation in self.generations.values():
            all_persons.extend(generation.persons)
        return all_persons
    
    def get_all_relationships(self) -> List[Relationship]:
        """获取所有关系数据"""
        all_relationships = []
        for generation in self.generations.values():
            all_relationships.extend(generation.relationships)
        return all_relationships
    
    def get_person_by_id(self, person_id: str) -> Optional[Person]:
        """根据ID查找人物"""
        for generation in self.generations.values():
            for person in generation.persons:
                if person.id == person_id:
                    return person
        return None
    
    def get_generation_count(self) -> int:
        """获取世代总数"""
        return len(self.generations)
    
    def get_person_count(self) -> int:
        """获取人物总数"""
        return sum(len(gen.persons) for gen in self.generations.values())
    
    def _update_project_index(self):
        """更新项目索引文件"""
        index = {
            'metadata': {
                'name': self.metadata.name if self.metadata else '',
                'total_generations': self.get_generation_count(),
                'total_persons': self.get_person_count()
            },
            'persons_index': {},
            'relationships_summary': []
        }
        
        # 构建人物索引
        for person in self.get_all_persons():
            parsed_id = self.id_manager.parse_id(person.id)
            if parsed_id:
                index['persons_index'][person.id] = {
                    'generation': parsed_id['generation'],
                    'name': person.name,
                    'file': f"世代{parsed_id['generation']}/persons.json"
                }
        
        # 构建关系摘要
        parent_child_map = {}
        for rel in self.get_all_relationships():
            if rel.type == 'parent_child' and rel.parent and rel.child:
                if rel.parent not in parent_child_map:
                    parent_child_map[rel.parent] = []
                parent_child_map[rel.parent].append(rel.child)
        
        index['relationships_summary'] = [
            {'parent': parent, 'children': children}
            for parent, children in parent_child_map.items()
        ]
        
        # 写入索引文件
        index_file = self.project_path / "family-index.yaml"
        with open(index_file, 'w', encoding='utf-8') as f:
            yaml.dump(index, f, default_flow_style=False, allow_unicode=True)
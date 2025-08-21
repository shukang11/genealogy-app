"""
族谱生成器核心
"""

import json
from pathlib import Path
from typing import Dict, List, Optional
from jinja2 import Environment, FileSystemLoader, Template

from .project import Project, Person, Relationship


class Generator:
    """族谱生成器"""
    
    def __init__(self, project: Project):
        self.project = project
        
        # 获取模板目录
        current_dir = Path(__file__).parent.parent
        self.templates_dir = current_dir / "templates"
        
        # 设置Jinja2环境
        self.jinja_env = Environment(
            loader=FileSystemLoader(str(self.templates_dir / "html")),
            autoescape=True
        )
    
    def generate_html(self, template_name: str = "modern", output_dir: Path = None) -> Path:
        """
        生成HTML族谱
        
        Args:
            template_name: 模板名称
            output_dir: 输出目录
            
        Returns:
            生成的HTML文件路径
        """
        if output_dir is None:
            output_dir = self.project.project_path / "output"
        
        output_dir = Path(output_dir)
        output_dir.mkdir(parents=True, exist_ok=True)
        
        # 准备数据
        template_data = self._prepare_template_data()
        
        # 选择模板
        template_file = f"{template_name}.html"
        
        try:
            template = self.jinja_env.get_template(template_file)
        except Exception:
            # 如果模板不存在，使用内置的简单模板
            template = Template(self._get_builtin_template())
        
        # 渲染HTML
        html_content = template.render(**template_data)
        
        # 写入文件
        output_file = output_dir / "family-tree.html"
        with open(output_file, 'w', encoding='utf-8') as f:
            f.write(html_content)
        
        return output_file
    
    def generate_pdf(self, template_name: str = "traditional", output_dir: Path = None) -> Path:
        """
        生成PDF族谱
        
        Args:
            template_name: 模板名称
            output_dir: 输出目录
            
        Returns:
            生成的PDF文件路径
        """
        # 暂时先生成HTML然后提示用户
        # TODO: 实现真正的PDF生成
        html_file = self.generate_html(template_name, output_dir)
        
        # 创建PDF占位文件
        if output_dir is None:
            output_dir = self.project.project_path / "output"
        
        output_file = Path(output_dir) / "family-tree.pdf"
        
        # 写入说明信息
        with open(output_file.with_suffix('.pdf.txt'), 'w', encoding='utf-8') as f:
            f.write(f"""PDF生成功能正在开发中...

请使用以下方法之一生成PDF:

1. 在浏览器中打开 {html_file.name} 然后打印为PDF
2. 使用Chrome浏览器的命令行:
   chrome --headless --disable-gpu --print-to-pdf={output_file} {html_file.absolute()}
3. 使用wkhtmltopdf工具:
   wkhtmltopdf {html_file.absolute()} {output_file}

HTML文件已生成: {html_file}
""")
        
        return output_file.with_suffix('.pdf.txt')
    
    def _prepare_template_data(self) -> Dict:
        """准备模板数据"""
        all_persons = self.project.get_all_persons()
        all_relationships = self.project.get_all_relationships()
        
        # 按世代分组人物
        generations_data = {}
        for gen_num, generation in sorted(self.project.generations.items()):
            generations_data[gen_num] = {
                'number': gen_num,
                'name': generation.name,
                'character': generation.character,
                'persons': [self._person_to_dict(p) for p in generation.persons]
            }
        
        # 构建关系网络
        relationships_data = []
        for rel in all_relationships:
            rel_dict = {
                'type': rel.type,
                'notes': rel.notes
            }
            
            if rel.type == 'spouse':
                rel_dict['person1'] = self._get_person_data(rel.person1)
                rel_dict['person2'] = self._get_person_data(rel.person2)
            elif rel.type == 'parent_child':
                rel_dict['parent'] = self._get_person_data(rel.parent)
                rel_dict['child'] = self._get_person_data(rel.child)
            elif rel.type == 'sibling':
                rel_dict['person1'] = self._get_person_data(rel.person1)
                rel_dict['person2'] = self._get_person_data(rel.person2)
            
            relationships_data.append(rel_dict)
        
        # 构建家族树结构
        family_tree = self._build_family_tree()
        
        return {
            'project': {
                'name': self.project.metadata.name if self.project.metadata else '族谱',
                'description': self.project.metadata.description if self.project.metadata else '',
                'total_generations': self.project.get_generation_count(),
                'total_persons': self.project.get_person_count()
            },
            'generations': generations_data,
            'relationships': relationships_data,
            'family_tree': family_tree,
            'persons': [self._person_to_dict(p) for p in all_persons]
        }
    
    def _person_to_dict(self, person: Person) -> Dict:
        """将Person对象转换为字典"""
        return {
            'id': person.id,
            'name': person.name,
            'gender': person.gender,
            'birth_year': person.birth_year,
            'death_year': person.death_year,
            'story': person.story,
            'photos': person.photos,
            'courtesy_name': person.courtesy_name,
            'birth_order': person.birth_order,
            'birth_order_text': person.birth_order_text,
            'life_span': self._get_life_span(person)
        }
    
    def _get_person_data(self, person_id: str) -> Optional[Dict]:
        """根据ID获取人物数据"""
        if not person_id:
            return None
        
        person = self.project.get_person_by_id(person_id)
        if not person:
            return {'id': person_id, 'name': f'未知({person_id})'}
        
        return self._person_to_dict(person)
    
    def _get_life_span(self, person: Person) -> str:
        """获取人物生卒年字符串"""
        if person.birth_year and person.death_year:
            return f"{person.birth_year}-{person.death_year}"
        elif person.birth_year:
            return f"{person.birth_year}-"
        elif person.death_year:
            return f"-{person.death_year}"
        else:
            return ""
    
    def _build_family_tree(self) -> Dict:
        """构建家族树结构"""
        # 构建父子关系映射
        parent_children_map = {}
        child_parents_map = {}
        
        for rel in self.project.get_all_relationships():
            if rel.type == 'parent_child' and rel.parent and rel.child:
                if rel.parent not in parent_children_map:
                    parent_children_map[rel.parent] = []
                parent_children_map[rel.parent].append(rel.child)
                
                if rel.child not in child_parents_map:
                    child_parents_map[rel.child] = []
                child_parents_map[rel.child].append(rel.parent)
        
        # 找到根节点（没有父母的人）
        all_person_ids = {p.id for p in self.project.get_all_persons()}
        root_nodes = []
        
        for person_id in all_person_ids:
            if person_id not in child_parents_map:
                root_nodes.append(person_id)
        
        # 递归构建树结构
        def build_node(person_id: str, visited: set) -> Dict:
            if person_id in visited:
                return {'id': person_id, 'name': '循环引用', 'children': []}
            
            visited.add(person_id)
            person_data = self._get_person_data(person_id)
            
            node = {
                'id': person_id,
                'name': person_data['name'] if person_data else '未知',
                'data': person_data,
                'children': []
            }
            
            # 添加子节点
            if person_id in parent_children_map:
                for child_id in parent_children_map[person_id]:
                    child_node = build_node(child_id, visited.copy())
                    node['children'].append(child_node)
            
            return node
        
        # 构建完整的家族树
        tree_roots = []
        for root_id in root_nodes:
            root_node = build_node(root_id, set())
            tree_roots.append(root_node)
        
        return {
            'roots': tree_roots,
            'total_nodes': len(all_person_ids),
            'total_roots': len(root_nodes)
        }
    
    def _get_builtin_template(self) -> str:
        """获取内置的HTML模板"""
        return '''<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{{ project.name }}</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: "Microsoft YaHei", SimHei, Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
            min-height: 100vh;
        }
        
        .header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            text-align: center;
            padding: 2rem 0;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        }
        
        .header h1 {
            font-size: 2.5rem;
            margin-bottom: 0.5rem;
        }
        
        .header p {
            font-size: 1.1rem;
            opacity: 0.9;
        }
        
        .container {
            max-width: 1200px;
            margin: 0 auto;
            padding: 2rem;
        }
        
        .stats {
            display: flex;
            justify-content: center;
            gap: 2rem;
            margin: 2rem 0;
        }
        
        .stat-card {
            background: white;
            padding: 1.5rem;
            border-radius: 10px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            text-align: center;
            min-width: 150px;
        }
        
        .stat-number {
            font-size: 2rem;
            font-weight: bold;
            color: #667eea;
        }
        
        .generation {
            background: white;
            margin: 2rem 0;
            border-radius: 15px;
            overflow: hidden;
            box-shadow: 0 4px 15px rgba(0,0,0,0.1);
        }
        
        .generation-header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 1.5rem;
            font-size: 1.3rem;
            font-weight: bold;
        }
        
        .generation-content {
            padding: 2rem;
        }
        
        .persons-grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
            gap: 1.5rem;
        }
        
        .person-card {
            background: #f8f9fa;
            border: 2px solid #e9ecef;
            border-radius: 10px;
            padding: 1.5rem;
            transition: all 0.3s ease;
        }
        
        .person-card:hover {
            transform: translateY(-5px);
            box-shadow: 0 8px 25px rgba(0,0,0,0.15);
            border-color: #667eea;
        }
        
        .person-name {
            font-size: 1.4rem;
            font-weight: bold;
            color: #2c3e50;
            margin-bottom: 0.5rem;
        }
        
        .person-details {
            color: #666;
            font-size: 0.95rem;
        }
        
        .person-story {
            margin-top: 1rem;
            padding-top: 1rem;
            border-top: 1px solid #dee2e6;
            font-style: italic;
            color: #495057;
        }
        
        .life-span {
            color: #28a745;
            font-weight: 500;
        }
        
        .courtesy-name {
            color: #6c757d;
        }
        
        @media (max-width: 768px) {
            .container {
                padding: 1rem;
            }
            
            .stats {
                flex-direction: column;
                align-items: center;
            }
            
            .persons-grid {
                grid-template-columns: 1fr;
            }
            
            .header h1 {
                font-size: 2rem;
            }
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>{{ project.name }}</h1>
        {% if project.description %}
        <p>{{ project.description }}</p>
        {% endif %}
    </div>
    
    <div class="container">
        <div class="stats">
            <div class="stat-card">
                <div class="stat-number">{{ project.total_generations }}</div>
                <div>世代</div>
            </div>
            <div class="stat-card">
                <div class="stat-number">{{ project.total_persons }}</div>
                <div>人物</div>
            </div>
        </div>
        
        {% for gen_num, generation in generations.items() %}
        <div class="generation">
            <div class="generation-header">
                {{ generation.name }}
                {% if generation.character %}
                （{{ generation.character }}字辈）
                {% endif %}
            </div>
            <div class="generation-content">
                <div class="persons-grid">
                    {% for person in generation.persons %}
                    <div class="person-card">
                        <div class="person-name">{{ person.name }}</div>
                        <div class="person-details">
                            {% if person.courtesy_name %}
                            <div class="courtesy-name">字：{{ person.courtesy_name }}</div>
                            {% endif %}
                            {% if person.life_span %}
                            <div class="life-span">{{ person.life_span }}</div>
                            {% endif %}
                            {% if person.gender %}
                            <div>性别：{{ '男' if person.gender == 'male' else '女' if person.gender == 'female' else person.gender }}</div>
                            {% endif %}
                            {% if person.birth_order_text %}
                            <div>排行：{{ person.birth_order_text }}</div>
                            {% endif %}
                        </div>
                        {% if person.story %}
                        <div class="person-story">{{ person.story }}</div>
                        {% endif %}
                    </div>
                    {% endfor %}
                </div>
            </div>
        </div>
        {% endfor %}
        
        <div style="text-align: center; margin-top: 3rem; color: #6c757d; font-size: 0.9rem;">
            <p>使用族谱生成器创建 • Generated by Genealogy Generator</p>
        </div>
    </div>
</body>
</html>'''
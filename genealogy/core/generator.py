"""
族谱生成器核心
"""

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
            loader=FileSystemLoader(str(self.templates_dir / "html")), autoescape=True
        )

    def generate_html(
        self, template_name: str = "modern", output_dir: Optional[Path] = None
    ) -> Path:
        """
        生成HTML族谱

        Args:
            template_name: 模板名称 (modern, scroll)
            output_dir: 输出目录

        Returns:
            生成的HTML文件路径
        """
        if output_dir is None:
            output_dir = self.project.project_path / "output"

        output_dir = Path(output_dir)
        output_dir.mkdir(parents=True, exist_ok=True)

        # 1. 准备数据
        template_data = self._prepare_template_data()
        
        # 将数据包装为JSON格式，以便注入到HTML中
        # 完整的 family_data 结构
        family_data = template_data
        
        context = {
            "project": template_data["project"],
            "family_data": family_data, # 传递完整数据供JS使用
            "template_name": template_name
        }

        # 2. 选择模板
        template_file = f"{template_name}.html"
        
        # 确保模板存在
        if not (self.templates_dir / "html" / template_file).exists():
            #如果在html子目录找不到，尝试在根目录找（兼容旧代码）
             if (self.templates_dir / template_file).exists():
                 pass # Found in root
             else:
                # 默认回退到 modern 如果指定的模板不存在
                print(f"Warning: Template '{template_name}' not found, falling back to 'modern'")
                template_file = "modern.html"

        try:
            template = self.jinja_env.get_template(template_file)
        except Exception:
             # 如果Jinja2找不到（可能是路径问题），再试一次明确的路径
            try:
                # 重新设置loader路径可能太复杂，这里假设模板都在 html 目录下
                template = self.jinja_env.get_template(template_file)
            except:
                raise FileNotFoundError(f"模板文件未找到: {template_file}")

        # 3. 渲染HTML
        html_content = template.render(**context)

        # 4. 复制静态资源
        import shutil
        
        assets_src = self.templates_dir / "assets"
        assets_dst = output_dir / "assets"
        
        if assets_src.exists():
            # 如果目标存在，先删除，确保干净
            if assets_dst.exists():
                shutil.rmtree(assets_dst)
            shutil.copytree(assets_src, assets_dst)
        
        # 5. 写入文件
        output_file = output_dir / "family-tree.html"
        with open(output_file, "w", encoding="utf-8") as f:
            f.write(html_content)

        return output_file

    def generate_pdf(
        self, template_name: str = "traditional", output_dir: Optional[Path] = None
    ) -> Path:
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
        with open(output_file.with_suffix(".pdf.txt"), "w", encoding="utf-8") as f:
            f.write(f"""PDF生成功能正在开发中...

请使用以下方法之一生成PDF:

1. 在浏览器中打开 {html_file.name} 然后打印为PDF
2. 使用Chrome浏览器的命令行:
   chrome --headless --disable-gpu --print-to-pdf={output_file} {html_file.absolute()}
3. 使用wkhtmltopdf工具:
   wkhtmltopdf {html_file.absolute()} {output_file}

HTML文件已生成: {html_file}
""")

        return output_file.with_suffix(".pdf.txt")

    def _prepare_template_data(self) -> Dict:
        """准备模板数据"""
        all_persons = self.project.get_all_persons()
        all_relationships = self.project.get_all_relationships()

        # 按世代分组人物
        generations_data = {}
        for gen_num, generation in sorted(self.project.generations.items()):
            generations_data[gen_num] = {
                "number": gen_num,
                "name": generation.name,
                "character": generation.character,
                "persons": [self._person_to_dict(p) for p in generation.persons],
            }

        # 构建关系网络
        relationships_data = []
        for rel in all_relationships:
            rel_dict = {"type": rel.type.value, "notes": rel.notes}

            if rel.type.value == "spouse": # Fix: Use string value comparison or ensure enum match
                rel_dict["person1"] = rel.person1 # Store ID string
                rel_dict["person2"] = rel.person2 # Store ID string
            elif rel.type.value == "parent_child":
                rel_dict["parent"] = rel.parent # Store ID string
                rel_dict["child"] = rel.child   # Store ID string
            elif rel.type.value == "sibling":
                rel_dict["person1"] = rel.person1
                rel_dict["person2"] = rel.person2

            relationships_data.append(rel_dict)

        # 构建家族树结构
        family_tree = self._build_family_tree()

        return {
            "project": {
                "name": self.project.metadata.name if self.project.metadata else "族谱",
                "description": self.project.metadata.description
                if self.project.metadata
                else "",
                "total_generations": self.project.get_generation_count(),
                "total_persons": self.project.get_person_count(),
            },
            "generations": generations_data,
            "relationships": relationships_data,
            "family_tree": family_tree,
            "persons": [self._person_to_dict(p) for p in all_persons],
        }

    def _person_to_dict(self, person: Person) -> Dict:
        """将Person对象转换为字典"""
        return {
            "id": person.id,
            "name": person.name,
            "gender": person.gender,
            "birth_year": person.birth_year,
            "death_year": person.death_year,
            "story": person.story,
            "photos": person.photos,
            "courtesy_name": person.courtesy_name,
            "birth_order": person.birth_order,
            "birth_order_text": person.birth_order_text,
            "life_span": self._get_life_span(person),
            "generation": self._get_generation(person.id),
        }

    def _get_generation(self, person_id: str) -> Optional[int]:
        parsed = self.project.id_manager.parse_id(person_id)
        return parsed["generation"] if parsed else None

    def _get_person_data(self, person_id: str) -> Optional[Dict]:
        """根据ID获取人物数据"""
        if not person_id:
            return None

        person = self.project.get_person_by_id(person_id)
        if not person:
            return {"id": person_id, "name": f"未知({person_id})"}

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
            if rel.type == "parent_child" and rel.parent and rel.child:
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
                return {"id": person_id, "name": "循环引用", "children": []}

            visited.add(person_id)
            person_data = self._get_person_data(person_id)

            node = {
                "id": person_id,
                "name": person_data["name"] if person_data else "未知",
                "data": person_data,
                "children": [],
            }

            # 添加子节点
            if person_id in parent_children_map:
                for child_id in parent_children_map[person_id]:
                    child_node = build_node(child_id, visited.copy())
                    node["children"].append(child_node)

            return node

        # 构建完整的家族树
        tree_roots = []
        for root_id in root_nodes:
            root_node = build_node(root_id, set())
            tree_roots.append(root_node)

        return {
            "roots": tree_roots,
            "total_nodes": len(all_person_ids),
            "total_roots": len(root_nodes),
        }

"""
族谱生成器 CLI 接口（无emoji版本）
"""

import click
import sys
from pathlib import Path

from .core.project import Project
from .core.validator import Validator
from .core.generator import Generator
from .core.id_manager import IDManager


@click.group()
@click.version_option(version="0.1.0")
@click.option("--verbose", "-v", is_flag=True, help="详细输出")
@click.pass_context
def cli(ctx, verbose: bool):
    """族谱生成器 - 将结构化家族数据转换为精美族谱"""
    ctx.ensure_object(dict)
    ctx.obj["verbose"] = verbose


@cli.command()
@click.argument("project_name")
@click.option("--description", "-d", default="", help="项目描述")
@click.option(
    "--format",
    "-f",
    type=click.Choice(["toml"]),
    default="toml",
    help="数据格式 (toml)",
)
def init(project_name: str, description: str, format: str):
    """初始化族谱项目"""
    project_path = Path.cwd() / project_name

    if project_path.exists():
        click.echo(f"错误: 目录 '{project_name}' 已存在", err=True)
        sys.exit(1)

    project = Project(project_path)

    if project.create_project(project_name, description):
        click.echo(f"[成功] 项目 '{project_name}' 创建成功!")
        click.echo(f"项目路径: {project_path.absolute()}")
        click.echo(f"数据格式: {format.upper()}")
        click.echo()
        click.echo("下一步操作:")
        click.echo(f"  cd {project_name}")
        click.echo("  genealogy generation add 1")
        click.echo("  genealogy template --init gen01")
        click.echo("  genealogy validate")
        click.echo("  genealogy generate")
    else:
        click.echo("[错误] 项目创建失败", err=True)
        sys.exit(1)


@cli.group()
def generation():
    """世代管理命令"""
    pass


@generation.command("add")
@click.argument("generation_num", type=int)
@click.option("--name", "-n", default="", help="世代名称")
@click.option("--character", "-c", default="", help="世代字辈")
def add_generation(generation_num: int, name: str, character: str):
    """添加新世代"""
    project = Project(Path.cwd())

    if not project.exists():
        click.echo("[错误] 当前目录不是族谱项目，请先运行 'genealogy init'", err=True)
        sys.exit(1)

    # TOML格式
    success = project.add_toml_generation(generation_num, name, character)
    if success:
        gen_dir_name = f"gen{generation_num:02d}_{name or f'第{generation_num}世'}"
        click.echo(f"[成功] TOML世代{generation_num} 创建成功!")
        click.echo(f"目录: {gen_dir_name}/")
        click.echo("请编辑以下文件:")
        click.echo(f"  - {gen_dir_name}/persons.toml")
        click.echo(f"  - {gen_dir_name}/resources/ (添加照片等资源)")
    else:
        click.echo(f"[错误] TOML世代{generation_num} 已存在", err=True)
        sys.exit(1)


@cli.command()
@click.option("--refs", is_flag=True, help="检查跨世代引用")
@click.option("--orphans", is_flag=True, help="检查孤儿记录")
def validate(refs: bool, orphans: bool):
    """验证项目数据完整性"""
    project = Project(Path.cwd())

    if not project.exists():
        click.echo("[错误] 当前目录不是族谱项目", err=True)
        sys.exit(1)

    validator = Validator(project)

    click.echo("[信息] 正在验证项目数据...")

    # 基础验证
    errors = validator.validate_project()

    if refs:
        # 跨世代引用验证
        ref_errors = validator.validate_cross_references()
        errors.extend(ref_errors)

    if orphans:
        # 孤儿记录检查
        orphan_errors = validator.check_orphaned_records()
        errors.extend(orphan_errors)

    if errors:
        click.echo(f"[错误] 发现 {len(errors)} 个问题:")
        for error in errors:
            click.echo(f"  * {error}")
        sys.exit(1)
    else:
        click.echo("[成功] 数据验证通过!")
        click.echo("项目统计:")
        click.echo(f"  * 世代数量: {project.get_generation_count()}")
        click.echo(f"  * 人物数量: {project.get_person_count()}")


@cli.command()
@click.option("--html", "output_html", is_flag=True, help="生成HTML格式")
@click.option("--pdf", "output_pdf", is_flag=True, help="生成PDF格式")
@click.option("--template", "-t", default="modern", help="模板名称")
@click.option("--output", "-o", help="输出目录")
def generate(output_html, output_pdf, template, output):
    """生成族谱文件

    TEMPLATE: 模板名称 (modern, generation)
    """
    project = Project(Path.cwd())

    if not project.exists():
        click.echo("[错误] 当前目录不是族谱项目", err=True)
        sys.exit(1)

    # 先进行基础验证
    validator = Validator(project)
    errors = validator.validate_project()

    if errors:
        click.echo("[错误] 数据验证失败，请先修复错误:")
        for error in errors[:5]:  # 只显示前5个错误
            click.echo(f"  * {error}")
        if len(errors) > 5:
            click.echo(f"  ... 还有 {len(errors) - 5} 个错误")
        sys.exit(1)

    generator = Generator(project)
    output_dir = Path(output) if output else project.project_path / "output"

    click.echo("[信息] 正在生成族谱...")

    # 如果没有指定格式，默认生成HTML
    if not output_html and not output_pdf:
        output_html = True

    success_count = 0

    if output_html:
        try:
            html_file = generator.generate_html(template, output_dir)
            click.echo(f"[成功] HTML族谱生成成功: {html_file}")
            success_count += 1
        except Exception as e:
            click.echo(f"[错误] HTML生成失败: {e}", err=True)

    if output_pdf:
        try:
            pdf_file = generator.generate_pdf(template, output_dir)
            click.echo(f"[成功] PDF族谱生成成功: {pdf_file}")
            success_count += 1
        except Exception as e:
            click.echo(f"[错误] PDF生成失败: {e}", err=True)

    if success_count > 0:
        click.echo(f"[完成] 生成完成! 共生成 {success_count} 个文件")
    else:
        click.echo("[错误] 生成失败", err=True)
        sys.exit(1)


@cli.command()
@click.option("--port", "-p", default=8000, help="服务器端口")
@click.option("--host", "-h", default="127.0.0.1", help="服务器地址")
def serve(port, host):
    """启动本地预览服务器"""
    project = Project(Path.cwd())

    if not project.exists():
        click.echo("[错误] 当前目录不是族谱项目", err=True)
        sys.exit(1)

    output_dir = project.project_path / "output"
    html_file = output_dir / "family-tree.html"

    if not html_file.exists():
        click.echo("[错误] 未找到HTML文件，请先运行 'genealogy generate'", err=True)
        sys.exit(1)

    # 启动简单的HTTP服务器
    import http.server
    import socketserver
    import webbrowser
    import threading
    import time

    class Handler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(output_dir), **kwargs)

    try:
        with socketserver.TCPServer((host, port), Handler) as httpd:
            url = f"http://{host}:{port}/family-tree.html"

            click.echo(f"[信息] 启动预览服务器: {url}")
            click.echo("按 Ctrl+C 停止服务器")

            # 延迟打开浏览器
            def open_browser():
                time.sleep(1)
                webbrowser.open(url)

            threading.Thread(target=open_browser, daemon=True).start()
            httpd.serve_forever()

    except KeyboardInterrupt:
        click.echo("\n[信息] 服务器已停止")
    except OSError as e:
        click.echo(f"[错误] 服务器启动失败: {e}", err=True)
        sys.exit(1)


@cli.group()
def id():
    """ID管理工具"""
    pass


@id.command("create")
@click.option("--generation", "--gen", "-g", type=int, required=True, help="世代序号")
@click.option("--name", "-n", required=True, help="人物姓名")
@click.option("--suffix", "-s", default="001", help="ID后缀")
@click.option(
    "--format",
    "-f",
    type=click.Choice(["old", "new"]),
    default="new",
    help="ID格式 (old/new)",
)
def create_id(generation, name, suffix, format):
    """创建标准格式的人物ID"""
    person_id = IDManager.generate_id(generation, name, suffix, format)
    click.echo(person_id)


@id.command("parse")
@click.argument("person_id")
def parse_id(person_id):
    """解析人物ID格式"""
    parsed = IDManager.parse_id(person_id)

    if parsed:
        click.echo(f"世代序号: {parsed['generation']}")
        click.echo(f"人物姓名: {parsed['name']}")
        click.echo(f"ID后缀: {parsed['suffix']}")
    else:
        click.echo("[错误] ID格式无效", err=True)
        sys.exit(1)


@cli.command()
@click.option("--init", "init_gen", help="初始化指定世代的TOML模板，如: gen01")
@click.option("--show", is_flag=True, help="显示模板内容")
def template(init_gen, show):
    """TOML模板管理工具"""
    project = Project(Path.cwd())

    if not project.exists():
        click.echo("[错误] 当前目录不是族谱项目", err=True)
        sys.exit(1)

    if init_gen:
        # 解析世代号
        import re

        match = re.match(r"gen(\d+)", init_gen)
        if not match:
            click.echo("[错误] 世代格式错误，应为: gen01, gen02 等", err=True)
            sys.exit(1)

        generation_num = int(match.group(1))
        gen_dir = project.project_path / f"gen{generation_num:02d}_第{generation_num}世"

        if gen_dir.exists():
            click.echo(f"[错误] 目录 {gen_dir.name} 已存在", err=True)
            sys.exit(1)

        from .parsers.toml_parser import TomlParser

        if TomlParser.create_template_toml(gen_dir, generation_num):
            click.echo(f"[成功] TOML模板创建成功: {gen_dir.name}/persons.toml")
            click.echo("模板包含详细注释和示例，请根据实际情况修改")
        else:
            click.echo("[错误] 模板创建失败", err=True)
            sys.exit(1)

    elif show:
        # 显示模板内容说明
        click.echo("TOML格式说明:")
        click.echo("=" * 50)
        click.echo("目录结构: genNN_世代名称/")
        click.echo("数据文件: persons.toml")
        click.echo("ID格式:   genNN_姓名拼音_序号")
        click.echo("关系存储: 直接在Person对象中")
        click.echo()
        click.echo("详细格式请查看生成的模板文件")

    else:
        click.echo("请指定操作: --init gen01 或 --show")


@cli.command()
def stats():
    """显示项目统计信息"""
    project = Project(Path.cwd())

    if not project.exists():
        click.echo("[错误] 当前目录不是族谱项目", err=True)
        sys.exit(1)

    click.echo("项目统计信息")
    click.echo("=" * 30)

    if project.metadata:
        click.echo(f"项目名称: {project.metadata.name}")
        if project.metadata.description:
            click.echo(f"项目描述: {project.metadata.description}")

    click.echo(f"世代数量: {project.get_generation_count()}")
    click.echo(f"人物数量: {project.get_person_count()}")

    if project.generations:
        click.echo()
        click.echo("世代分布:")
        for gen_num, generation in sorted(project.generations.items()):
            click.echo(
                f"  世代{gen_num}: {len(generation.persons)}人 ({generation.name})"
            )

    # ID统计
    id_registry = project.id_manager.export_registry()
    click.echo()
    click.echo("ID统计:")
    click.echo(f"  总ID数量: {id_registry['total_ids']}")

    for gen_str, ids in id_registry["by_generation"].items():
        click.echo(f"  世代{gen_str}: {len(ids)}个ID")


if __name__ == "__main__":
    cli()

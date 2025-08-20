"""
Command line interface for genealogy processor
"""

import click
from pathlib import Path
from rich.console import Console
from rich.table import Table
import json
import sys
import os

# Handle Windows encoding issues
if os.name == 'nt':  # Windows
    console = Console(force_terminal=True, legacy_windows=False)
    # Set console encoding to UTF-8
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
else:
    console = Console()


def get_database_manager():
    """获取配置的数据库管理器"""
    config_path = Path("data/config.json")
    if not config_path.exists():
        console.print("[red]项目未初始化，请先运行 genealogy init[/red]")
        return None
    
    with open(config_path) as f:
        config = json.load(f)
    
    from genealogy.core.database import DatabaseManager
    
    database_mode = config.get("database_mode", "memory")
    if database_mode == "memory":
        db = DatabaseManager(":memory:")
        db.initialize_database()  # 内存数据库需要每次初始化
        return db
    else:
        db_path = config.get("database_path", "data/genealogy.db")
        db = DatabaseManager(db_path)
        # 确保文件数据库也已初始化
        if not Path(db_path).exists():
            db.initialize_database()
        return db


@click.group()
@click.version_option(version="0.1.0")
def cli():
    """族谱数据处理工具 - 第一阶段"""
    pass


@cli.command()
@click.option('--file', is_flag=True, help='使用文件数据库代替默认的内存数据库')
def init(file):
    """初始化项目目录结构"""
    directories = [
        "data/input",
        "data/extracted", 
        "data/validated"
    ]
    
    console.print("[yellow]正在初始化项目结构...[/yellow]")
    
    for dir_path in directories:
        Path(dir_path).mkdir(parents=True, exist_ok=True)
        console.print(f"[green]OK[/green] 创建目录: {dir_path}")
    
    # 创建数据库 - 默认使用内存数据库（开发模式）
    from genealogy.core.database import DatabaseManager
    if file:
        db_path = Path("data/genealogy.db")
        db = DatabaseManager(str(db_path))
        console.print(f"[green]OK[/green] 初始化文件数据库: {db_path}")
        # 保存配置文件
        config = {"database_mode": "file", "database_path": str(db_path)}
        with open("data/config.json", 'w', encoding='utf-8') as f:
            json.dump(config, f, ensure_ascii=False, indent=2)
    else:
        db = DatabaseManager(":memory:")
        console.print("[green]OK[/green] 配置内存数据库模式（开发推荐）")
        # 保存配置文件
        config = {"database_mode": "memory"}
        with open("data/config.json", 'w', encoding='utf-8') as f:
            json.dump(config, f, ensure_ascii=False, indent=2)
    
    db.initialize_database()
    
    console.print("[green]项目初始化完成！[/green]")


@cli.group()
def process():
    """数据处理命令组"""
    pass


@process.command("image")
@click.argument("image_path", type=click.Path(exists=True))
def process_image(image_path):
    """处理单个图片文件"""
    from genealogy.core.ocr import OCRProcessor
    from genealogy.core.extractor import EntityExtractor
    
    console.print(f"[yellow]正在处理图片: {image_path}[/yellow]")
    
    # OCR提取
    ocr = OCRProcessor()
    ocr_result = ocr.extract_text(image_path)
    
    # 实体提取
    extractor = EntityExtractor()
    extracted_data = extractor.extract_entities(ocr_result)
    
    # 保存提取结果
    output_path = Path("data/extracted") / f"{Path(image_path).stem}.json"
    with open(output_path, 'w', encoding='utf-8') as f:
        json.dump(extracted_data, f, ensure_ascii=False, indent=2)
    
    console.print(f"[green]处理完成！结果保存到: {output_path}[/green]")
    
    # 显示提取摘要
    show_extraction_summary(extracted_data)


@process.command("batch")
@click.argument("input_dir", type=click.Path(exists=True))
def process_batch(input_dir):
    """批量处理图片目录"""
    from genealogy.core.ocr import OCRProcessor
    from genealogy.core.extractor import EntityExtractor
    
    input_path = Path(input_dir)
    image_files = []
    
    # 支持的图片格式
    supported_formats = {'.jpg', '.jpeg', '.png', '.tiff', '.bmp'}
    
    for ext in supported_formats:
        image_files.extend(input_path.glob(f"*{ext}"))
        image_files.extend(input_path.glob(f"*{ext.upper()}"))
    
    if not image_files:
        console.print("[red]未找到支持的图片文件[/red]")
        return
    
    console.print(f"[yellow]找到 {len(image_files)} 个图片文件，开始批量处理...[/yellow]")
    
    ocr = OCRProcessor()
    extractor = EntityExtractor()
    
    for i, image_file in enumerate(image_files, 1):
        console.print(f"[cyan]({i}/{len(image_files)}) 处理: {image_file.name}[/cyan]")
        
        try:
            # OCR提取
            ocr_result = ocr.extract_text(str(image_file))
            
            # 实体提取
            extracted_data = extractor.extract_entities(ocr_result)
            
            # 保存结果
            output_path = Path("data/extracted") / f"{image_file.stem}.json"
            with open(output_path, 'w', encoding='utf-8') as f:
                json.dump(extracted_data, f, ensure_ascii=False, indent=2)
                
            console.print(f"  [green]OK[/green] 保存到: {output_path}")
            
        except Exception as e:
            console.print(f"  [red]✗ 处理失败: {e}[/red]")
    
    console.print("[green]批量处理完成！[/green]")


@cli.command()
@click.argument("data_path", type=click.Path(exists=True), required=False)
@click.option("--import-to-db", is_flag=True, help="验证通过后直接导入到数据库")
def validate(data_path, import_to_db):
    """验证提取的数据"""
    from genealogy.core.validator import DataValidator
    
    if data_path:
        # 验证单个文件
        validator = DataValidator()
        result = validator.validate_file(data_path)
        show_validation_result(result, data_path)
    else:
        # 验证所有提取的数据
        extracted_dir = Path("data/extracted")
        if not extracted_dir.exists():
            console.print("[red]提取数据目录不存在，请先运行 process 命令[/red]")
            return
        
        json_files = list(extracted_dir.glob("*.json"))
        if not json_files:
            console.print("[red]未找到待验证的数据文件[/red]")
            return
        
        console.print(f"[yellow]验证 {len(json_files)} 个数据文件...[/yellow]")
        
        validator = DataValidator()
        all_passed = True
        
        # 如果需要导入数据库，先获取数据库管理器
        db_manager = None
        if import_to_db:
            db_manager = get_database_manager()
            if not db_manager:
                return
        
        validated_files = []
        
        for json_file in json_files:
            result = validator.validate_file(str(json_file))
            if result['status'] == 'passed':
                # 移动到验证通过目录
                validated_path = Path("data/validated") / json_file.name
                with open(json_file, encoding='utf-8') as f:
                    data = json.load(f)
                with open(validated_path, 'w', encoding='utf-8') as f:
                    json.dump(data, f, ensure_ascii=False, indent=2)
                console.print(f"[green]OK[/green] {json_file.name} - 验证通过")
                
                # 记录验证通过的文件用于导入
                if import_to_db:
                    validated_files.append(str(validated_path))
            else:
                console.print(f"[red]FAIL[/red] {json_file.name} - 验证失败")
                for issue in result['issues']:
                    console.print(f"  - {issue}")
                all_passed = False
        
        if all_passed:
            console.print("[green]所有文件验证通过！[/green]")
            
            # 如果需要导入数据库且有验证通过的文件
            if import_to_db and validated_files and db_manager:
                console.print(f"[yellow]开始导入 {len(validated_files)} 个文件到数据库...[/yellow]")
                
                total_persons = 0
                total_relationships = 0
                
                for validated_file in validated_files:
                    import_result = db_manager.import_validated_data(validated_file)
                    if import_result['status'] == 'success':
                        persons = import_result.get('imported_persons', 0)
                        relationships = import_result.get('imported_relationships', 0)
                        total_persons += persons
                        total_relationships += relationships
                        console.print(f"  [green]OK[/green] {Path(validated_file).name}: {persons}人, {relationships}关系")
                    else:
                        console.print(f"  [red]FAIL[/red] {Path(validated_file).name}: {import_result.get('message', '未知错误')}")
                
                console.print(f"[green]数据库导入完成！共导入 {total_persons} 人，{total_relationships} 条关系[/green]")
        else:
            console.print("[yellow]部分文件验证失败，请检查并修正[/yellow]")


@cli.command()
def status():
    """显示项目状态"""
    console.print("[bold]项目状态概览[/bold]")
    
    # 检查目录结构
    table = Table(title="目录状态")
    table.add_column("目录", style="cyan")
    table.add_column("状态", style="green")
    table.add_column("文件数", style="yellow")
    
    directories = {
        "data/input": "输入图片",
        "data/extracted": "提取数据", 
        "data/validated": "验证数据"
    }
    
    for dir_path, desc in directories.items():
        path = Path(dir_path)
        if path.exists():
            file_count = len(list(path.glob("*")))
            table.add_row(desc, "[green]存在[/green]", str(file_count))
        else:
            table.add_row(desc, "[red]不存在[/red]", "0")
    
    console.print(table)
    
    # 数据库状态
    config_path = Path("data/config.json")
    if config_path.exists():
        with open(config_path) as f:
            config = json.load(f)
        
        console.print(f"\n[bold]数据库状态[/bold]")
        database_mode = config.get("database_mode", "file")
        console.print(f"数据库模式: {database_mode}")
        
        if database_mode == "memory":
            console.print("使用内存数据库 - 数据不会持久化")
        else:
            db_path = Path(config.get("database_path", "data/genealogy.db"))
            if db_path.exists():
                from genealogy.core.database import DatabaseManager
                db = DatabaseManager(str(db_path))
                stats = db.get_statistics()
                console.print(f"人物记录: {stats.get('persons', 0)} 人")
                console.print(f"关系记录: {stats.get('relationships', 0)} 条")
            else:
                console.print("文件数据库未创建")
    else:
        console.print(f"\n[red]项目未初始化，请先运行 genealogy init[/red]")


def show_extraction_summary(data):
    """显示提取结果摘要"""
    console.print("\n[bold]提取结果摘要[/bold]")
    
    persons = data.get('entities', {}).get('persons', [])
    relationships = data.get('entities', {}).get('relationships', [])
    
    console.print(f"识别人物: {len(persons)} 人")
    console.print(f"识别关系: {len(relationships)} 条")
    console.print(f"OCR置信度: {data.get('ocr_confidence', 0):.2f}")
    
    if persons:
        console.print("\n[cyan]识别的人物:[/cyan]")
        for person in persons[:5]:  # 显示前5个
            console.print(f"  - {person.get('name', '未知')} ({person.get('confidence', 0):.2f})")
    
    if relationships:
        console.print("\n[cyan]识别的关系:[/cyan]")
        for rel in relationships[:3]:  # 显示前3个
            console.print(f"  - {rel.get('person1', '')} → {rel.get('person2', '')} ({rel.get('relation_type', '')})")


def show_validation_result(result, file_path):
    """显示验证结果"""
    console.print(f"\n[bold]验证结果: {Path(file_path).name}[/bold]")
    
    if result['status'] == 'passed':
        console.print("[green]验证通过[/green]")
    else:
        console.print("[red]验证失败[/red]")
        console.print("\n[yellow]问题列表:[/yellow]")
        for issue in result['issues']:
            console.print(f"  - {issue}")


if __name__ == "__main__":
    cli()
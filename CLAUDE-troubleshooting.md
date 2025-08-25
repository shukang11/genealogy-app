# CLAUDE 故障排查指南

## 当前实现状态 (第二阶段完成 - 2025-01-24)

### 已验证功能 ✅ (第二阶段升级)
- CLI 8个核心命令完全工作
- 按世代分层架构稳定运行
- **独立关系架构**: 关系完全从Person对象分离 ✅
- **Pydantic v2模型**: 强类型验证和@model_validator支持 ✅
- **TOML格式**: 完全移除JSON支持，统一TOML格式 ✅
- **复杂关系支持**: 出嗣、过继等中国族谱关系完整实现 ✅
- ID管理系统可靠
- 数据验证引擎完善（支持关系一致性检查）
- HTML生成器内置模板正常
- 本地预览服务器可用

### 已知问题和限制
1. **PDF生成功能** - 当前只生成说明文件，需要手动转换
2. **资源文件验证** - 检测到缺失的照片文件，但不影响生成
3. **模板系统** - 目前只有内置模板，未有多样化选择

### 实际测试环境 (第二阶段)
- **项目**: test-4gen-validation/
- **数据**: 5个世代，21个人物，复杂出嗣关系
- **ID格式**: gen01_始祖_001, gen02_wensheng_001 等新格式
- **关系模型**: 独立[[relationships]]区块，支持adoption_out等复杂类型
- **验证成果**: 出嗣关系（守荣从文昇出嗣给文起）完整实现 ✅

## 常见问题与解决方案 (基于实际实现)

### 数据处理问题

#### 问题1: JSON数据验证失败
**症状**: `DataValidationError: birth_year: 年份必须在1800-2100之间`

**原因**: 输入的JSON数据中包含无效的年份数据

**解决方案**:
```bash
# 1. 检查JSON数据格式
genealogy validate family.json --verbose

# 2. 查看详细错误信息
genealogy validate family.json --show-errors

# 3. 使用修复工具
genealogy fix family.json --auto-correct-years
```

**预防措施**:
- 使用JSON Schema验证器预检查数据
- 设置合理的年份范围校验
- 提供数据模板和示例

### 第二阶段特有问题 (TOML + 独立关系模型)

#### 问题A: Pydantic v2验证错误
**症状**: `@root_validator` 相关错误，验证失败

**原因**: 从dataclasses升级到Pydantic v2时的API变更

**解决方案**:
```python
# 旧版本（错误）
@root_validator
def validate_person(cls, values):
    return values

# 新版本（正确）
@model_validator(mode='after')
def validate_years(self):
    return self
```

#### 问题B: TOML关系解析失败
**症状**: `[[relationships]]` 区块解析错误，关系丢失

**原因**: TOML格式中relationships区块结构不正确

**解决方案**:
```toml
# 正确格式
[[relationships]]
type = "adoption_out"
biological_parent = "gen02_wensheng_001"
adoptive_parent = "gen02_wenqi_001"
adoptive_child = "gen03_shourong_001"
notes = "守荣从文昇出嗣给文起"
```

**验证方法**:
```bash
cd test-project && uv run python -m genealogy.cli validate
```

#### 问题C: 关系查询返回空结果
**症状**: `get_children_of()`, `get_adoptive_parents_of()` 等方法返回空列表

**原因**: Person对象中不再包含关系字段，查询方法需要基于独立关系数据

**解决方案**:
```python
# 错误的旧方法（Person对象包含关系）
children = person.children  # 不再有效

# 正确的新方法（基于关系数据查询）
resolver = RelationshipResolver(project)
children = resolver.get_children_of(person.id)
```

#### 问题2: 中文字符显示乱码
**症状**: 生成的HTML或PDF中中文显示为乱码或方框

**原因**: 
- 系统缺少中文字体
- 编码设置不正确
- 模板字体配置问题

**解决方案**:
```bash
# 检查系统中文字体
genealogy check-fonts

# 安装推荐中文字体
genealogy install-fonts --chinese

# 指定字体配置
genealogy generate family.json --font-family "SimHei, Microsoft YaHei"
```

**Windows特定解决方案**:
```python
# genealogy/utils/encoding.py
import sys
import os

# 确保Windows控制台支持UTF-8
if sys.platform == 'win32':
    os.system('chcp 65001')
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
```

#### 问题3: 图片处理失败
**症状**: `PIL.UnidentifiedImageError: cannot identify image file`

**原因**:
- 图片文件损坏或格式不支持
- 文件路径包含特殊字符
- 图片文件过大

**解决方案**:
```bash
# 检查图片文件
genealogy check-media --path ./photos/

# 转换图片格式
genealogy convert-media --input ./photos/ --output ./converted/ --format jpg

# 批量压缩图片
genealogy optimize-media --max-size 2MB --quality 85
```

**代码级修复**:
```python
# genealogy/utils/media.py
from PIL import Image
import logging

def safe_load_image(image_path):
    """安全加载图片文件"""
    try:
        with Image.open(image_path) as img:
            # 转换为RGB格式，确保兼容性
            if img.mode != 'RGB':
                img = img.convert('RGB')
            return img.copy()
    except Exception as e:
        logging.warning(f"无法加载图片 {image_path}: {e}")
        return None
```

### 输出生成问题

#### 问题4: HTML输出缺少样式
**症状**: 生成的HTML文件样式丢失或显示异常

**原因**:
- CSS文件路径错误
- 模板文件损坏
- 静态资源未正确打包

**解决方案**:
```bash
# 重新生成模板缓存
genealogy clear-cache
genealogy generate family.json --force-rebuild

# 使用内联样式
genealogy generate family.json --inline-css

# 检查模板完整性
genealogy check-templates --repair
```

**调试方法**:
```bash
# 生成调试版本
genealogy generate family.json --debug --output debug.html

# 查看详细日志
genealogy generate family.json --verbose --log-level DEBUG
```

#### 问题5: PDF生成失败
**症状**: `wkhtmltopdf: command not found` 或 PDF文件为空

**原因**:
- 缺少PDF生成依赖
- 字体配置问题
- 内存不足

**解决方案**:

**安装依赖** (Ubuntu):
```bash
sudo apt-get install wkhtmltopdf xvfb
sudo apt-get install fonts-wqy-microhei fonts-wqy-zenhei
```

**安装依赖** (macOS):
```bash
brew install wkhtmltopdf
brew install --cask wkhtmltopdf
```

**安装依赖** (Windows):
```bash
# 下载并安装 wkhtmltopdf
# https://wkhtmltopdf.org/downloads.html

# 或使用 weasyprint 作为替代
pip install weasyprint
```

**配置修复**:
```python
# genealogy/exporters/pdf.py
import pdfkit

def generate_pdf_safe(html_content, output_path):
    """安全的PDF生成"""
    options = {
        'page-size': 'A4',
        'margin-top': '0.75in',
        'margin-right': '0.75in',
        'margin-bottom': '0.75in',
        'margin-left': '0.75in',
        'encoding': "UTF-8",
        'no-outline': None,
        'enable-local-file-access': None
    }
    
    try:
        pdfkit.from_string(html_content, output_path, options=options)
    except OSError as e:
        if "wkhtmltopdf" in str(e):
            raise RuntimeError("请安装 wkhtmltopdf: https://wkhtmltopdf.org/downloads.html")
        raise e
```

### 性能问题

#### 问题6: 大型家族数据处理缓慢
**症状**: 包含1000+人员的家族数据处理时间过长

**原因**:
- 关系计算复杂度高
- 图片处理占用大量内存
- 模板渲染效率低

**优化方案**:
```python
# 1. 启用并行处理
genealogy generate family.json --workers 4

# 2. 分批处理
genealogy generate family.json --batch-size 100

# 3. 跳过图片处理
genealogy generate family.json --skip-images
```

**代码优化**:
```python
# genealogy/core/optimizer.py
from multiprocessing import Pool
from functools import lru_cache

class PerformanceOptimizer:
    
    @lru_cache(maxsize=1000)
    def calculate_relationship(self, person1_id, person2_id):
        """缓存关系计算结果"""
        return self._calculate_relationship_impl(person1_id, person2_id)
    
    def process_images_parallel(self, image_paths, max_workers=4):
        """并行处理图片"""
        with Pool(max_workers) as pool:
            results = pool.map(self.process_single_image, image_paths)
        return results
```

#### 问题7: 内存使用过高
**症状**: 处理大型项目时系统内存不足，程序崩溃

**解决方案**:
```python
# genealogy/utils/memory.py
import gc
from contextlib import contextmanager

@contextmanager
def memory_manager():
    """内存管理上下文"""
    try:
        yield
    finally:
        gc.collect()

class StreamProcessor:
    """流式数据处理"""
    
    def process_large_dataset(self, data_file):
        """分块处理大型数据集"""
        chunk_size = 100
        
        with memory_manager():
            for chunk in self.read_chunks(data_file, chunk_size):
                processed_chunk = self.process_chunk(chunk)
                yield processed_chunk
                
                # 强制垃圾回收
                del processed_chunk
                gc.collect()
```

### CLI使用问题

#### 问题8: 命令参数混淆
**症状**: 用户不清楚如何使用各种命令参数

**解决方案**:
```bash
# 提供详细帮助
genealogy --help
genealogy generate --help

# 查看示例
genealogy examples

# 交互式指导
genealogy wizard
```

**改进CLI设计**:
```python
# genealogy/cli.py
import click

@click.group()
def cli():
    """族谱生成器 - 将JSON数据转换为精美族谱
    
    常用命令:
      genealogy init                    创建新项目
      genealogy generate data.json      生成HTML族谱
      genealogy validate data.json      验证数据格式
    
    获取帮助:
      genealogy COMMAND --help          查看命令详细帮助
      genealogy examples                查看使用示例
    """
    pass

@cli.command()
@click.argument('data_file', type=click.Path(exists=True))
@click.option('--format', type=click.Choice(['html', 'pdf', 'drawio']), 
              default='html', help='输出格式 (默认: html)')
@click.option('--output', '-o', help='输出文件路径')
@click.option('--template', help='使用的模板名称')
def generate(data_file, format, output, template):
    """生成族谱输出文件
    
    示例:
      genealogy generate family.json
      genealogy generate family.json --format pdf --output 族谱.pdf
      genealogy generate family.json --template traditional
    """
    pass
```

### 数据迁移问题

#### 问题9: 从旧版本升级数据格式
**症状**: 旧版本生成的数据文件无法在新版本中使用

**解决方案**:
```bash
# 检查数据版本
genealogy check-version family.json

# 自动迁移数据格式
genealogy migrate family.json --to-version 2.0

# 备份并迁移
genealogy migrate family.json --backup --to-version 2.0
```

**迁移脚本示例**:
```python
# genealogy/migrations/migrate_v1_to_v2.py
def migrate_person_data(old_person):
    """迁移人物数据格式"""
    new_person = {
        'id': old_person.get('person_id', ''),
        'name': old_person.get('full_name', ''),
        'birth_year': old_person.get('birth', {}).get('year'),
        'death_year': old_person.get('death', {}).get('year'),
        'story': old_person.get('biography', ''),
        'photos': old_person.get('image_files', [])
    }
    return new_person

def migrate_v1_to_v2(old_data):
    """从v1.x迁移到v2.x"""
    new_data = {
        'version': '2.0',
        'metadata': {
            'family_name': old_data.get('family_info', {}).get('surname', ''),
            'created': old_data.get('created_date'),
            'updated': datetime.now().isoformat()
        },
        'persons': [
            migrate_person_data(person) 
            for person in old_data.get('people', [])
        ],
        'relationships': old_data.get('relations', [])
    }
    return new_data
```

## 调试工具

### 日志配置
```python
# genealogy/utils/logging.py
import logging
import sys

def setup_logging(verbose=False, debug=False):
    """配置日志系统"""
    level = logging.DEBUG if debug else (logging.INFO if verbose else logging.WARNING)
    
    formatter = logging.Formatter(
        '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
    )
    
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(formatter)
    
    logger = logging.getLogger('genealogy')
    logger.setLevel(level)
    logger.addHandler(handler)
    
    return logger
```

### 健康检查
```bash
# 系统环境检查
genealogy doctor

# 检查项目完整性
genealogy check --project ./my-family

# 验证所有配置
genealogy validate-config
```

### 性能分析
```python
# genealogy/utils/profiler.py
import cProfile
import pstats
from functools import wraps

def profile_performance(func):
    """性能分析装饰器"""
    @wraps(func)
    def wrapper(*args, **kwargs):
        profiler = cProfile.Profile()
        profiler.enable()
        
        result = func(*args, **kwargs)
        
        profiler.disable()
        stats = pstats.Stats(profiler)
        stats.sort_stats('cumulative')
        stats.print_stats(20)  # 显示前20个最耗时的函数
        
        return result
    
    return wrapper

# 使用示例
@profile_performance
def generate_large_family_tree(data):
    # 生成大型家族树的代码
    pass
```

## 社区支持

### 获取帮助
- **GitHub Issues**: https://github.com/your-repo/genealogy-generator/issues
- **文档**: https://genealogy-generator.readthedocs.io
- **社区论坛**: https://community.genealogy-generator.org

### 报告问题
提交问题时请包含:
1. 操作系统和Python版本
2. genealogy-generator版本
3. 完整的错误信息
4. 复现步骤
5. 示例数据文件（去除敏感信息）

### 贡献代码
1. Fork项目仓库
2. 创建功能分支
3. 添加测试用例
4. 提交Pull Request
5. 等待代码审查
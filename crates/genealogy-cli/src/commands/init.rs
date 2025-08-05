use anyhow::Result;
use std::fs::{create_dir_all, File};
use std::io::Write;
use std::path::Path;
use tracing::{info, warn};

/// 初始化族谱项目环境
pub async fn handle_init(name: String, description: Option<String>, workspace: &str) -> Result<()> {
    info!("初始化族谱项目: {}", name);
    
    let project_path = Path::new(workspace).join(&name);
    
    // 检查项目目录是否已存在
    if project_path.exists() {
        warn!("项目目录已存在: {}", project_path.display());
        return Ok(());
    }
    
    // 创建项目目录结构
    create_project_structure(&project_path)?;
    
    // 创建配置文件
    create_config_files(&project_path, &name, description.as_deref())?;
    
    info!("项目初始化完成: {}", project_path.display());
    println!("✅ 族谱项目已创建: {}", project_path.display());
    println!("📁 项目结构:");
    println!("   ├── inputs/           # 原始图片或扫描件");
    println!("   ├── text-conversion/  # 文本转换结果");
    println!("   ├── structured-sql/   # 结构化SQL数据");
    println!("   ├── genealogy-config/ # YAML配置文件");
    println!("   └── exports/          # 导出文件(HTML/PDF)");
    println!("");
    println!("🚀 下一步:");
    println!("   1. 将原始图片或扫描件放入 inputs/ 目录");
    println!("   2. 使用 'genealogy convert text' 进行文本转换");
    println!("   3. 使用 'genealogy convert sql' 生成结构化数据");
    
    Ok(())
}

fn create_project_structure(project_path: &Path) -> Result<()> {
    let directories = [
        "inputs",
        "text-conversion", 
        "structured-sql",
        "genealogy-config",
        "exports",
        "exports/html",
        "exports/pdf",
    ];
    
    for dir in &directories {
        let dir_path = project_path.join(dir);
        create_dir_all(&dir_path)?;
        info!("创建目录: {}", dir_path.display());
    }
    
    Ok(())
}

fn create_config_files(project_path: &Path, name: &str, description: Option<&str>) -> Result<()> {
    // 创建项目配置文件
    let config_content = format!(
        r#"# 族谱项目配置文件
project:
  name: "{}"
  description: "{}"
  version: "1.0.0"
  created_at: "{}"

# 数据处理配置
processing:
  # 文本转换设置
  text_conversion:
    encoding: "utf-8"
    generation_pattern: "第(.+)世"
    
  # SQL生成设置  
  sql_generation:
    database_type: "sqlite"
    table_prefix: "genealogy_"
    
  # 导出设置
  export:
    html:
      template: "default"
      include_search: true
      include_media: true
    pdf:
      template: "traditional"
      page_size: "A4"
      orientation: "portrait"

# 族谱元数据
genealogy:
  title: "{} 族谱"
  subtitle: "家族世系传承记录"
  editor: ""
  compilation_date: ""
  source_notes: ""
"#,
        name,
        description.unwrap_or("族谱家族记录"),
        chrono::Utc::now().format("%Y-%m-%d"),
        name
    );
    
    let config_path = project_path.join("genealogy-project.yaml");
    let mut file = File::create(&config_path)?;
    file.write_all(config_content.as_bytes())?;
    info!("创建配置文件: {}", config_path.display());
    
    // 创建README文件
    let readme_content = format!(
        r#"# {} 族谱项目

这是一个使用 genealogy-cli 工具创建的族谱项目。

## 项目结构

- `inputs/` - 存放原始图片或扫描文件
- `text-conversion/` - 文本转换结果
- `structured-sql/` - 结构化SQL数据文件
- `genealogy-config/` - YAML配置文件
- `exports/` - 导出文件(HTML/PDF)

## 使用指南

### 1. 数据准备
将原始的族谱图片或扫描件放入 `inputs/` 目录。

### 2. 文本转换
```bash
genealogy convert text -i inputs/001.jpg -o text-conversion/generation-01.txt -g 1
```

### 3. 结构化处理
```bash
genealogy convert sql -i text-conversion/ -o structured-sql/
```

### 4. 配置生成
```bash
genealogy convert config -i structured-sql/ -o genealogy-config/
```

### 5. 数据验证
```bash
genealogy validate genealogy-config/
```

### 6. 导出
```bash
# 导出HTML
genealogy export html -c genealogy-config/ -o exports/html/ 

# 导出PDF
genealogy export pdf -c genealogy-config/ -o exports/family-tree.pdf
```

### 7. 预览
```bash
genealogy serve -p 3000 -c genealogy-config/
```

## 配置说明

主要配置文件为 `genealogy-project.yaml`，包含项目基本信息和处理参数。

详细使用说明请参考 genealogy-cli 文档。
"#,
        name
    );
    
    let readme_path = project_path.join("README.md");
    let mut file = File::create(&readme_path)?;
    file.write_all(readme_content.as_bytes())?;
    info!("创建说明文件: {}", readme_path.display());
    
    Ok(())
}
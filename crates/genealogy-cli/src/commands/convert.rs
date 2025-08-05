use anyhow::Result;
use tracing::{info, error, warn};
use std::path::Path;
use walkdir::WalkDir;
use regex::Regex;

/// 处理SQL转换为YAML配置
pub async fn handle_sql_to_config(input_dir: &str, output_dir: &str) -> Result<()> {
    info!("开始SQL转换为YAML配置: {} -> {}", input_dir, output_dir);
    
    // 检查输入目录是否存在
    if !Path::new(input_dir).exists() {
        error!("输入目录不存在: {}", input_dir);
        return Err(anyhow::anyhow!("输入目录不存在: {}", input_dir));
    }
    
    // 创建输出目录
    std::fs::create_dir_all(output_dir)?;
    
    println!("🔄 开始SQL到YAML转换...");
    println!("📁 输入目录: {}", input_dir);
    println!("📁 输出目录: {}", output_dir);
    
    // 收集SQL文件
    let sql_files = collect_sql_files(input_dir)?;
    println!("📄 找到 {} 个SQL文件", sql_files.len());
    
    // 解析每个SQL文件并转换为YAML
    let mut generations = Vec::new();
    for sql_file in sql_files {
        if let Ok(generation_info) = parse_sql_file(&sql_file).await {
            generations.push(generation_info);
            
            // 生成对应的YAML文件
            let yaml_filename = generate_yaml_filename(&sql_file);
            let yaml_path = Path::new(output_dir).join(yaml_filename);
            
            // TODO: 使用 sql-to-config-converter agent 进行转换
            println!("   📄 转换: {} -> {}", 
                Path::new(&sql_file).file_name().unwrap().to_string_lossy(),
                yaml_path.file_name().unwrap().to_string_lossy()
            );
        }
    }
    
    // 生成主配置文件
    generate_master_config(output_dir, &generations).await?;
    
    println!("✅ SQL到YAML转换完成");
    
    Ok(())
}

/// 收集SQL文件
fn collect_sql_files(sql_dir: &str) -> Result<Vec<String>> {
    let mut sql_files = Vec::new();
    
    for entry in WalkDir::new(sql_dir) {
        let entry = entry?;
        let path = entry.path();
        
        if path.is_file() && path.extension().map_or(false, |ext| ext == "sql") {
            sql_files.push(path.to_string_lossy().to_string());
        }
    }
    
    // 按文件名排序
    sql_files.sort();
    
    Ok(sql_files)
}

/// 解析SQL文件信息
async fn parse_sql_file(sql_file: &str) -> Result<GenerationInfo> {
    let filename = Path::new(sql_file)
        .file_stem()
        .unwrap()
        .to_string_lossy();
    
    // 使用正则表达式提取世代信息
    let generation_regex = Regex::new(r"generation-(\d+)-(.+)")?;
    
    if let Some(captures) = generation_regex.captures(&filename) {
        let generation_number: u32 = captures[1].parse()?;
        let generation_name = captures[2].to_string();
        
        Ok(GenerationInfo {
            number: generation_number,
            name: generation_name,
            filename: filename.to_string(),
        })
    } else {
        Err(anyhow::anyhow!("无法解析文件名: {}", filename))
    }
}

/// 生成YAML文件名
fn generate_yaml_filename(sql_file: &str) -> String {
    let filename = Path::new(sql_file)
        .file_stem()
        .unwrap()
        .to_string_lossy();
    
    format!("{}.yaml", filename)
}

/// 生成主配置文件
async fn generate_master_config(output_dir: &str, generations: &[GenerationInfo]) -> Result<()> {
    info!("生成主配置文件");
    
    let master_config_path = Path::new(output_dir).join("genealogy-master.yaml");
    
    // TODO: 生成主配置文件内容
    println!("   📄 生成主配置: {}", master_config_path.display());
    
    Ok(())
}

#[derive(Debug)]
struct GenerationInfo {
    number: u32,
    name: String,
    filename: String,
}
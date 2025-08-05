use anyhow::Result;
use std::path::Path;
use tracing::{info, error, warn};
use walkdir::WalkDir;

/// 处理数据验证
pub async fn handle_validate(path: &str) -> Result<()> {
    info!("开始数据验证: {}", path);
    
    let target_path = Path::new(path);
    
    if !target_path.exists() {
        error!("路径不存在: {}", path);
        return Err(anyhow::anyhow!("路径不存在: {}", path));
    }
    
    if target_path.is_file() {
        validate_single_file(target_path).await
    } else {
        validate_directory(target_path).await
    }
}

async fn validate_single_file(file_path: &Path) -> Result<()> {
    info!("验证单个文件: {}", file_path.display());
    
    let extension = file_path.extension()
        .and_then(|ext| ext.to_str())
        .unwrap_or("");
    
    match extension.to_lowercase().as_str() {
        "yaml" | "yml" => validate_yaml_file(file_path).await,
        "sql" => validate_sql_file(file_path).await,
        "txt" => validate_text_file(file_path).await,
        _ => {
            warn!("未知文件类型: {}", extension);
            Ok(())
        }
    }
}

async fn validate_directory(dir_path: &Path) -> Result<()> {
    info!("验证目录: {}", dir_path.display());
    
    let mut yaml_files = 0;
    let mut sql_files = 0;
    let mut text_files = 0;
    let mut errors = 0;
    
    for entry in WalkDir::new(dir_path) {
        let entry = entry?;
        let path = entry.path();
        
        if path.is_file() {
            let extension = path.extension()
                .and_then(|ext| ext.to_str())
                .unwrap_or("");
            
            match extension.to_lowercase().as_str() {
                "yaml" | "yml" => {
                    yaml_files += 1;
                    if let Err(_) = validate_yaml_file(path).await {
                        errors += 1;
                    }
                }
                "sql" => {
                    sql_files += 1;
                    if let Err(_) = validate_sql_file(path).await {
                        errors += 1;
                    }
                }
                "txt" => {
                    text_files += 1;
                    if let Err(_) = validate_text_file(path).await {
                        errors += 1;
                    }
                }
                _ => {}
            }
        }
    }
    
    println!("📊 验证统计:");
    println!("   YAML文件: {}", yaml_files);
    println!("   SQL文件: {}", sql_files);
    println!("   文本文件: {}", text_files);
    
    if errors > 0 {
        println!("❌ 发现 {} 个错误", errors);
        return Err(anyhow::anyhow!("验证失败，发现 {} 个错误", errors));
    } else {
        println!("✅ 所有文件验证通过");
    }
    
    Ok(())
}

async fn validate_yaml_file(file_path: &Path) -> Result<()> {
    let content = std::fs::read_to_string(file_path)?;
    
    // 基本YAML语法验证
    match serde_yaml::from_str::<serde_yaml::Value>(&content) {
        Ok(_) => {
            info!("✅ YAML文件有效: {}", file_path.display());
            Ok(())
        }
        Err(e) => {
            error!("❌ YAML文件无效: {} - {}", file_path.display(), e);
            Err(anyhow::anyhow!("YAML语法错误: {}", e))
        }
    }
}

async fn validate_sql_file(file_path: &Path) -> Result<()> {
    let content = std::fs::read_to_string(file_path)?;
    
    // 基本SQL语法检查
    if content.trim().is_empty() {
        warn!("⚠️  SQL文件为空: {}", file_path.display());
        return Ok(());
    }
    
    // 检查是否包含基本的INSERT语句
    if !content.contains("INSERT INTO") {
        warn!("⚠️  SQL文件不包含INSERT语句: {}", file_path.display());
    }
    
    info!("✅ SQL文件基本有效: {}", file_path.display());
    Ok(())
}

async fn validate_text_file(file_path: &Path) -> Result<()> {
    let content = std::fs::read_to_string(file_path)?;
    
    if content.trim().is_empty() {
        warn!("⚠️  文本文件为空: {}", file_path.display());
        return Ok(());
    }
    
    info!("✅ 文本文件有效: {}", file_path.display());
    Ok(())
}
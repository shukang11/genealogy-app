//! 文件列表命令模块
//! 
//! 负责列出工作区中的文件和目录

use anyhow::Result;
use console::style;
use std::path::PathBuf;
use tracing::{debug, info};

/// 列出文件和目录
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// - `directory`: 可选的子目录名称
/// 
/// # 功能
/// - 列出指定目录或工作区根目录的内容
/// - 显示文件类型图标
/// - 按类型分组显示
/// 
/// # 返回
/// - `Ok(())`: 列出成功
/// - `Err`: 列出过程中出错
pub async fn handle_list(workspace: &PathBuf, directory: Option<String>) -> Result<()> {
    let target_dir = if let Some(dir) = directory {
        workspace.join(dir)
    } else {
        workspace.clone()
    };
    
    info!("列出目录内容: {}", target_dir.display());
    println!("{}", style(format!("📂 {} 内容", target_dir.display())).bold().blue());
    
    if !target_dir.exists() {
        println!("  {}", style("❌ 目录不存在").red());
        return Ok(());
    }
    
    let entries = list_directory_contents(&target_dir)?;
    
    if entries.is_empty() {
        println!("  {}", style("📭 目录为空").dim());
        return Ok(());
    }
    
    // 按类型分组显示
    display_grouped_entries(&entries);
    
    Ok(())
}

/// 目录条目信息
#[derive(Debug, Clone)]
pub struct DirectoryEntry {
    pub name: String,
    pub path: PathBuf,
    pub is_directory: bool,
    pub file_size: Option<u64>,
    pub file_extension: Option<String>,
    pub modified_time: Option<std::time::SystemTime>,
}

/// 列出目录内容
/// 
/// # 参数
/// - `directory`: 目录路径
/// 
/// # 返回
/// 返回目录条目列表
pub fn list_directory_contents(directory: &PathBuf) -> Result<Vec<DirectoryEntry>> {
    let mut entries = Vec::new();
    
    for entry in std::fs::read_dir(directory)? {
        let entry = entry?;
        let metadata = entry.metadata()?;
        let file_name = entry.file_name().to_string_lossy().to_string();
        let path = entry.path();
        
        let file_extension = if metadata.is_file() {
            path.extension().and_then(|ext| ext.to_str()).map(|s| s.to_lowercase())
        } else {
            None
        };
        
        entries.push(DirectoryEntry {
            name: file_name,
            path,
            is_directory: metadata.is_dir(),
            file_size: if metadata.is_file() { Some(metadata.len()) } else { None },
            file_extension,
            modified_time: metadata.modified().ok(),
        });
    }
    
    // 按名称排序，目录在前
    entries.sort_by(|a, b| {
        match (a.is_directory, b.is_directory) {
            (true, false) => std::cmp::Ordering::Less,
            (false, true) => std::cmp::Ordering::Greater,
            _ => a.name.cmp(&b.name),
        }
    });
    
    debug!("列出 {} 个条目", entries.len());
    Ok(entries)
}

/// 按类型分组显示条目
fn display_grouped_entries(entries: &[DirectoryEntry]) {
    let mut directories = Vec::new();
    let mut sql_files = Vec::new();
    let mut image_files = Vec::new();
    let mut text_files = Vec::new();
    let mut config_files = Vec::new();
    let mut other_files = Vec::new();
    
    // 分类条目
    for entry in entries {
        if entry.is_directory {
            directories.push(entry);
        } else {
            match entry.file_extension.as_deref() {
                Some("sql") => sql_files.push(entry),
                Some("jpg") | Some("jpeg") | Some("png") | Some("gif") | Some("webp") => image_files.push(entry),
                Some("txt") | Some("md") => text_files.push(entry),
                Some("yaml") | Some("yml") | Some("json") | Some("toml") => config_files.push(entry),
                _ => other_files.push(entry),
            }
        }
    }
    
    // 显示目录
    if !directories.is_empty() {
        println!("  {} 目录 ({} 个):", style("📁").bold(), directories.len());
        for entry in directories {
            println!("    {} {}", style("📁").blue(), entry.name);
        }
        println!();
    }
    
    // 显示 SQL 文件
    if !sql_files.is_empty() {
        println!("  {} SQL 文件 ({} 个):", style("🗃️").bold(), sql_files.len());
        for entry in sql_files {
            let size_text = format_file_size(entry.file_size.unwrap_or(0));
            println!("    {} {} {}", style("📄").green(), entry.name, style(size_text).dim());
        }
        println!();
    }
    
    // 显示图片文件
    if !image_files.is_empty() {
        println!("  {} 图片文件 ({} 个):", style("🖼️").bold(), image_files.len());
        for entry in image_files {
            let size_text = format_file_size(entry.file_size.unwrap_or(0));
            println!("    {} {} {}", style("🖼️").yellow(), entry.name, style(size_text).dim());
        }
        println!();
    }
    
    // 显示文本文件
    if !text_files.is_empty() {
        println!("  {} 文本文件 ({} 个):", style("📝").bold(), text_files.len());
        for entry in text_files {
            let size_text = format_file_size(entry.file_size.unwrap_or(0));
            println!("    {} {} {}", style("📝").cyan(), entry.name, style(size_text).dim());
        }
        println!();
    }
    
    // 显示配置文件
    if !config_files.is_empty() {
        println!("  {} 配置文件 ({} 个):", style("⚙️").bold(), config_files.len());
        for entry in config_files {
            let size_text = format_file_size(entry.file_size.unwrap_or(0));
            println!("    {} {} {}", style("⚙️").magenta(), entry.name, style(size_text).dim());
        }
        println!();
    }
    
    // 显示其他文件
    if !other_files.is_empty() {
        println!("  {} 其他文件 ({} 个):", style("📄").bold(), other_files.len());
        for entry in other_files {
            let size_text = format_file_size(entry.file_size.unwrap_or(0));
            println!("    {} {} {}", style("📄").white(), entry.name, style(size_text).dim());
        }
    }
}

/// 格式化文件大小
fn format_file_size(size: u64) -> String {
    const UNITS: &[&str] = &["B", "KB", "MB", "GB"];
    let mut size = size as f64;
    let mut unit_index = 0;
    
    while size >= 1024.0 && unit_index < UNITS.len() - 1 {
        size /= 1024.0;
        unit_index += 1;
    }
    
    if unit_index == 0 {
        format!("{}B", size as u64)
    } else {
        format!("{:.1}{}", size, UNITS[unit_index])
    }
}

/// 列出特定类型的文件
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// - `file_type`: 文件类型（sql, image, text, config）
/// 
/// # 返回
/// 返回指定类型的文件列表
pub async fn list_files_by_type(workspace: &PathBuf, file_type: &str) -> Result<Vec<DirectoryEntry>> {
    let mut all_files = Vec::new();
    
    // 根据文件类型确定搜索目录
    let search_dirs = match file_type {
        "sql" => vec!["structured-sql"],
        "image" => vec!["inputs"],
        "text" => vec!["text-conversion"],
        "config" => vec!["genealogy-config"],
        _ => return Err(anyhow::anyhow!("不支持的文件类型: {}", file_type)),
    };
    
    for dir_name in search_dirs {
        let dir_path = workspace.join(dir_name);
        if dir_path.exists() {
            let entries = list_directory_contents(&dir_path)?;
            all_files.extend(entries.into_iter().filter(|entry| !entry.is_directory));
        }
    }
    
    Ok(all_files)
}

/// 搜索文件
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// - `pattern`: 搜索模式
/// - `recursive`: 是否递归搜索
/// 
/// # 返回
/// 返回匹配的文件列表
pub async fn search_files(workspace: &PathBuf, pattern: &str, recursive: bool) -> Result<Vec<DirectoryEntry>> {
    use walkdir::WalkDir;
    
    let mut matching_files = Vec::new();
    
    let walker = if recursive {
        WalkDir::new(workspace)
    } else {
        WalkDir::new(workspace).max_depth(1)
    };
    
    for entry in walker {
        let entry = entry?;
        
        if entry.file_type().is_file() {
            let file_name = entry.file_name().to_string_lossy();
            
            if file_name.contains(pattern) {
                let metadata = entry.metadata()?;
                let path = entry.path().to_path_buf();
                
                let file_extension = path.extension()
                    .and_then(|ext| ext.to_str())
                    .map(|s| s.to_lowercase());
                
                matching_files.push(DirectoryEntry {
                    name: file_name.to_string(),
                    path,
                    is_directory: false,
                    file_size: Some(metadata.len()),
                    file_extension,
                    modified_time: metadata.modified().ok(),
                });
            }
        }
    }
    
    // 按名称排序
    matching_files.sort_by(|a, b| a.name.cmp(&b.name));
    
    Ok(matching_files)
}
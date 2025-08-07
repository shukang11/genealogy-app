//! 数据导入命令模块
//! 
//! 负责从 structured-sql 目录导入族谱数据到数据库

use anyhow::Result;
use console::style;
use rusqlite::Connection;
use std::path::PathBuf;
use tracing::{debug, info, warn};
use walkdir::WalkDir;

use super::init::is_database_initialized;

/// 导入 SQL 数据文件
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// - `pattern`: 可选的文件名模式匹配
/// 
/// # 功能
/// - 检查数据库是否已初始化
/// - 扫描 structured-sql 目录中的 SQL 文件
/// - 按文件名排序确保正确的导入顺序
/// - 逐个执行 SQL 文件
/// - 显示导入进度和结果
/// 
/// # 返回
/// - `Ok(())`: 导入成功
/// - `Err`: 导入失败，包含错误信息
pub async fn handle_import(workspace: &PathBuf, pattern: Option<String>) -> Result<()> {
    info!("开始导入SQL数据，模式: {:?}", pattern);
    println!("{}", style("📥 导入SQL数据").bold().blue());
    
    // 检查数据库是否已初始化
    if !is_database_initialized(workspace)? {
        println!("  {}", style("❌ 数据库文件不存在，请先运行 'genealogy init'").red());
        return Ok(());
    }
    
    let sql_dir = workspace.join("structured-sql");
    if !sql_dir.exists() {
        println!("  {}", style("❌ 未找到 structured-sql 目录").red());
        return Ok(());
    }
    
    // 扫描和过滤SQL文件
    let sql_files = scan_sql_files(&sql_dir, pattern.as_deref())?;
    
    if sql_files.is_empty() {
        let msg = if let Some(pattern) = pattern {
            format!("未找到匹配 '{}' 的SQL文件", pattern)
        } else {
            "未找到SQL文件".to_string()
        };
        println!("  {}", style(format!("⚠️  {}", msg)).yellow());
        return Ok(());
    }
    
    println!("  找到 {} 个SQL文件:", sql_files.len());
    for (file_name, _) in &sql_files {
        println!("    {} {}", style("•").green(), file_name);
    }
    
    // 执行导入
    let imported_count = import_sql_files(workspace, sql_files).await?;
    
    println!("  {}", style(format!("✅ 数据导入完成！成功导入 {} 个文件", imported_count)).green());
    Ok(())
}

/// 扫描 SQL 文件
/// 
/// # 参数
/// - `sql_dir`: SQL 文件目录
/// - `pattern`: 可选的文件名模式匹配
/// 
/// # 返回
/// 返回 (文件名, 文件路径) 的元组向量，按文件名排序
fn scan_sql_files(sql_dir: &PathBuf, pattern: Option<&str>) -> Result<Vec<(String, PathBuf)>> {
    let mut sql_files = Vec::new();
    
    for entry in WalkDir::new(sql_dir) {
        let entry = entry?;
        
        if let Some(ext) = entry.path().extension() {
            if ext == "sql" {
                let file_name = entry.file_name().to_string_lossy();
                
                // 应用模式过滤
                let should_include = if let Some(pattern) = pattern {
                    file_name.contains(pattern)
                } else {
                    true
                };
                
                if should_include {
                    sql_files.push((file_name.to_string(), entry.path().to_path_buf()));
                }
            }
        }
    }
    
    // 按文件名排序（确保按世代顺序导入）
    sql_files.sort_by(|a, b| a.0.cmp(&b.0));
    
    debug!("扫描到 {} 个SQL文件", sql_files.len());
    Ok(sql_files)
}

/// 执行 SQL 文件导入
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// - `sql_files`: 要导入的SQL文件列表
/// 
/// # 返回
/// 成功导入的文件数量
async fn import_sql_files(workspace: &PathBuf, sql_files: Vec<(String, PathBuf)>) -> Result<usize> {
    let db_path = workspace.join("genealogy.db");
    let connection = Connection::open(&db_path)?;
    
    let mut imported_count = 0;
    
    for (file_name, file_path) in sql_files {
        println!("  {} 正在导入: {}", style("🔄").dim(), file_name);
        
        match import_single_file(&connection, &file_path).await {
            Ok(_) => {
                println!("    {} 导入成功", style("✅").green());
                imported_count += 1;
            }
            Err(e) => {
                println!("    {} 导入失败: {}", style("❌").red(), e);
                warn!("导入文件失败: {} - {}", file_name, e);
            }
        }
    }
    
    Ok(imported_count)
}

/// 导入单个 SQL 文件
/// 
/// # 参数
/// - `connection`: 数据库连接
/// - `file_path`: SQL 文件路径
async fn import_single_file(connection: &Connection, file_path: &PathBuf) -> Result<()> {
    let sql_content = std::fs::read_to_string(file_path)?;
    
    debug!("读取SQL文件: {}，大小: {} 字节", file_path.display(), sql_content.len());
    
    // 使用事务确保原子性
    let tx = connection.unchecked_transaction()?;
    
    match tx.execute_batch(&sql_content) {
        Ok(_) => {
            tx.commit()?;
            debug!("成功导入SQL文件: {}", file_path.display());
            Ok(())
        }
        Err(e) => {
            tx.rollback()?;
            Err(anyhow::anyhow!("执行SQL失败: {}", e))
        }
    }
}

/// 导入特定世代的数据
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// - `generation`: 世代编号（如 1, 2, 3）
/// 
/// # 示例
/// ```rust
/// import_generation(&workspace, 1).await?; // 导入第一世
/// ```
pub async fn import_generation(workspace: &PathBuf, generation: u32) -> Result<()> {
    let pattern = format!("generation-{:02}", generation);
    handle_import(workspace, Some(pattern)).await
}

/// 导入指定范围的世代数据
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// - `start_gen`: 起始世代
/// - `end_gen`: 结束世代
/// 
/// # 示例
/// ```rust
/// import_generation_range(&workspace, 1, 5).await?; // 导入1-5世
/// ```
pub async fn import_generation_range(workspace: &PathBuf, start_gen: u32, end_gen: u32) -> Result<()> {
    for gen in start_gen..=end_gen {
        println!("导入第{}世数据...", gen);
        import_generation(workspace, gen).await?;
    }
    Ok(())
}

/// 获取可用的 SQL 文件列表
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// 
/// # 返回
/// 返回所有可用的 SQL 文件名列表
pub fn list_available_sql_files(workspace: &PathBuf) -> Result<Vec<String>> {
    let sql_dir = workspace.join("structured-sql");
    if !sql_dir.exists() {
        return Ok(Vec::new());
    }
    
    let sql_files = scan_sql_files(&sql_dir, None)?;
    Ok(sql_files.into_iter().map(|(name, _)| name).collect())
}

/// 检查 SQL 文件的有效性
/// 
/// # 参数
/// - `file_path`: SQL 文件路径
/// 
/// # 返回
/// - `Ok(true)`: 文件有效
/// - `Ok(false)`: 文件无效
/// - `Err`: 检查过程中出错
pub fn validate_sql_file(file_path: &PathBuf) -> Result<bool> {
    let content = std::fs::read_to_string(file_path)?;
    
    // 基本检查：文件不为空，包含SQL关键字
    if content.trim().is_empty() {
        return Ok(false);
    }
    
    let sql_keywords = ["INSERT", "UPDATE", "CREATE", "SELECT"];
    let has_sql = sql_keywords.iter().any(|&keyword| content.to_uppercase().contains(keyword));
    
    Ok(has_sql)
}
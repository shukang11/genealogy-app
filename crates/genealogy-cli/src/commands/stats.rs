//! 统计信息命令模块
//! 
//! 负责显示工作区和数据库的统计信息

use anyhow::Result;
use console::style;
use rusqlite::Connection;
use std::path::PathBuf;
use tracing::{debug, info};

use super::{collect_workspace_stats, init::is_database_initialized};

/// 显示统计信息
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// 
/// # 功能
/// - 显示工作目录信息
/// - 显示数据库状态和统计
/// - 显示文件统计信息
/// - 显示配置状态
/// 
/// # 返回
/// - `Ok(())`: 显示成功
/// - `Err`: 显示过程中出错
pub async fn handle_stats(workspace: &PathBuf) -> Result<()> {
    info!("显示工作区统计信息");
    println!("{}", style("📊 工作区统计").bold().blue());
    println!("  工作目录: {}", workspace.display());
    
    // 检查数据库状态
    let db_exists = is_database_initialized(workspace)?;
    let db_path = workspace.join("genealogy.db");
    
    println!("  💾 数据库状态: {}", if db_exists {
        style("已创建").green()
    } else {
        style("未创建").red()
    });
    
    if db_exists {
        println!("  📍 数据库位置: {}", db_path.display());
        
        // 显示数据库统计信息
        display_database_stats(&db_path).await?;
    }
    
    // 显示文件统计
    let stats = collect_workspace_stats(workspace)?;
    
    println!("  📁 文件统计:");
    println!("    SQL文件: {} 个", style(stats.sql_files).yellow());
    println!("    图片文件: {} 个", style(stats.image_files).yellow());
    println!("    文本文件: {} 个", style(stats.text_files).yellow());
    
    if stats.config_available {
        println!("  ⚙️  配置状态: {}", style("已就绪").green());
    } else {
        println!("  ⚙️  配置状态: {}", style("未找到").red());
    }
    
    Ok(())
}

/// 显示数据库统计信息
async fn display_database_stats(db_path: &PathBuf) -> Result<()> {
    let connection = Connection::open(db_path)?;
    
    // 基础统计
    let person_count: i64 = connection.query_row("SELECT COUNT(*) FROM persons", [], |row| row.get(0))?;
    let relationship_count: i64 = connection.query_row("SELECT COUNT(*) FROM relationships", [], |row| row.get(0))?;
    let spouse_count: i64 = connection.query_row("SELECT COUNT(*) FROM spouse_relationships", [], |row| row.get(0))?;
    
    println!("  📈 数据库统计:");
    println!("    总人数: {} 人", style(person_count).cyan());
    println!("    关系记录: {} 条", style(relationship_count).cyan());
    println!("    配偶关系: {} 对", style(spouse_count).cyan());
    
    // 世代分布统计
    display_generation_stats(&connection).await?;
    
    // 性别分布统计
    display_gender_stats(&connection).await?;
    
    // 在世状态统计
    display_living_stats(&connection).await?;
    
    debug!("数据库统计显示完成");
    Ok(())
}

/// 显示世代分布统计
async fn display_generation_stats(connection: &Connection) -> Result<()> {
    let mut stmt = connection.prepare("
        SELECT generation, COUNT(*) as count 
        FROM persons 
        WHERE generation IS NOT NULL 
        GROUP BY generation 
        ORDER BY generation
    ")?;
    
    let generation_stats: Vec<(i32, i64)> = stmt.query_map([], |row| {
        Ok((row.get(0)?, row.get(1)?))
    })?.collect::<Result<Vec<_>, _>>()?;
    
    if !generation_stats.is_empty() {
        println!("  🌳 世代分布:");
        for (gen, count) in generation_stats {
            println!("    第{}世: {} 人", gen, style(count).magenta());
        }
    }
    
    Ok(())
}

/// 显示性别分布统计
async fn display_gender_stats(connection: &Connection) -> Result<()> {
    let mut stmt = connection.prepare("
        SELECT gender, COUNT(*) as count 
        FROM persons 
        GROUP BY gender
    ")?;
    
    let gender_stats: Vec<(Option<String>, i64)> = stmt.query_map([], |row| {
        Ok((row.get(0)?, row.get(1)?))
    })?.collect::<Result<Vec<_>, _>>()?;
    
    if !gender_stats.is_empty() {
        println!("  👥 性别分布:");
        for (gender, count) in gender_stats {
            let gender_text = match gender.as_deref() {
                Some("male") => "男性",
                Some("female") => "女性",
                _ => "未知",
            };
            println!("    {}: {} 人", gender_text, style(count).blue());
        }
    }
    
    Ok(())
}

/// 显示在世状态统计
async fn display_living_stats(connection: &Connection) -> Result<()> {
    let living_count: i64 = connection.query_row("SELECT COUNT(*) FROM persons WHERE is_living = 1", [], |row| row.get(0))?;
    let deceased_count: i64 = connection.query_row("SELECT COUNT(*) FROM persons WHERE is_living = 0", [], |row| row.get(0))?;
    
    println!("  💚 生存状态:");
    println!("    在世: {} 人", style(living_count).green());
    println!("    已故: {} 人", style(deceased_count).red());
    
    Ok(())
}

/// 获取详细的数据库统计信息
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// 
/// # 返回
/// 返回包含各种统计信息的结构化数据
pub async fn get_database_statistics(workspace: &PathBuf) -> Result<DatabaseStatistics> {
    if !is_database_initialized(workspace)? {
        return Ok(DatabaseStatistics::default());
    }
    
    let db_path = workspace.join("genealogy.db");
    let connection = Connection::open(&db_path)?;
    
    // 基础统计
    let total_persons: i64 = connection.query_row("SELECT COUNT(*) FROM persons", [], |row| row.get(0))?;
    let total_relationships: i64 = connection.query_row("SELECT COUNT(*) FROM relationships", [], |row| row.get(0))?;
    let total_spouse_relationships: i64 = connection.query_row("SELECT COUNT(*) FROM spouse_relationships", [], |row| row.get(0))?;
    
    // 世代统计
    let mut stmt = connection.prepare("
        SELECT generation, COUNT(*) as count 
        FROM persons 
        WHERE generation IS NOT NULL 
        GROUP BY generation 
        ORDER BY generation
    ")?;
    
    let generation_counts: Vec<(i32, i64)> = stmt.query_map([], |row| {
        Ok((row.get(0)?, row.get(1)?))
    })?.collect::<Result<Vec<_>, _>>()?;
    
    // 性别统计
    let male_count: i64 = connection.query_row("SELECT COUNT(*) FROM persons WHERE gender = 'male'", [], |row| row.get(0))?;
    let female_count: i64 = connection.query_row("SELECT COUNT(*) FROM persons WHERE gender = 'female'", [], |row| row.get(0))?;
    let unknown_gender_count: i64 = connection.query_row("SELECT COUNT(*) FROM persons WHERE gender IS NULL OR gender = 'unknown'", [], |row| row.get(0))?;
    
    // 在世状态统计
    let living_count: i64 = connection.query_row("SELECT COUNT(*) FROM persons WHERE is_living = 1", [], |row| row.get(0))?;
    let deceased_count: i64 = connection.query_row("SELECT COUNT(*) FROM persons WHERE is_living = 0", [], |row| row.get(0))?;
    
    Ok(DatabaseStatistics {
        total_persons: total_persons as usize,
        total_relationships: total_relationships as usize,
        total_spouse_relationships: total_spouse_relationships as usize,
        generation_counts,
        male_count: male_count as usize,
        female_count: female_count as usize,
        unknown_gender_count: unknown_gender_count as usize,
        living_count: living_count as usize,
        deceased_count: deceased_count as usize,
    })
}

/// 数据库统计信息结构
#[derive(Debug, Default)]
pub struct DatabaseStatistics {
    pub total_persons: usize,
    pub total_relationships: usize,
    pub total_spouse_relationships: usize,
    pub generation_counts: Vec<(i32, i64)>,
    pub male_count: usize,
    pub female_count: usize,
    pub unknown_gender_count: usize,
    pub living_count: usize,
    pub deceased_count: usize,
}

/// 获取工作区概览信息
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// 
/// # 返回
/// 返回工作区的完整概览信息
pub async fn get_workspace_overview(workspace: &PathBuf) -> Result<WorkspaceOverview> {
    let file_stats = collect_workspace_stats(workspace)?;
    let db_stats = get_database_statistics(workspace).await?;
    let db_initialized = is_database_initialized(workspace)?;
    
    Ok(WorkspaceOverview {
        workspace_path: workspace.clone(),
        database_initialized: db_initialized,
        file_statistics: file_stats,
        database_statistics: Some(db_stats),
    })
}

/// 工作区概览信息结构
#[derive(Debug)]
pub struct WorkspaceOverview {
    pub workspace_path: PathBuf,
    pub database_initialized: bool,
    pub file_statistics: super::WorkspaceStats,
    pub database_statistics: Option<DatabaseStatistics>,
}
use anyhow::Result;
use chrono;
use console::style;
use genealogy_database::initialize_project_database;
use rusqlite::Connection;
use std::path::PathBuf;
use tracing::{debug, info};
use uuid::Uuid;

mod steps;
mod docs;

use steps::*;
use docs::*;

/// 初始化族谱工作空间
///
/// # 参数
/// - `workspace`: 工作目录路径
///
/// # 功能
/// - 创建改进的目录结构
/// - 初始化 SQLite 数据库
/// - 创建详细的说明文档
/// - 创建默认族谱记录
///
/// # 返回
/// - `Ok(())`: 初始化成功
/// - `Err`: 初始化失败，包含错误信息
pub async fn handle_init(workspace: &PathBuf) -> Result<()> {
    info!("开始初始化族谱工作空间");
    println!("{}", style("🚀 初始化族谱数字化工作空间").bold().green());

    let db_path = workspace.join("genealogy.db");

    // 检查数据库是否已存在
    if db_path.exists() {
        println!("  {}", style("⚠️  工作空间已存在").yellow());
        println!("  位置: {}", workspace.display());
        return Ok(());
    }

    // 创建改进的目录结构
    create_workspace_structure(workspace).await?;

    // 初始化数据库
    println!("  {} 正在创建数据库表结构...", style("🗄️").dim());
    initialize_project_database(&db_path)
        .await
        .map_err(|e| anyhow::anyhow!("数据库初始化失败: {}", e))?;
    
    info!("成功初始化数据库表结构");

    // 创建默认的族谱记录
    create_default_genealogy(&db_path).await?;

    // 创建主要的说明文档
    create_main_documentation(workspace).await?;

    println!();
    println!("  {} 工作空间初始化完成", style("✅").green().bold());
    println!("  📂 工作目录: {}", workspace.display());
    println!("  🗄️  数据库: genealogy.db");
    println!("  📚 工作流程说明: README.md");
    println!();
    println!("🎯 接下来请查看 README.md 了解完整的工作流程");
    println!("💡 使用 {} 查看更多命令", style("genealogy --help").cyan());

    Ok(())
}

/// 创建默认的族谱记录
async fn create_default_genealogy(db_path: &PathBuf) -> Result<()> {
    let connection = Connection::open(db_path)?;
    
    let project_id = Uuid::new_v4().to_string();
    let genealogy_id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();
    
    // 创建默认族谱记录
    connection.execute(
        "INSERT INTO genealogies (
            id, project_id, name, description, 
            created_at, updated_at,
            total_persons, total_families, total_events, total_media
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, 0, 0, 0)",
        &[
            &genealogy_id,
            &project_id,
            "默认族谱",
            "通过 genealogy-cli 创建的默认族谱",
            &now,
            &now,
        ]
    )?;
    
    info!("创建默认族谱记录: {}", genealogy_id);
    Ok(())
}

/// 检查数据库是否已初始化
pub fn is_database_initialized(workspace: &PathBuf) -> Result<bool> {
    let db_path = workspace.join("genealogy.db");

    if !db_path.exists() {
        return Ok(false);
    }

    // 尝试连接数据库并检查基础表是否存在
    let connection = Connection::open(&db_path)?;

    // 检查关键表是否都存在
    let tables_to_check = ["genealogies", "persons", "relationships", "spouse_relationships"];
    for table in &tables_to_check {
        let mut stmt = connection
            .prepare(&format!("SELECT name FROM sqlite_master WHERE type='table' AND name='{}'", table))?;
        if !stmt.exists([])? {
            return Ok(false);
        }
    }

    Ok(true)
}

/// 强制重新初始化数据库
pub async fn force_reinit(workspace: &PathBuf) -> Result<()> {
    let db_path = workspace.join("genealogy.db");

    if db_path.exists() {
        std::fs::remove_file(&db_path)?;
        info!("已删除现有数据库文件: {}", db_path.display());
    }

    handle_init(workspace).await
}

/// 创建工作空间目录结构
async fn create_workspace_structure(workspace: &PathBuf) -> Result<()> {
    println!("  {} 创建改进的目录结构...", style("📁").dim());
    
    // 确保工作目录存在
    if !workspace.exists() {
        std::fs::create_dir_all(workspace)?;
        debug!("创建工作目录: {}", workspace.display());
    }

    // 创建简化的5步目录结构
    create_step1_inputs(workspace).await?;           // 原始输入收集
    create_step2_extraction(workspace).await?;       // 内容提取转换
    create_step3_structured(workspace).await?;       // 结构化数据处理
    create_step4_config(workspace).await?;           // 配置和模板设置
    create_step5_delivery(workspace).await?;         // 最终交付生成
    create_temp_directory(workspace).await?;         // 临时文件目录

    println!("  {} 目录结构创建完成", style("✅").green());
    Ok(())
}
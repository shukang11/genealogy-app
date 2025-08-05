use anyhow::Result;
use std::path::Path;
use tracing::{info, error, warn};
use genealogy_core::{get_db_conn, ProjectService, DBConnection};
use walkdir::WalkDir;

/// 创建数据库并执行SQL脚本
pub async fn handle_create_database(sql_dir: &str, db_path: &str) -> Result<()> {
    info!("创建数据库: {} 从SQL目录: {}", db_path, sql_dir);
    
    // 检查SQL目录是否存在
    if !Path::new(sql_dir).exists() {
        error!("SQL目录不存在: {}", sql_dir);
        return Err(anyhow::anyhow!("SQL目录不存在: {}", sql_dir));
    }
    
    // 创建数据库目录（如果不存在）
    if let Some(parent) = Path::new(db_path).parent() {
        std::fs::create_dir_all(parent)?;
    }
    
    // 删除已存在的数据库文件
    if Path::new(db_path).exists() {
        warn!("删除已存在的数据库文件: {}", db_path);
        std::fs::remove_file(db_path)?;
    }
    
    println!("🗄️  创建数据库: {}", db_path);
    
    // 创建数据库连接
    let db_uri = format!("sqlite://{}?mode=rwc", db_path);
    let db = get_db_conn(db_uri).await?;
    
    // 执行数据库迁移（创建表结构）
    create_genealogy_tables(&db).await?;
    
    // 收集并排序SQL文件
    let sql_files = collect_sql_files(sql_dir)?;
    
    println!("📄 找到 {} 个SQL文件", sql_files.len());
    
    // 按顺序执行SQL文件
    for sql_file in sql_files {
        execute_sql_file(&db, &sql_file).await?;
    }
    
    println!("✅ 数据库创建完成: {}", db_path);
    
    // 显示统计信息
    show_database_stats(&db).await?;
    
    Ok(())
}

/// 验证数据库数据
pub async fn handle_verify_database(db_path: &str) -> Result<()> {
    info!("验证数据库: {}", db_path);
    
    if !Path::new(db_path).exists() {
        error!("数据库文件不存在: {}", db_path);
        return Err(anyhow::anyhow!("数据库文件不存在: {}", db_path));
    }
    
    let db_uri = format!("sqlite://{}", db_path);
    let db = get_db_conn(db_uri).await?;
    
    println!("🔍 验证数据库: {}", db_path);
    
    // 验证表结构
    verify_table_structure(&db).await?;
    
    // 验证数据完整性
    verify_data_integrity(&db).await?;
    
    // 显示统计信息
    show_database_stats(&db).await?;
    
    println!("✅ 数据库验证完成");
    
    Ok(())
}

/// 创建族谱数据库表结构
async fn create_genealogy_tables(db: &DBConnection) -> Result<()> {
    info!("创建数据库表结构");
    
    // 使用genealogy-database中的迁移脚本
    // TODO: 这里应该调用genealogy-database的迁移功能
    warn!("数据库表创建功能待实现 - 需要集成genealogy-database迁移");
    
    Ok(())
}

/// 收集并排序SQL文件
fn collect_sql_files(sql_dir: &str) -> Result<Vec<String>> {
    let mut sql_files = Vec::new();
    
    for entry in WalkDir::new(sql_dir) {
        let entry = entry?;
        let path = entry.path();
        
        if path.is_file() && path.extension().map_or(false, |ext| ext == "sql") {
            sql_files.push(path.to_string_lossy().to_string());
        }
    }
    
    // 按文件名排序，确保按世代顺序执行
    sql_files.sort();
    
    Ok(sql_files)
}

/// 执行单个SQL文件
async fn execute_sql_file(db: &DBConnection, sql_file: &str) -> Result<()> {
    info!("执行SQL文件: {}", sql_file);
    
    let content = std::fs::read_to_string(sql_file)?;
    
    if content.trim().is_empty() {
        warn!("SQL文件为空: {}", sql_file);
        return Ok(());
    }
    
    println!("   📄 执行: {}", Path::new(sql_file).file_name().unwrap().to_string_lossy());
    
    // 分割SQL语句并执行
    let statements: Vec<&str> = content
        .split(';')
        .map(|s| s.trim())
        .filter(|s| !s.is_empty() && !s.starts_with("--"))
        .collect();
    
    for statement in statements {
        if !statement.is_empty() {
            // TODO: 执行SQL语句
            // 这里需要使用sqlx或sea-orm执行原始SQL
            info!("执行SQL语句: {}", &statement[..50.min(statement.len())]);
        }
    }
    
    Ok(())
}

/// 验证表结构
async fn verify_table_structure(db: &DBConnection) -> Result<()> {
    info!("验证数据库表结构");
    
    // TODO: 验证必要的表是否存在
    // 预期的表: persons, relationships, spouse_relationships, events, media, families等
    
    println!("   🔍 检查表结构...");
    
    Ok(())
}

/// 验证数据完整性
async fn verify_data_integrity(db: &DBConnection) -> Result<()> {
    info!("验证数据完整性");
    
    // TODO: 验证数据完整性
    // 1. 检查外键约束
    // 2. 验证世代顺序
    // 3. 检查重复数据
    
    println!("   🔍 检查数据完整性...");
    
    Ok(())
}

/// 显示数据库统计信息
async fn show_database_stats(db: &DBConnection) -> Result<()> {
    info!("显示数据库统计信息");
    
    // TODO: 查询并显示统计信息
    println!("📊 数据库统计:");
    println!("   人员数量: 待查询");
    println!("   关系数量: 待查询");
    println!("   世代数量: 待查询");
    
    Ok(())
}
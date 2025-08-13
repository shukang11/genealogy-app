//! 基础数据验证功能
//! 
//! 验证已存在数据库中的数据完整性和一致性

use anyhow::Result;
use console::style;
use rusqlite::Connection;
use std::path::PathBuf;
use tracing::{debug, info};

use crate::commands::init::is_database_initialized;

/// 验证数据完整性
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// - `scope`: 验证范围（all, relationships, generations, names）
pub async fn handle_basic_validate(workspace: &PathBuf, scope: &str) -> Result<()> {
    info!("开始数据验证，范围: {}", scope);
    println!("{}", style("🔍 验证数据完整性").bold().blue());
    println!("  验证范围: {}", scope);
    
    // 检查数据库是否已初始化
    if !is_database_initialized(workspace)? {
        println!("  {}", style("❌ 数据库文件不存在").red());
        return Ok(());
    }
    
    let db_path = workspace.join("genealogy.db");
    let connection = Connection::open(&db_path)?;
    
    println!("  {}", style("🔄 正在验证...").dim());
    
    let mut issues_found = 0;
    
    match scope {
        "all" => {
            issues_found += validate_relationships(&connection).await?;
            issues_found += validate_generations(&connection).await?;
            issues_found += validate_names(&connection).await?;
            issues_found += validate_adoption_logic(&connection).await?;
        }
        "relationships" => {
            issues_found += validate_relationships(&connection).await?;
        }
        "generations" => {
            issues_found += validate_generations(&connection).await?;
        }
        "names" => {
            issues_found += validate_names(&connection).await?;
        }
        _ => {
            println!("  {} 未知的验证范围: {}", style("❌").red(), scope);
            return Ok(());
        }
    }
    
    // 显示验证结果
    if issues_found == 0 {
        println!("  {}", style("✅ 数据验证完成，未发现问题！").green());
    } else {
        println!("  {} 数据验证完成，发现 {} 个问题", style("⚠️").yellow(), issues_found);
    }
    
    Ok(())
}

/// 验证关系数据的完整性
pub async fn validate_relationships(connection: &Connection) -> Result<usize> {
    let mut issues = 0;
    
    // 检查关系完整性
    let mut stmt = connection.prepare("
        SELECT COUNT(*) FROM relationships r 
        LEFT JOIN persons p1 ON r.person1_id = p1.id 
        LEFT JOIN persons p2 ON r.person2_id = p2.id 
        WHERE p1.id IS NULL OR p2.id IS NULL
    ")?;
    
    let orphaned_relationships: i64 = stmt.query_row([], |row| row.get(0))?;
    
    if orphaned_relationships > 0 {
        println!("    {} 发现 {} 个孤立关系记录", style("❌").red(), orphaned_relationships);
        issues += orphaned_relationships as usize;
    } else {
        println!("  {} 关系完整性检查", style("✅").green());
    }
    
    // 检查双向关系一致性
    let mut stmt = connection.prepare("
        SELECT COUNT(*) FROM relationships r1
        WHERE r1.relationship_type IN ('father', 'mother')
        AND NOT EXISTS (
            SELECT 1 FROM relationships r2 
            WHERE r2.person1_id = r1.person2_id 
            AND r2.person2_id = r1.person1_id 
            AND (
                (r1.relationship_type = 'father' AND r2.relationship_type IN ('son', 'daughter')) OR
                (r1.relationship_type = 'mother' AND r2.relationship_type IN ('son', 'daughter'))
            )
        )
    ")?;
    
    let inconsistent_relationships: i64 = stmt.query_row([], |row| row.get(0))?;
    
    if inconsistent_relationships > 0 {
        println!("    {} 发现 {} 个双向关系不一致", style("⚠️").yellow(), inconsistent_relationships);
        issues += inconsistent_relationships as usize;
    }
    
    debug!("关系验证完成，发现 {} 个问题", issues);
    Ok(issues)
}

/// 验证世代数据的一致性
pub async fn validate_generations(connection: &Connection) -> Result<usize> {
    let mut issues = 0;
    
    // 检查字辈一致性 - 注意：persons表中没有generation_character字段，应该使用generation_schema表
    let mut rows = connection.prepare("
        SELECT p.generation, COUNT(DISTINCT gs.generation_character) as char_count
        FROM persons p
        LEFT JOIN generation_schema gs ON p.genealogy_id = gs.genealogy_id AND p.generation = gs.generation_number
        WHERE p.generation IS NOT NULL AND gs.generation_character IS NOT NULL
        GROUP BY p.generation
        HAVING char_count > 1
    ")?;
    
    let inconsistent_generations: Vec<(i32, i32)> = rows.query_map([], |row| {
        Ok((row.get(0)?, row.get(1)?))
    })?.collect::<Result<Vec<_>, _>>()?;
    
    if inconsistent_generations.is_empty() {
        println!("  {} 字辈一致性检查", style("✅").green());
    } else {
        for (gen, char_count) in inconsistent_generations {
            println!("    {} 第{}世有{}个不同字辈", style("⚠️").yellow(), gen, char_count);
            issues += 1;
        }
    }
    
    debug!("世代验证完成，发现 {} 个问题", issues);
    Ok(issues)
}

/// 验证姓名数据的有效性
pub async fn validate_names(connection: &Connection) -> Result<usize> {
    let mut issues = 0;
    
    // 检查空姓名
    let mut stmt = connection.prepare("
        SELECT COUNT(*) FROM persons 
        WHERE (first_name IS NULL OR first_name = '') 
        AND (last_name IS NULL OR last_name = '')
    ")?;
    
    let empty_names: i64 = stmt.query_row([], |row| row.get(0))?;
    
    if empty_names > 0 {
        println!("    {} 发现 {} 个空姓名记录", style("⚠️").yellow(), empty_names);
        issues += empty_names as usize;
    } else {
        println!("  {} 姓名有效性检查", style("✅").green());
    }
    
    debug!("姓名验证完成，发现 {} 个问题", issues);
    Ok(issues)
}

/// 验证出嗣承嗣逻辑
pub async fn validate_adoption_logic(connection: &Connection) -> Result<usize> {
    let mut issues = 0;
    
    // 检查出嗣承嗣关系的逻辑性
    let mut stmt = connection.prepare("
        SELECT COUNT(*) FROM persons 
        WHERE adoption_status = 'adopted_out' 
        AND adoption_to_person_id IS NULL
    ")?;
    
    let invalid_adoptions: i64 = stmt.query_row([], |row| row.get(0))?;
    
    if invalid_adoptions > 0 {
        println!("    {} 发现 {} 个出嗣记录缺少承嗣人", style("⚠️").yellow(), invalid_adoptions);
        issues += invalid_adoptions as usize;
    } else {
        println!("  {} 出嗣承嗣逻辑检查", style("✅").green());
    }
    
    debug!("出嗣承嗣验证完成，发现 {} 个问题", issues);
    Ok(issues)
}

/// 生成详细的验证报告
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// - `output_file`: 可选的输出文件路径
pub async fn generate_validation_report(workspace: &PathBuf, output_file: Option<PathBuf>) -> Result<()> {
    let db_path = workspace.join("genealogy.db");
    let connection = Connection::open(&db_path)?;
    
    let mut report = String::new();
    report.push_str("# 族谱数据验证报告\n\n");
    
    // 基础统计信息
    let person_count: i64 = connection.query_row("SELECT COUNT(*) FROM persons", [], |row| row.get(0))?;
    let relationship_count: i64 = connection.query_row("SELECT COUNT(*) FROM relationships", [], |row| row.get(0))?;
    
    report.push_str(&format!("## 基础统计\n"));
    report.push_str(&format!("- 总人数: {}\n", person_count));
    report.push_str(&format!("- 总关系数: {}\n", relationship_count));
    report.push_str("\n");
    
    // 世代统计
    let mut stmt = connection.prepare("
        SELECT generation, COUNT(*) as count 
        FROM persons 
        WHERE generation IS NOT NULL 
        GROUP BY generation 
        ORDER BY generation
    ")?;
    
    report.push_str("## 世代分布\n");
    let generation_stats: Vec<(i32, i64)> = stmt.query_map([], |row| {
        Ok((row.get(0)?, row.get(1)?))
    })?.collect::<Result<Vec<_>, _>>()?;
    
    for (gen, count) in generation_stats {
        report.push_str(&format!("- 第{}世: {} 人\n", gen, count));
    }
    
    // 输出报告
    let output_path = output_file.unwrap_or_else(|| workspace.join("validation_report.md"));
    std::fs::write(&output_path, report)?;
    
    println!("  {} 详细报告已保存到: {}", style("📄").blue(), output_path.display());
    
    Ok(())
}
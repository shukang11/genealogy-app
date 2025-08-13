//! SQL文件导入验证功能
//! 
//! 负责验证SQL文件的正确性并执行事务性导入

use anyhow::{Result, anyhow};
use console::style;
use rusqlite::Connection;
use std::path::PathBuf;
use std::fs;
use tracing::{debug, info};

use crate::commands::init::is_database_initialized;
use super::schema_validation::validate_schema_compliance;
use super::business_validation::validate_business_rules;

/// SQL导入验证选项
#[derive(Debug, Clone)]
pub struct ImportValidationOptions {
    pub sql_dir: PathBuf,
    pub dry_run: bool,
    pub verbose: bool,
}

/// SQL文件信息
#[derive(Debug, Clone)]
pub struct SqlFileInfo {
    pub path: PathBuf,
    pub generation: i32,
    pub content: String,
    pub dependencies: Vec<String>, // 依赖的person_id列表
}

/// 验证结果
#[derive(Debug)]
pub struct ValidationResult {
    pub total_files: usize,
    pub passed_files: usize,
    pub failed_files: usize,
    pub total_issues: usize,
    pub issues: Vec<ValidationIssue>,
}

/// 验证问题
#[derive(Debug)]
pub struct ValidationIssue {
    pub file_path: Option<PathBuf>,
    pub line_number: Option<usize>,
    pub issue_type: IssueType,
    pub message: String,
    pub severity: IssueSeverity,
}

#[derive(Debug)]
pub enum IssueType {
    SyntaxError,
    SchemaViolation,
    BusinessRuleViolation,
    ReferenceError,
    DataInconsistency,
}

#[derive(Debug)]
pub enum IssueSeverity {
    Error,
    Warning,
    Info,
}

/// 处理SQL导入验证
pub async fn handle_validate_import(
    workspace: &PathBuf, 
    options: ImportValidationOptions
) -> Result<()> {
    info!("开始SQL导入验证");
    println!("{}", style("🔍 验证SQL文件导入").bold().blue());
    
    // 检查SQL目录是否存在
    if !options.sql_dir.exists() {
        println!("  {} SQL目录不存在: {}", style("❌").red(), options.sql_dir.display());
        return Err(anyhow!("SQL目录不存在"));
    }

    println!("  SQL目录: {}", options.sql_dir.display());
    println!("  模式: {}", if options.dry_run { "验证模式（内存数据库）" } else { "导入模式" });
    
    // 阶段1: 收集和解析SQL文件
    println!("\n{}", style("📂 阶段1: 收集SQL文件").bold().yellow());
    let sql_files = collect_sql_files(&options.sql_dir)?;
    println!("  找到 {} 个SQL文件", sql_files.len());
    
    // 阶段2: 内存数据库验证（真实执行）
    println!("\n{}", style("🔍 阶段2: 内存数据库验证").bold().yellow());
    let validation_result = validate_with_memory_database(&sql_files)?;
    
    // 阶段3: 依赖关系排序
    println!("\n{}", style("📊 阶段3: 依赖关系分析").bold().yellow());
    let sorted_files = sort_files_by_dependencies(&sql_files)?;
    println!("  文件排序完成，导入顺序:");
    for (i, file) in sorted_files.iter().enumerate() {
        println!("    {}. {}", i+1, file.path.file_name().unwrap().to_string_lossy());
    }
    
    // 统计结果
    let errors = validation_result.issues.iter().filter(|i| matches!(i.severity, IssueSeverity::Error)).count();
    let warnings = validation_result.issues.iter().filter(|i| matches!(i.severity, IssueSeverity::Warning)).count();
    
    // 显示验证结果
    println!("\n{}", style("📋 验证结果摘要").bold().blue());
    println!("  总文件数: {}", validation_result.total_files);
    println!("  通过验证: {}", style(validation_result.passed_files.to_string()).green());
    println!("  验证失败: {}", if validation_result.failed_files > 0 { 
        style(validation_result.failed_files.to_string()).red() 
    } else { 
        style(validation_result.failed_files.to_string()).green() 
    });
    println!("  错误: {}", if errors > 0 { style(errors.to_string()).red() } else { style("0".to_string()).green() });
    println!("  警告: {}", if warnings > 0 { style(warnings.to_string()).yellow() } else { style("0".to_string()).green() });
    
    // 显示详细问题
    if !validation_result.issues.is_empty() && options.verbose {
        println!("\n{}", style("⚠️  详细问题列表").bold().yellow());
        for (i, issue) in validation_result.issues.iter().enumerate() {
            let severity_icon = match issue.severity {
                IssueSeverity::Error => style("❌").red(),
                IssueSeverity::Warning => style("⚠️").yellow(),
                IssueSeverity::Info => style("ℹ️").blue(),
            };
            
            println!("  {}. {} {}", i+1, severity_icon, issue.message);
            if let Some(file_path) = &issue.file_path {
                println!("     文件: {}", file_path.file_name().unwrap().to_string_lossy());
            }
        }
    }
    
    // 阶段4: 执行实际导入（如果不是dry_run且没有错误）
    if !options.dry_run && errors == 0 {
        // 检查数据库是否已初始化
        if !is_database_initialized(workspace)? {
            println!("  {} 数据库文件不存在，需要先初始化", style("❌").red());
            return Err(anyhow!("数据库未初始化"));
        }
        
        println!("\n{}", style("💾 阶段4: 执行数据导入").bold().green());
        execute_import(workspace, &sorted_files).await?;
        println!("  {} 数据导入完成！", style("✅").green());
    } else if errors > 0 {
        println!("\n  {} 发现错误，跳过导入阶段", style("❌").red());
        return Err(anyhow!("验证失败，发现 {} 个错误", errors));
    } else {
        println!("\n  {} 验证完成（内存数据库验证，未执行导入）", style("✅").green());
    }
    
    Ok(())
}

/// 收集SQL文件
fn collect_sql_files(sql_dir: &PathBuf) -> Result<Vec<SqlFileInfo>> {
    let mut sql_files = Vec::new();
    
    for entry in fs::read_dir(sql_dir)? {
        let entry = entry?;
        let path = entry.path();
        
        if path.extension().and_then(|s| s.to_str()) == Some("sql") {
            let content = fs::read_to_string(&path)?;
            
            // 从文件名提取世代信息
            let filename = path.file_name().unwrap().to_string_lossy();
            let generation = extract_generation_from_filename(&filename)?;
            
            // 解析依赖关系
            let dependencies = extract_dependencies(&content);
            
            sql_files.push(SqlFileInfo {
                path,
                generation,
                content,
                dependencies,
            });
        }
    }
    
    // 按世代排序
    sql_files.sort_by_key(|f| f.generation);
    
    Ok(sql_files)
}

/// 从文件名提取世代信息
fn extract_generation_from_filename(filename: &str) -> Result<i32> {
    // 匹配 generation-XX-*.sql 格式
    if let Some(caps) = regex::Regex::new(r"generation-(\d+)-")?
        .captures(filename) {
        if let Some(gen_match) = caps.get(1) {
            return Ok(gen_match.as_str().parse()?);
        }
    }
    
    Err(anyhow!("无法从文件名提取世代信息: {}", filename))
}

/// 提取SQL中的依赖关系
fn extract_dependencies(content: &str) -> Vec<String> {
    let mut dependencies = Vec::new();
    
    // 简单的正则匹配，寻找引用的person_id
    // 这里可以根据实际需要扩展更复杂的依赖分析
    for line in content.lines() {
        if line.contains("adoption_from_person_id") || line.contains("adoption_to_person_id") {
            // 提取UUID
            if let Some(caps) = regex::Regex::new(r"'([0-9a-f-]+)'").unwrap().captures(line) {
                if let Some(uuid_match) = caps.get(1) {
                    dependencies.push(uuid_match.as_str().to_string());
                }
            }
        }
    }
    
    dependencies
}

/// 按依赖关系排序文件
fn sort_files_by_dependencies(sql_files: &[SqlFileInfo]) -> Result<Vec<SqlFileInfo>> {
    // 简单实现：按世代排序（已经在collect时排序了）
    // 更复杂的依赖分析可以后续实现
    Ok(sql_files.to_vec())
}

/// 执行导入
async fn execute_import(workspace: &PathBuf, sql_files: &[SqlFileInfo]) -> Result<()> {
    let db_path = workspace.join("genealogy.db");
    let connection = Connection::open(&db_path)?;
    
    // 开始事务
    let transaction = connection.unchecked_transaction()?;
    
    for sql_file in sql_files {
        println!("  导入: {}", sql_file.path.file_name().unwrap().to_string_lossy());
        
        // 执行SQL
        match transaction.execute_batch(&sql_file.content) {
            Ok(_) => {
                debug!("成功执行SQL文件: {:?}", sql_file.path);
            }
            Err(e) => {
                // 回滚事务
                drop(transaction);
                return Err(anyhow!("执行SQL失败: {} - {}", sql_file.path.display(), e));
            }
        }
    }
    
    // 提交事务
    transaction.commit()?;
    
    Ok(())
}

/// 内存数据库验证 - 真实执行SQL进行验证
fn validate_with_memory_database(sql_files: &[SqlFileInfo]) -> Result<ValidationResult> {
    println!("  创建内存数据库和表结构...");
    
    // 创建内存数据库
    let conn = Connection::open(":memory:")?;
    
    // 应用数据库schema
    apply_database_schema(&conn)?;
    
    let mut validation_result = ValidationResult {
        total_files: sql_files.len(),
        passed_files: 0,
        failed_files: 0,
        total_issues: 0,
        issues: Vec::new(),
    };
    
    // 按顺序执行每个SQL文件
    for sql_file in sql_files {
        println!("  验证: {}", sql_file.path.file_name().unwrap().to_string_lossy());
        
        match execute_sql_in_memory_transaction(&conn, &sql_file.content) {
            Ok(_) => {
                // SQL执行成功，进行数据完整性检查
                if let Err(e) = validate_data_integrity_in_memory(&conn, sql_file) {
                    validation_result.issues.push(ValidationIssue {
                        file_path: Some(sql_file.path.clone()),
                        line_number: None,
                        issue_type: IssueType::DataInconsistency,
                        message: format!("数据完整性检查失败: {}", e),
                        severity: IssueSeverity::Warning,
                    });
                }
                validation_result.passed_files += 1;
            }
            Err(e) => {
                validation_result.issues.push(ValidationIssue {
                    file_path: Some(sql_file.path.clone()),
                    line_number: None,
                    issue_type: IssueType::SyntaxError,
                    message: format!("SQL执行失败: {}", e),
                    severity: IssueSeverity::Error,
                });
                validation_result.failed_files += 1;
            }
        }
    }
    
    // 全局一致性检查
    if let Err(e) = validate_global_consistency_in_memory(&conn) {
        validation_result.issues.push(ValidationIssue {
            file_path: None,
            line_number: None,
            issue_type: IssueType::BusinessRuleViolation,
            message: format!("全局一致性检查失败: {}", e),
            severity: IssueSeverity::Error,
        });
    }
    
    validation_result.total_issues = validation_result.issues.len();
    
    println!("  内存数据库验证完成");
    
    Ok(validation_result)
}

/// 应用数据库schema到内存数据库
fn apply_database_schema(conn: &Connection) -> Result<()> {
    // 从嵌入的schema文件读取DDL
    let schema_sql = include_str!("../../../../genealogy-database/src/migrations/V1__initial.sql");
    
    // 执行schema创建
    conn.execute_batch(schema_sql)
        .map_err(|e| anyhow!("创建数据库schema失败: {}", e))?;
    
    // 创建必要的genealogy记录用于外键约束
    conn.execute(
        "INSERT INTO genealogies (
            id, project_id, name, description, root_person_id, thumbnail, 
            last_opened_at, created_at, updated_at, total_persons, 
            total_families, total_events, total_media
        ) VALUES (
            '550e8400-e29b-41d4-a716-446655440000', 
            'test-project-id', 
            '测试族谱', 
            '用于验证的测试族谱', 
            NULL, 
            NULL, 
            NULL, 
            datetime('now'), 
            datetime('now'), 
            0, 0, 0, 0
        )",
        []
    ).map_err(|e| anyhow!("创建测试genealogy记录失败: {}", e))?;
    
    Ok(())
}

/// 在内存数据库中执行SQL（带事务）
fn execute_sql_in_memory_transaction(conn: &Connection, sql_content: &str) -> Result<()> {
    let tx = conn.unchecked_transaction()?;
    
    match tx.execute_batch(sql_content) {
        Ok(_) => {
            tx.commit()?;
            Ok(())
        }
        Err(e) => {
            // 事务自动回滚
            Err(anyhow!("SQL执行错误: {}", e))
        }
    }
}

/// 验证单个文件的数据完整性
fn validate_data_integrity_in_memory(conn: &Connection, sql_file: &SqlFileInfo) -> Result<()> {
    // 检查必要字段是否为空
    let empty_names: i64 = conn.query_row(
        "SELECT COUNT(*) FROM persons WHERE first_name IS NULL OR first_name = ''",
        [],
        |row| row.get(0)
    )?;
    
    if empty_names > 0 {
        return Err(anyhow!("发现 {} 个姓名为空的人员记录", empty_names));
    }
    
    // 检查世代编号是否合理
    let invalid_generations: i64 = conn.query_row(
        "SELECT COUNT(*) FROM persons WHERE generation < 1 OR generation > 50",
        [],
        |row| row.get(0)
    )?;
    
    if invalid_generations > 0 {
        return Err(anyhow!("发现 {} 个世代编号异常的记录", invalid_generations));
    }
    
    Ok(())
}

/// 验证全局数据一致性
fn validate_global_consistency_in_memory(conn: &Connection) -> Result<()> {
    // 检查外键引用完整性（spouse_relationships中的person引用）
    let broken_spouse_refs: i64 = conn.query_row(
        "SELECT COUNT(*) FROM spouse_relationships sr 
         WHERE NOT EXISTS (SELECT 1 FROM persons p WHERE p.id = sr.husband_id)
            OR NOT EXISTS (SELECT 1 FROM persons p WHERE p.id = sr.wife_id)",
        [],
        |row| row.get(0)
    )?;
    
    if broken_spouse_refs > 0 {
        return Err(anyhow!("发现 {} 个配偶关系引用了不存在的人员", broken_spouse_refs));
    }
    
    // 检查世代schema的一致性
    let inconsistent_generations: i64 = conn.query_row(
        "SELECT COUNT(*) FROM persons p
         WHERE NOT EXISTS (
             SELECT 1 FROM generation_schema gs 
             WHERE gs.generation_number = p.generation 
             AND gs.genealogy_id = p.genealogy_id
         )",
        [],
        |row| row.get(0)
    )?;
    
    if inconsistent_generations > 0 {
        return Err(anyhow!("发现 {} 个人员的世代信息与世代schema不一致", inconsistent_generations));
    }
    
    Ok(())
}
//! 数据导出命令模块
//! 
//! 负责将数据库中的族谱数据导出为各种格式

use anyhow::Result;
use console::style;
use rusqlite::Connection;
use serde_json::{json, Value};
use std::path::PathBuf;
use tracing::{debug, info};

use super::init::is_database_initialized;

/// 导出数据
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// - `format`: 导出格式（yaml, json, sql）
/// - `output`: 可选的输出文件路径
/// 
/// # 功能
/// - 检查数据库是否已初始化
/// - 根据格式执行不同的导出逻辑
/// - 生成指定格式的输出文件
/// 
/// # 返回
/// - `Ok(())`: 导出成功
/// - `Err`: 导出失败，包含错误信息
pub async fn handle_export(workspace: &PathBuf, format: &str, output: Option<PathBuf>) -> Result<()> {
    info!("开始导出数据，格式: {}", format);
    println!("{}", style("📤 导出数据").bold().blue());
    
    // 检查数据库是否已初始化
    if !is_database_initialized(workspace)? {
        println!("  {}", style("❌ 数据库文件不存在").red());
        return Ok(());
    }
    
    let output_file = if let Some(output) = output {
        output
    } else {
        workspace.join(format!("export.{}", format))
    };
    
    println!("  导出格式: {}", format);
    println!("  输出文件: {}", output_file.display());
    
    println!("  {}", style("🔄 正在导出...").dim());
    
    match format {
        "yaml" => export_to_yaml(workspace, &output_file).await?,
        "json" => export_to_json(workspace, &output_file).await?,
        "sql" => export_to_sql(workspace, &output_file).await?,
        _ => {
            println!("  {} 不支持的导出格式: {}", style("❌").red(), format);
            return Ok(());
        }
    }
    
    println!("  {}", style("✅ 数据导出完成！").green());
    Ok(())
}

/// 导出为 YAML 格式
async fn export_to_yaml(workspace: &PathBuf, output_file: &PathBuf) -> Result<()> {
    let data = extract_genealogy_data(workspace).await?;
    
    // 转换为 YAML 格式
    let yaml_content = serde_yaml::to_string(&data)?;
    std::fs::write(output_file, yaml_content)?;
    
    debug!("成功导出YAML格式: {}", output_file.display());
    Ok(())
}

/// 导出为 JSON 格式
async fn export_to_json(workspace: &PathBuf, output_file: &PathBuf) -> Result<()> {
    let data = extract_genealogy_data(workspace).await?;
    
    // 转换为格式化的 JSON
    let json_content = serde_json::to_string_pretty(&data)?;
    std::fs::write(output_file, json_content)?;
    
    debug!("成功导出JSON格式: {}", output_file.display());
    Ok(())
}

/// 导出为 SQL 格式
async fn export_to_sql(workspace: &PathBuf, output_file: &PathBuf) -> Result<()> {
    let db_path = workspace.join("genealogy.db");
    let connection = Connection::open(&db_path)?;
    
    let mut sql_content = String::new();
    
    // 导出表结构
    sql_content.push_str("-- 族谱数据库导出文件\n");
    sql_content.push_str("-- 生成时间: ");
    sql_content.push_str(&chrono::Utc::now().format("%Y-%m-%d %H:%M:%S UTC").to_string());
    sql_content.push_str("\n\n");
    
    // 导出数据
    export_table_data(&connection, "persons", &mut sql_content)?;
    export_table_data(&connection, "relationships", &mut sql_content)?;
    export_table_data(&connection, "spouse_relationships", &mut sql_content)?;
    export_table_data(&connection, "generation_schema", &mut sql_content)?;
    
    std::fs::write(output_file, sql_content)?;
    
    debug!("成功导出SQL格式: {}", output_file.display());
    Ok(())
}

/// 提取族谱数据为结构化格式
async fn extract_genealogy_data(workspace: &PathBuf) -> Result<Value> {
    let db_path = workspace.join("genealogy.db");
    let connection = Connection::open(&db_path)?;
    
    // 提取人员数据
    let persons = extract_persons(&connection)?;
    
    // 提取关系数据
    let relationships = extract_relationships(&connection)?;
    
    // 提取配偶关系数据
    let spouse_relationships = extract_spouse_relationships(&connection)?;
    
    // 提取世代架构数据
    let generation_schema = extract_generation_schema(&connection)?;
    
    // 组装完整数据结构
    let data = json!({
        "metadata": {
            "export_time": chrono::Utc::now().format("%Y-%m-%d %H:%M:%S UTC").to_string(),
            "version": "1.0",
            "description": "族谱数据导出"
        },
        "statistics": {
            "total_persons": persons.len(),
            "total_relationships": relationships.len(),
            "total_spouse_relationships": spouse_relationships.len(),
            "generations_count": generation_schema.len()
        },
        "data": {
            "persons": persons,
            "relationships": relationships,
            "spouse_relationships": spouse_relationships,
            "generation_schema": generation_schema
        }
    });
    
    Ok(data)
}

/// 提取人员数据
fn extract_persons(connection: &Connection) -> Result<Vec<Value>> {
    let mut stmt = connection.prepare("
        SELECT id, genealogy_id, first_name, last_name, middle_name, gender,
               birth_date, death_date, birth_place, death_place, occupation,
               biography, avatar, is_living, privacy, courtesy_name, aliases,
               generation, generation_method, generation_notes, birth_year_text,
               death_year_text, birth_order, birth_order_text, adoption_status,
               adoption_from_person_id, adoption_to_person_id, adoption_notes,
               residence, married_out_to, created_at, updated_at
        FROM persons
        ORDER BY generation, birth_order
    ")?;
    
    let person_iter = stmt.query_map([], |row| {
        Ok(json!({
            "id": row.get::<_, String>(0)?,
            "genealogy_id": row.get::<_, Option<String>>(1)?,
            "first_name": row.get::<_, String>(2)?,
            "last_name": row.get::<_, String>(3)?,
            "middle_name": row.get::<_, Option<String>>(4)?,
            "gender": row.get::<_, Option<String>>(5)?,
            "birth_date": row.get::<_, Option<String>>(6)?,
            "death_date": row.get::<_, Option<String>>(7)?,
            "birth_place": row.get::<_, Option<String>>(8)?,
            "death_place": row.get::<_, Option<String>>(9)?,
            "occupation": row.get::<_, Option<String>>(10)?,
            "biography": row.get::<_, Option<String>>(11)?,
            "avatar": row.get::<_, Option<String>>(12)?,
            "is_living": row.get::<_, bool>(13)?,
            "privacy": row.get::<_, String>(14)?,
            "courtesy_name": row.get::<_, Option<String>>(15)?,
            "aliases": row.get::<_, Option<String>>(16)?,
            "generation": row.get::<_, Option<i32>>(17)?,
            "generation_method": row.get::<_, Option<String>>(18)?,
            "generation_notes": row.get::<_, Option<String>>(19)?,
            "birth_year_text": row.get::<_, Option<String>>(20)?,
            "death_year_text": row.get::<_, Option<String>>(21)?,
            "birth_order": row.get::<_, Option<i32>>(22)?,
            "birth_order_text": row.get::<_, Option<String>>(23)?,
            "adoption_status": row.get::<_, String>(24)?,
            "adoption_from_person_id": row.get::<_, Option<String>>(25)?,
            "adoption_to_person_id": row.get::<_, Option<String>>(26)?,
            "adoption_notes": row.get::<_, Option<String>>(27)?,
            "residence": row.get::<_, Option<String>>(28)?,
            "married_out_to": row.get::<_, Option<String>>(29)?,
            "created_at": row.get::<_, String>(30)?,
            "updated_at": row.get::<_, String>(31)?
        }))
    })?;
    
    let persons: Result<Vec<Value>, _> = person_iter.collect();
    Ok(persons?)
}

/// 提取关系数据
fn extract_relationships(connection: &Connection) -> Result<Vec<Value>> {
    let mut stmt = connection.prepare("
        SELECT id, genealogy_id, person1_id, person2_id, relationship_type,
               start_date, end_date, notes, created_at, updated_at
        FROM relationships
        ORDER BY created_at
    ")?;
    
    let relationship_iter = stmt.query_map([], |row| {
        Ok(json!({
            "id": row.get::<_, String>(0)?,
            "genealogy_id": row.get::<_, String>(1)?,
            "person1_id": row.get::<_, String>(2)?,
            "person2_id": row.get::<_, String>(3)?,
            "relationship_type": row.get::<_, String>(4)?,
            "start_date": row.get::<_, Option<String>>(5)?,
            "end_date": row.get::<_, Option<String>>(6)?,
            "notes": row.get::<_, Option<String>>(7)?,
            "created_at": row.get::<_, String>(8)?,
            "updated_at": row.get::<_, String>(9)?
        }))
    })?;
    
    let relationships: Result<Vec<Value>, _> = relationship_iter.collect();
    Ok(relationships?)
}

/// 提取配偶关系数据
fn extract_spouse_relationships(connection: &Connection) -> Result<Vec<Value>> {
    let mut stmt = connection.prepare("
        SELECT id, genealogy_id, husband_id, wife_id, marriage_order, marriage_type,
               marriage_date, marriage_date_text, divorce_date, death_end_date,
               notes, created_at, updated_at
        FROM spouse_relationships
        ORDER BY created_at
    ")?;
    
    let spouse_iter = stmt.query_map([], |row| {
        Ok(json!({
            "id": row.get::<_, String>(0)?,
            "genealogy_id": row.get::<_, String>(1)?,
            "husband_id": row.get::<_, String>(2)?,
            "wife_id": row.get::<_, String>(3)?,
            "marriage_order": row.get::<_, i32>(4)?,
            "marriage_type": row.get::<_, String>(5)?,
            "marriage_date": row.get::<_, Option<String>>(6)?,
            "marriage_date_text": row.get::<_, Option<String>>(7)?,
            "divorce_date": row.get::<_, Option<String>>(8)?,
            "death_end_date": row.get::<_, Option<String>>(9)?,
            "notes": row.get::<_, Option<String>>(10)?,
            "created_at": row.get::<_, String>(11)?,
            "updated_at": row.get::<_, String>(12)?
        }))
    })?;
    
    let spouse_relationships: Result<Vec<Value>, _> = spouse_iter.collect();
    Ok(spouse_relationships?)
}

/// 提取世代架构数据
fn extract_generation_schema(connection: &Connection) -> Result<Vec<Value>> {
    let mut stmt = connection.prepare("
        SELECT id, genealogy_id, generation_number, generation_character,
               generation_name, notes, created_at
        FROM generation_schema
        ORDER BY generation_number
    ")?;
    
    let generation_iter = stmt.query_map([], |row| {
        Ok(json!({
            "id": row.get::<_, String>(0)?,
            "genealogy_id": row.get::<_, String>(1)?,
            "generation_number": row.get::<_, i32>(2)?,
            "generation_character": row.get::<_, Option<String>>(3)?,
            "generation_name": row.get::<_, String>(4)?,
            "notes": row.get::<_, Option<String>>(5)?,
            "created_at": row.get::<_, String>(6)?
        }))
    })?;
    
    let generation_schema: Result<Vec<Value>, _> = generation_iter.collect();
    Ok(generation_schema?)
}

/// 导出表数据为 SQL INSERT 语句
fn export_table_data(connection: &Connection, table_name: &str, sql_content: &mut String) -> Result<()> {
    sql_content.push_str(&format!("-- 导出表: {}\n", table_name));
    
    // 获取表结构
    let mut stmt = connection.prepare(&format!("PRAGMA table_info({})", table_name))?;
    let columns: Vec<String> = stmt.query_map([], |row| {
        Ok(row.get::<_, String>(1)?) // column name
    })?.collect::<Result<Vec<_>, _>>()?;
    
    // 导出数据
    let mut data_stmt = connection.prepare(&format!("SELECT * FROM {}", table_name))?;
    let rows = data_stmt.query_map([], |row| {
        let mut values = Vec::new();
        for i in 0..columns.len() {
            let value: Option<String> = row.get(i)?;
            values.push(match value {
                Some(v) => format!("'{}'", v.replace("'", "''")),
                None => "NULL".to_string(),
            });
        }
        Ok(values)
    })?;
    
    for row in rows {
        let values = row?;
        sql_content.push_str(&format!(
            "INSERT INTO {} ({}) VALUES ({});\n",
            table_name,
            columns.join(", "),
            values.join(", ")
        ));
    }
    
    sql_content.push_str("\n");
    Ok(())
}

/// 导出特定世代的数据
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// - `generation`: 世代编号
/// - `format`: 导出格式
/// - `output_file`: 输出文件路径
pub async fn export_generation(workspace: &PathBuf, generation: u32, format: &str, output_file: &PathBuf) -> Result<()> {
    let db_path = workspace.join("genealogy.db");
    let connection = Connection::open(&db_path)?;
    
    // 提取特定世代的数据
    let mut stmt = connection.prepare("SELECT * FROM persons WHERE generation = ?1")?;
    let _persons = stmt.query_map([generation], |_row| {
        // 处理人员数据...
        Ok(json!({})) // 简化版本
    })?;
    
    // TODO: 实现具体的世代导出逻辑
    println!("导出第{}世数据到 {} (格式: {})", generation, output_file.display(), format);
    
    Ok(())
}
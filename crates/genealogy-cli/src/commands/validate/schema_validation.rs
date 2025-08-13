//! Schema验证功能
//! 
//! 验证SQL语句是否符合数据库schema定义

use anyhow::{Result, anyhow};
use std::collections::HashSet;

/// 验证SQL内容是否符合数据库schema
pub fn validate_schema_compliance(sql_content: &str) -> Result<()> {
    // 定义预期的表结构和字段
    let expected_tables = get_expected_schema();
    
    // 解析SQL中的INSERT语句
    let insert_statements = parse_insert_statements(sql_content)?;
    
    for statement in insert_statements {
        validate_insert_statement(&statement, &expected_tables)?;
    }
    
    Ok(())
}

/// 验证SQL语法是否正确
pub fn validate_sql_syntax(sql_content: &str) -> Result<()> {
    // 基础语法检查
    if sql_content.trim().is_empty() {
        return Err(anyhow!("SQL内容为空"));
    }
    
    // 检查基本的SQL结构
    let lines: Vec<&str> = sql_content.lines().collect();
    let mut in_insert = false;
    let mut paren_count = 0;
    
    for (line_num, line) in lines.iter().enumerate() {
        let trimmed = line.trim();
        
        // 跳过注释和空行
        if trimmed.starts_with("--") || trimmed.is_empty() {
            continue;
        }
        
        // 检查INSERT语句结构
        if trimmed.starts_with("INSERT INTO") {
            in_insert = true;
            if !trimmed.contains("(") {
                return Err(anyhow!("第{}行: INSERT语句格式错误", line_num + 1));
            }
        }
        
        // 括号匹配检查
        paren_count += trimmed.matches('(').count() as i32;
        paren_count -= trimmed.matches(')').count() as i32;
        
        // 检查VALUES语句
        if in_insert && trimmed.contains("VALUES") {
            if paren_count <= 0 {
                return Err(anyhow!("第{}行: VALUES语句格式错误", line_num + 1));
            }
        }
        
        // 语句结束
        if trimmed.ends_with(';') {
            if paren_count != 0 {
                return Err(anyhow!("第{}行: 括号不匹配", line_num + 1));
            }
            in_insert = false;
            paren_count = 0;
        }
    }
    
    Ok(())
}

/// 获取预期的数据库schema
fn get_expected_schema() -> SchemaDefinition {
    let mut tables = SchemaDefinition::new();
    
    // persons表定义
    let persons_table = TableDefinition {
        name: "persons".to_string(),
        required_fields: vec![
            "id".to_string(),
            "genealogy_id".to_string(),
            "first_name".to_string(),
            "last_name".to_string(),
            "gender".to_string(),
            "created_at".to_string(),
            "updated_at".to_string(),
        ],
        optional_fields: vec![
            "middle_name".to_string(),
            "courtesy_name".to_string(),
            "aliases".to_string(),
            "birth_date".to_string(),
            "death_date".to_string(),
            "birth_year_text".to_string(),
            "death_year_text".to_string(),
            "birth_place".to_string(),
            "death_place".to_string(),
            "residence".to_string(),
            "occupation".to_string(),
            "biography".to_string(),
            "avatar".to_string(),
            "is_living".to_string(),
            "privacy".to_string(),
            "generation".to_string(),
            "generation_method".to_string(),
            "generation_notes".to_string(),
            "birth_order".to_string(),
            "birth_order_text".to_string(),
            "adoption_status".to_string(),
            "adoption_from_person_id".to_string(),
            "adoption_to_person_id".to_string(),
            "adoption_notes".to_string(),
            "married_out_to".to_string(),
        ],
        enum_constraints: vec![
            EnumConstraint {
                field: "gender".to_string(),
                values: vec!["male".to_string(), "female".to_string(), "unknown".to_string()],
            },
            EnumConstraint {
                field: "privacy".to_string(),
                values: vec!["public".to_string(), "family".to_string(), "private".to_string()],
            },
            EnumConstraint {
                field: "adoption_status".to_string(),
                values: vec!["biological".to_string(), "adopted_in".to_string(), "adopted_out".to_string()],
            },
            EnumConstraint {
                field: "generation_method".to_string(),
                values: vec!["auto".to_string(), "manual".to_string(), "paternal".to_string(), "maternal".to_string()],
            },
        ],
    };
    tables.tables.insert("persons".to_string(), persons_table);
    
    // spouse_relationships表定义
    let spouse_relationships_table = TableDefinition {
        name: "spouse_relationships".to_string(),
        required_fields: vec![
            "id".to_string(),
            "genealogy_id".to_string(),
            "husband_id".to_string(),
            "wife_id".to_string(),
            "created_at".to_string(),
            "updated_at".to_string(),
        ],
        optional_fields: vec![
            "marriage_order".to_string(),
            "marriage_type".to_string(),
            "marriage_date".to_string(),
            "marriage_date_text".to_string(),
            "divorce_date".to_string(),
            "death_end_date".to_string(),
            "notes".to_string(),
        ],
        enum_constraints: vec![
            EnumConstraint {
                field: "marriage_type".to_string(),
                values: vec!["primary".to_string(), "secondary".to_string(), "concubine".to_string()],
            },
        ],
    };
    tables.tables.insert("spouse_relationships".to_string(), spouse_relationships_table);
    
    // generation_schema表定义
    let generation_schema_table = TableDefinition {
        name: "generation_schema".to_string(),
        required_fields: vec![
            "id".to_string(),
            "genealogy_id".to_string(),
            "generation_number".to_string(),
            "created_at".to_string(),
        ],
        optional_fields: vec![
            "generation_character".to_string(),
            "generation_name".to_string(),
            "notes".to_string(),
        ],
        enum_constraints: vec![],
    };
    tables.tables.insert("generation_schema".to_string(), generation_schema_table);
    
    tables
}

/// Schema定义结构
#[derive(Debug)]
struct SchemaDefinition {
    tables: std::collections::HashMap<String, TableDefinition>,
}

impl SchemaDefinition {
    fn new() -> Self {
        Self {
            tables: std::collections::HashMap::new(),
        }
    }
}

/// 表定义结构
#[derive(Debug)]
struct TableDefinition {
    name: String,
    required_fields: Vec<String>,
    optional_fields: Vec<String>,
    enum_constraints: Vec<EnumConstraint>,
}

/// 枚举约束定义
#[derive(Debug)]
struct EnumConstraint {
    field: String,
    values: Vec<String>,
}

/// INSERT语句结构
#[derive(Debug)]
struct InsertStatement {
    table_name: String,
    fields: Vec<String>,
    values: Vec<Vec<String>>,
}

/// 解析INSERT语句
fn parse_insert_statements(sql_content: &str) -> Result<Vec<InsertStatement>> {
    let mut statements = Vec::new();
    let lines: Vec<&str> = sql_content.lines().collect();
    let mut current_statement = None;
    let mut collecting_values = false;
    
    for line in lines {
        let trimmed = line.trim();
        
        // 跳过注释和空行
        if trimmed.starts_with("--") || trimmed.is_empty() {
            continue;
        }
        
        // 开始INSERT语句
        if trimmed.starts_with("INSERT INTO") {
            // 解析表名和字段列表
            if let Some(parsed) = parse_insert_header(trimmed)? {
                current_statement = Some(parsed);
                collecting_values = false;
            }
        }
        
        // VALUES部分
        if trimmed.contains("VALUES") {
            collecting_values = true;
            continue;
        }
        
        // 收集值
        if collecting_values && current_statement.is_some() {
            if trimmed.starts_with("(") && trimmed.ends_with("),") || trimmed.ends_with(");") {
                // 解析值行
                let values = parse_value_line(trimmed)?;
                if let Some(ref mut stmt) = current_statement {
                    stmt.values.push(values);
                }
                
                // 语句结束
                if trimmed.ends_with(");") {
                    statements.push(current_statement.take().unwrap());
                    collecting_values = false;
                }
            }
        }
    }
    
    Ok(statements)
}

/// 解析INSERT语句头部
fn parse_insert_header(line: &str) -> Result<Option<InsertStatement>> {
    // 简化实现：正则匹配 INSERT INTO table_name (field1, field2, ...) VALUES
    if let Some(caps) = regex::Regex::new(r"INSERT INTO (\w+) \((.*?)\) VALUES")
        .unwrap()
        .captures(line) {
        
        let table_name = caps.get(1).unwrap().as_str().to_string();
        let fields_str = caps.get(2).unwrap().as_str();
        
        let fields: Vec<String> = fields_str
            .split(',')
            .map(|f| f.trim().to_string())
            .collect();
        
        return Ok(Some(InsertStatement {
            table_name,
            fields,
            values: Vec::new(),
        }));
    }
    
    Ok(None)
}

/// 解析值行
fn parse_value_line(line: &str) -> Result<Vec<String>> {
    // 简化实现：去掉括号，按逗号分割
    let trimmed = line.trim_start_matches('(').trim_end_matches("),").trim_end_matches(");");
    let values: Vec<String> = trimmed
        .split(',')
        .map(|v| v.trim().to_string())
        .collect();
    
    Ok(values)
}

/// 验证单个INSERT语句
fn validate_insert_statement(statement: &InsertStatement, schema: &SchemaDefinition) -> Result<()> {
    // 检查表是否存在
    let table_def = schema.tables.get(&statement.table_name)
        .ok_or_else(|| anyhow!("未知的表名: {}", statement.table_name))?;
    
    // 检查必填字段
    for required_field in &table_def.required_fields {
        if !statement.fields.contains(required_field) {
            return Err(anyhow!("表 {} 缺少必填字段: {}", statement.table_name, required_field));
        }
    }
    
    // 检查字段是否都是有效的
    let all_valid_fields: HashSet<String> = table_def.required_fields.iter()
        .chain(table_def.optional_fields.iter())
        .cloned()
        .collect();
    
    for field in &statement.fields {
        if !all_valid_fields.contains(field) {
            return Err(anyhow!("表 {} 包含无效字段: {}", statement.table_name, field));
        }
    }
    
    // 检查值的数量是否匹配字段数量
    for (row_index, values) in statement.values.iter().enumerate() {
        if values.len() != statement.fields.len() {
            return Err(anyhow!(
                "表 {} 第 {} 行：值的数量({})与字段数量({})不匹配", 
                statement.table_name, 
                row_index + 1,
                values.len(), 
                statement.fields.len()
            ));
        }
    }
    
    // TODO: 检查枚举约束
    
    Ok(())
}
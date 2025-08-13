//! 业务逻辑验证功能
//! 
//! 验证族谱数据的业务逻辑正确性

use anyhow::Result;
use std::collections::{HashMap, HashSet};
use super::import_validation::{SqlFileInfo, ValidationIssue, IssueType, IssueSeverity};

/// 验证业务逻辑规则
pub fn validate_business_rules(sql_files: &[SqlFileInfo]) -> Result<Vec<ValidationIssue>> {
    let mut issues = Vec::new();
    
    // 构建数据映射
    let data_map = build_data_map(sql_files)?;
    
    // 验证世代一致性
    issues.extend(validate_generation_consistency(&data_map, sql_files)?);
    
    // 验证出嗣承嗣逻辑
    issues.extend(validate_adoption_consistency(&data_map, sql_files)?);
    
    // 验证配偶关系
    issues.extend(validate_spouse_relationships(&data_map, sql_files)?);
    
    // 验证性别一致性
    issues.extend(validate_gender_consistency(&data_map, sql_files)?);
    
    Ok(issues)
}

/// 验证跨文件引用关系
pub fn validate_cross_file_references(sql_files: &[SqlFileInfo]) -> Result<Vec<ValidationIssue>> {
    let mut issues = Vec::new();
    let data_map = build_data_map(sql_files)?;
    
    // 检查所有person_id引用是否存在
    for sql_file in sql_files {
        for dependency_id in &sql_file.dependencies {
            if !data_map.persons.contains_key(dependency_id) {
                issues.push(ValidationIssue {
                    file_path: Some(sql_file.path.clone()),
                    line_number: None,
                    issue_type: IssueType::ReferenceError,
                    message: format!("引用的person_id不存在: {}", dependency_id),
                    severity: IssueSeverity::Error,
                });
            }
        }
    }
    
    Ok(issues)
}

/// 数据映射结构
#[derive(Debug)]
struct DataMap {
    persons: HashMap<String, PersonInfo>,
    spouse_relationships: Vec<SpouseRelationshipInfo>,
    generation_schemas: HashMap<i32, GenerationSchemaInfo>,
}

/// 人员信息
#[derive(Debug)]
struct PersonInfo {
    id: String,
    first_name: String,
    gender: String,
    generation: Option<i32>,
    adoption_status: Option<String>,
    adoption_from_person_id: Option<String>,
    adoption_to_person_id: Option<String>,
    file_path: std::path::PathBuf,
}

/// 配偶关系信息
#[derive(Debug)]
struct SpouseRelationshipInfo {
    husband_id: String,
    wife_id: String,
    marriage_type: String,
    file_path: std::path::PathBuf,
}

/// 世代信息
#[derive(Debug)]
struct GenerationSchemaInfo {
    generation_number: i32,
    generation_character: Option<String>,
    file_path: std::path::PathBuf,
}

/// 构建数据映射
fn build_data_map(sql_files: &[SqlFileInfo]) -> Result<DataMap> {
    let mut data_map = DataMap {
        persons: HashMap::new(),
        spouse_relationships: Vec::new(),
        generation_schemas: HashMap::new(),
    };
    
    for sql_file in sql_files {
        // 解析persons数据
        let persons = extract_persons_from_sql(&sql_file.content, &sql_file.path)?;
        for person in persons {
            data_map.persons.insert(person.id.clone(), person);
        }
        
        // 解析spouse_relationships数据
        let spouse_relationships = extract_spouse_relationships_from_sql(&sql_file.content, &sql_file.path)?;
        data_map.spouse_relationships.extend(spouse_relationships);
        
        // 解析generation_schema数据
        let generation_schemas = extract_generation_schemas_from_sql(&sql_file.content, &sql_file.path)?;
        for schema in generation_schemas {
            data_map.generation_schemas.insert(schema.generation_number, schema);
        }
    }
    
    Ok(data_map)
}

/// 从SQL中提取人员信息
fn extract_persons_from_sql(sql_content: &str, file_path: &std::path::Path) -> Result<Vec<PersonInfo>> {
    let mut persons = Vec::new();
    let lines: Vec<&str> = sql_content.lines().collect();
    
    let mut in_persons_insert = false;
    let mut current_person: Option<PersonInfo> = None;
    
    for line in lines {
        let trimmed = line.trim();
        
        if trimmed.starts_with("INSERT INTO persons") {
            in_persons_insert = true;
            continue;
        }
        
        if !in_persons_insert {
            continue;
        }
        
        // 结束INSERT
        if trimmed.ends_with(");") {
            if let Some(person) = current_person.take() {
                persons.push(person);
            }
            in_persons_insert = false;
            continue;
        }
        
        // 解析人员数据行
        if trimmed.starts_with("(") && (trimmed.ends_with(",") || trimmed.ends_with("),")) {
            if let Some(person) = parse_person_line(trimmed, file_path)? {
                if current_person.is_some() {
                    persons.push(current_person.take().unwrap());
                }
                current_person = Some(person);
            }
        }
    }
    
    Ok(persons)
}

/// 解析人员数据行
fn parse_person_line(line: &str, file_path: &std::path::Path) -> Result<Option<PersonInfo>> {
    // 简化实现：通过正则表达式提取关键字段
    let uuid_regex = regex::Regex::new(r"'([0-9a-f-]{36})'")?;
    let string_regex = regex::Regex::new(r"'([^']*?)'")?;
    
    let captures: Vec<_> = uuid_regex.find_iter(line).chain(string_regex.find_iter(line)).collect();
    
    if captures.len() >= 4 {
        // 假设顺序：id, genealogy_id, first_name, last_name, middle_name, gender, ...
        let id = captures[0].as_str().trim_matches('\'').to_string();
        let first_name = captures[2].as_str().trim_matches('\'').to_string();
        let gender = captures[5].as_str().trim_matches('\'').to_string(); // 假设gender在第6个位置
        
        return Ok(Some(PersonInfo {
            id,
            first_name,
            gender,
            generation: None, // 需要进一步解析
            adoption_status: None, // 需要进一步解析
            adoption_from_person_id: None,
            adoption_to_person_id: None,
            file_path: file_path.to_path_buf(),
        }));
    }
    
    Ok(None)
}

/// 从SQL中提取配偶关系信息
fn extract_spouse_relationships_from_sql(_sql_content: &str, _file_path: &std::path::Path) -> Result<Vec<SpouseRelationshipInfo>> {
    // 类似的实现
    // TODO: 实现解析逻辑
    Ok(Vec::new())
}

/// 从SQL中提取世代信息
fn extract_generation_schemas_from_sql(_sql_content: &str, _file_path: &std::path::Path) -> Result<Vec<GenerationSchemaInfo>> {
    // 类似的实现
    // TODO: 实现解析逻辑
    Ok(Vec::new())
}

/// 验证世代一致性
fn validate_generation_consistency(data_map: &DataMap, _sql_files: &[SqlFileInfo]) -> Result<Vec<ValidationIssue>> {
    let mut issues = Vec::new();
    
    // 检查同世代的字辈是否一致
    let mut generation_chars: HashMap<i32, HashSet<String>> = HashMap::new();
    
    for schema in data_map.generation_schemas.values() {
        if let Some(ref char) = schema.generation_character {
            generation_chars
                .entry(schema.generation_number)
                .or_insert_with(HashSet::new)
                .insert(char.clone());
        }
    }
    
    for (generation, chars) in generation_chars {
        if chars.len() > 1 {
            issues.push(ValidationIssue {
                file_path: None,
                line_number: None,
                issue_type: IssueType::BusinessRuleViolation,
                message: format!("第{}世有多个不同的字辈字符: {:?}", generation, chars),
                severity: IssueSeverity::Warning,
            });
        }
    }
    
    Ok(issues)
}

/// 验证出嗣承嗣一致性
fn validate_adoption_consistency(data_map: &DataMap, _sql_files: &[SqlFileInfo]) -> Result<Vec<ValidationIssue>> {
    let mut issues = Vec::new();
    
    for person in data_map.persons.values() {
        // 检查出嗣记录
        if person.adoption_status == Some("adopted_out".to_string()) {
            if person.adoption_to_person_id.is_none() {
                issues.push(ValidationIssue {
                    file_path: Some(person.file_path.clone()),
                    line_number: None,
                    issue_type: IssueType::BusinessRuleViolation,
                    message: format!("人员{}标记为出嗣但未指定承嗣人", person.first_name),
                    severity: IssueSeverity::Error,
                });
            }
        }
        
        // 检查承嗣记录
        if person.adoption_status == Some("adopted_in".to_string()) {
            if person.adoption_from_person_id.is_none() {
                issues.push(ValidationIssue {
                    file_path: Some(person.file_path.clone()),
                    line_number: None,
                    issue_type: IssueType::BusinessRuleViolation,
                    message: format!("人员{}标记为承嗣但未指定出嗣来源", person.first_name),
                    severity: IssueSeverity::Error,
                });
            }
        }
    }
    
    Ok(issues)
}

/// 验证配偶关系
fn validate_spouse_relationships(data_map: &DataMap, _sql_files: &[SqlFileInfo]) -> Result<Vec<ValidationIssue>> {
    let mut issues = Vec::new();
    
    for spouse_rel in &data_map.spouse_relationships {
        // 检查夫妻性别是否正确
        if let (Some(husband), Some(wife)) = (
            data_map.persons.get(&spouse_rel.husband_id),
            data_map.persons.get(&spouse_rel.wife_id),
        ) {
            if husband.gender != "male" {
                issues.push(ValidationIssue {
                    file_path: Some(spouse_rel.file_path.clone()),
                    line_number: None,
                    issue_type: IssueType::BusinessRuleViolation,
                    message: format!("配偶关系中丈夫{}的性别不是male", husband.first_name),
                    severity: IssueSeverity::Error,
                });
            }
            
            if wife.gender != "female" {
                issues.push(ValidationIssue {
                    file_path: Some(spouse_rel.file_path.clone()),
                    line_number: None,
                    issue_type: IssueType::BusinessRuleViolation,
                    message: format!("配偶关系中妻子{}的性别不是female", wife.first_name),
                    severity: IssueSeverity::Error,
                });
            }
        }
    }
    
    Ok(issues)
}

/// 验证性别一致性
fn validate_gender_consistency(data_map: &DataMap, _sql_files: &[SqlFileInfo]) -> Result<Vec<ValidationIssue>> {
    let mut issues = Vec::new();
    
    // 检查性别枚举值是否有效
    for person in data_map.persons.values() {
        if !matches!(person.gender.as_str(), "male" | "female" | "unknown") {
            issues.push(ValidationIssue {
                file_path: Some(person.file_path.clone()),
                line_number: None,
                issue_type: IssueType::BusinessRuleViolation,
                message: format!("人员{}的性别值无效: {}", person.first_name, person.gender),
                severity: IssueSeverity::Error,
            });
        }
    }
    
    Ok(issues)
}
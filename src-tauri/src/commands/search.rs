//! 搜索功能命令模块
//! 
//! 提供族谱数据搜索功能的 Tauri 命令，包括：
//! - 人员信息的全文搜索
//! - 关系链的查询和分析
//! - 高级搜索过滤功能
//! - 搜索结果的排序和分页

use super::utils::{convert_error, get_project_db_connection, Result};
use chrono::{DateTime, Utc};
use genealogy_core::services::search::SearchService;
use tauri::AppHandle;

/// 全局搜索
/// 
/// 在指定族谱中进行全局搜索，同时搜索人员、关系、事件、
/// 家庭等所有类型的记录，并返回综合搜索结果。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `query` - 搜索查询字符串
/// * `search_type` - 搜索类型过滤（可选）
/// * `limit` - 返回结果数限制（可选）
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 包含各类型搜索结果的综合结果
/// * `Err(String)` - 搜索失败的错误信息
#[tauri::command]
pub async fn global_search(
    app_handle: AppHandle,
    genealogy_id: String,
    query: String,
    search_type: Option<String>,
    limit: Option<u64>,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = SearchService::new(db);
    let results = service.global_search(&query, search_type.as_deref(), limit).await.map_err(convert_error)?;
    Ok(serde_json::to_value(results).map_err(|e| e.to_string())?)
}

/// 搜索人员信息
/// 
/// 在指定族谱中搜索符合条件的人员记录。支持按姓名、性别、
/// 出生日期等条件进行模糊搜索和精确搜索。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `query` - 搜索查询字符串
/// * `limit` - 返回结果数限制（可选）
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 搜索到的人员信息列表
/// * `Err(String)` - 搜索失败的错误信息
#[tauri::command]
pub async fn search_persons(
    app_handle: AppHandle,
    genealogy_id: String,
    query: String,
    limit: Option<u64>,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = SearchService::new(db);
    let persons = service.search_persons(&query, limit).await.map_err(convert_error)?;
    Ok(persons
        .into_iter()
        .map(|p| serde_json::to_value(p).unwrap())
        .collect())
}

/// 搜索家庭信息
/// 
/// 在指定族谱中搜索符合条件的家庭记录，可以按家庭名称、
/// 成员信息等条件进行查询。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `query` - 搜索查询字符串
/// * `limit` - 返回结果数限制（可选）
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 搜索到的家庭信息列表
/// * `Err(String)` - 搜索失败的错误信息
#[tauri::command]
pub async fn search_families(
    app_handle: AppHandle,
    genealogy_id: String,
    query: String,
    limit: Option<u64>,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = SearchService::new(db);
    let families = service.search_families(&query, limit).await.map_err(convert_error)?;
    Ok(families
        .into_iter()
        .map(|f| serde_json::to_value(f).unwrap())
        .collect())
}

/// 搜索事件信息
/// 
/// 在指定族谱中搜索符合条件的事件记录，可以按事件类型、
/// 时间范围、相关人员等条件进行查询。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `query` - 搜索查询字符串
/// * `limit` - 返回结果数限制（可选）
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 搜索到的事件信息列表
/// * `Err(String)` - 搜索失败的错误信息
#[tauri::command]
pub async fn search_events(
    app_handle: AppHandle,
    genealogy_id: String,
    query: String,
    limit: Option<u64>,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = SearchService::new(db);
    let events = service.search_events(&query, limit).await.map_err(convert_error)?;
    Ok(events
        .into_iter()
        .map(|e| serde_json::to_value(e).unwrap())
        .collect())
}

/// 获取搜索建议
/// 
/// 根据用户输入的查询字符串，提供智能搜索建议和自动补全功能，
/// 帮助用户快速找到相关内容。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `query` - 搜索查询字符串
/// * `limit` - 返回建议数限制（可选）
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 搜索建议列表
/// * `Err(String)` - 获取建议失败的错误信息
#[tauri::command]
pub async fn get_search_suggestions(
    app_handle: AppHandle,
    genealogy_id: String,
    query: String,
    limit: Option<u64>,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = SearchService::new(db);
    let suggestions = service.get_search_suggestions(&query, limit).await.map_err(convert_error)?;
    Ok(serde_json::to_value(suggestions).map_err(|e| e.to_string())?)
}

/// 按地理位置搜索
/// 
/// 根据地理位置信息搜索相关的人员和事件，
/// 如出生地、居住地、工作地等。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `location` - 地理位置字符串
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 与该地点相关的搜索结果
/// * `Err(String)` - 搜索失败的错误信息
#[tauri::command]
pub async fn search_by_location(
    app_handle: AppHandle,
    genealogy_id: String,
    location: String,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = SearchService::new(db);
    let results = service.search_by_location(&location).await.map_err(convert_error)?;
    Ok(serde_json::to_value(results).map_err(|e| e.to_string())?)
}

/// 按日期范围搜索
/// 
/// 根据指定的日期范围搜索相关的事件和人员信息，
/// 如特定时期的出生、死亡、婚姻事件等。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `start_date` - 开始日期（RFC3339 格式）
/// * `end_date` - 结束日期（RFC3339 格式）
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 指定日期范围内的搜索结果
/// * `Err(String)` - 搜索失败或日期格式错误的错误信息
#[tauri::command]
pub async fn search_by_date_range(
    app_handle: AppHandle,
    genealogy_id: String,
    start_date: String,
    end_date: String,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = SearchService::new(db);
    let start = DateTime::parse_from_rfc3339(&start_date)
        .map_err(|_| "Invalid start date format".to_string())?
        .with_timezone(&Utc);
    let end = DateTime::parse_from_rfc3339(&end_date)
        .map_err(|_| "Invalid end date format".to_string())?
        .with_timezone(&Utc);
    let results = service.search_by_date_range(start, end).await.map_err(convert_error)?;
    Ok(serde_json::to_value(results).map_err(|e| e.to_string())?)
}

/// 高级人员搜索
/// 
/// 提供高级搜索功能，支持多个条件的组合查询，
/// 如姓名、出生年份、逝世年份、地点、生存状态等。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `first_name` - 名字（可选）
/// * `last_name` - 姓氏（可选）
/// * `birth_year` - 出生年份（可选）
/// * `death_year` - 逝世年份（可选）
/// * `location` - 相关地点（可选）
/// * `is_living` - 是否在世（可选）
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 符合条件的人员信息列表
/// * `Err(String)` - 搜索失败的错误信息
#[tauri::command]
pub async fn advanced_person_search(
    app_handle: AppHandle,
    genealogy_id: String,
    first_name: Option<String>,
    last_name: Option<String>,
    birth_year: Option<i32>,
    death_year: Option<i32>,
    location: Option<String>,
    is_living: Option<bool>,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = SearchService::new(db);
    let persons = service.advanced_person_search(
        first_name.as_deref(),
        last_name.as_deref(),
        birth_year,
        death_year,
        location.as_deref(),
        is_living,
    ).await.map_err(convert_error)?;
    Ok(persons
        .into_iter()
        .map(|p| serde_json::to_value(p).unwrap())
        .collect())
}
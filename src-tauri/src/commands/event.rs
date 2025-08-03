//! 事件管理命令模块
//!
//! 提供族谱中生命事件管理的 Tauri 命令，包括：
//! - 人生事件的创建、查询、更新、删除操作
//! - 出生、死亡、婚姻、学业、职业等重要事件记录
//! - 事件类型的分类管理和时间线查询

use super::utils::{Result, convert_error, get_project_db_connection, parse_uuid};
use genealogy_core::services::event::EventService;
use genealogy_core::{CreateEventInput, EventType, UpdateEventInput};
use tauri::AppHandle;

/// 创建新事件
///
/// 为指定人员创建一个新的生命事件记录。事件可以包括出生、死亡、
/// 婚姻、教育、职业等人生重要节点。
///
/// # 参数
/// * `genealogy_id` - 所属族谱的 ID 字符串
/// * `input` - 创建事件的请求数据，包含事件类型、时间、描述等信息
///
/// # 返回值
/// * `Ok(serde_json::Value)` - 成功创建的事件信息
/// * `Err(String)` - 创建失败的错误信息
#[tauri::command]
pub async fn create_event(
    app_handle: AppHandle,
    genealogy_id: String,
    input: CreateEventInput,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = EventService::new(db);
    let event = service.create(input).await.map_err(convert_error)?;
    Ok(serde_json::to_value(event).map_err(|e| e.to_string())?)
}

/// 获取所有事件列表
///
/// 检索指定族谱中的所有事件记录，按时间顺序返回事件列表
///
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
///
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 事件信息列表
/// * `Err(String)` - 查询失败的错误信息
#[tauri::command]
pub async fn get_events(
    app_handle: AppHandle,
    genealogy_id: String,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = EventService::new(db);
    let events = service.find_all().await.map_err(convert_error)?;
    Ok(events
        .into_iter()
        .map(|e| serde_json::to_value(e).unwrap())
        .collect())
}

/// 获取指定事件信息
///
/// 根据事件 ID 获取详细的事件信息，包括事件的所有相关数据
///
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `id` - 事件的 UUID 字符串
///
/// # 返回值
/// * `Ok(serde_json::Value)` - 事件详细信息
/// * `Err(String)` - 查询失败或事件不存在的错误信息
#[tauri::command]
pub async fn get_event(
    app_handle: AppHandle,
    genealogy_id: String,
    id: String,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = EventService::new(db);
    let event_id = parse_uuid(&id)?;
    let event = service.find_by_id(event_id).await.map_err(convert_error)?;
    Ok(serde_json::to_value(event).map_err(|e| e.to_string())?)
}

/// 获取指定人员的所有事件
///
/// 查询指定人员的所有生命事件，按时间顺序排列，
/// 形成该人员的完整生平时间线
///
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `person_id` - 人员的 UUID 字符串
///
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 该人员的所有事件列表
/// * `Err(String)` - 查询失败的错误信息
#[tauri::command]
pub async fn get_person_events(
    app_handle: AppHandle,
    genealogy_id: String,
    person_id: String,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = EventService::new(db);
    let person_uuid = parse_uuid(&person_id)?;
    let events = service
        .find_by_person(person_uuid)
        .await
        .map_err(convert_error)?;
    Ok(events
        .into_iter()
        .map(|e| serde_json::to_value(e).unwrap())
        .collect())
}

/// 按事件类型获取事件
///
/// 根据事件类型过滤并获取相应的事件列表，
/// 如获取所有出生事件、婚姻事件等
///
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `event_type` - 事件类型字符串（birth、death、marriage等）
///
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 指定类型的事件列表
/// * `Err(String)` - 查询失败或事件类型无效的错误信息
#[tauri::command]
pub async fn get_events_by_type(
    app_handle: AppHandle,
    genealogy_id: String,
    event_type: String,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = EventService::new(db);
    let event_type_enum = event_type
        .parse::<EventType>()
        .map_err(|_| "Invalid event type".to_string())?;
    let events = service
        .find_by_type(event_type_enum)
        .await
        .map_err(convert_error)?;
    Ok(events
        .into_iter()
        .map(|e| serde_json::to_value(e).unwrap())
        .collect())
}

/// 更新事件信息
///
/// 更新指定事件的详细信息，如事件时间、地点、描述等。
/// 支持部分字段更新。
///
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `id` - 事件的 UUID 字符串
/// * `input` - 更新请求，包含要更新的字段
///
/// # 返回值
/// * `Ok(serde_json::Value)` - 更新后的事件信息
/// * `Err(String)` - 更新失败的错误信息
#[tauri::command]
pub async fn update_event(
    app_handle: AppHandle,
    genealogy_id: String,
    id: String,
    input: UpdateEventInput,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = EventService::new(db);
    let event_id = parse_uuid(&id)?;
    let event = service
        .update(event_id, input)
        .await
        .map_err(convert_error)?;
    Ok(serde_json::to_value(event).map_err(|e| e.to_string())?)
}

/// 删除事件
///
/// 删除指定的事件记录。删除事件不会影响相关人员的其他信息，
/// 仅删除该特定事件记录。
///
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `id` - 事件的 UUID 字符串
///
/// # 返回值
/// * `Ok(())` - 删除成功
/// * `Err(String)` - 删除失败的错误信息
#[tauri::command]
pub async fn delete_event(app_handle: AppHandle, genealogy_id: String, id: String) -> Result<()> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = EventService::new(db);
    let event_id = parse_uuid(&id)?;
    service.delete(event_id).await.map_err(convert_error)
}

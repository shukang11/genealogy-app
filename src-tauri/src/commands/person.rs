//! 人员管理命令模块
//! 
//! 提供族谱中人员信息管理的 Tauri 命令，包括：
//! - 人员的创建、查询、更新、删除操作
//! - 人员基本信息的维护和管理
//! - 支持族谱内的人员数据操作

use super::utils::{Result, to_json_value, convert_error, get_project_db_connection, parse_uuid};
use genealogy_core::services::person::PersonService;
use genealogy_core::{CreatePersonInput, UpdatePersonInput};
use tauri::AppHandle;

/// 创建新人员
/// 
/// 在指定族谱中创建一个新的人员记录。人员是族谱的基本构成单位，
/// 包含姓名、性别、出生日期等基本信息。
/// 
/// # 参数
/// * `genealogy_id` - 所属族谱的 ID 字符串
/// * `request` - 创建人员的请求数据，包含人员的基本信息
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 成功创建的人员信息
/// * `Err(String)` - 创建失败的错误信息
#[tauri::command]
pub async fn create_person(
    app_handle: AppHandle,
    genealogy_id: String,
    request: CreatePersonInput,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = PersonService::new(db);
    let person = service.create(request).await.map_err(convert_error)?;
    to_json_value(person)
}

/// 获取所有人员列表
/// 
/// 检索指定族谱中的所有人员记录，返回人员的基本信息列表
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 人员信息列表
/// * `Err(String)` - 查询失败的错误信息
#[tauri::command]
pub async fn get_persons(app_handle: AppHandle, genealogy_id: String) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = PersonService::new(db);
    let persons = service.find_all().await.map_err(convert_error)?;
    let json_persons: std::result::Result<Vec<serde_json::Value>, String> = persons
        .into_iter()
        .map(|p| to_json_value(p))
        .collect();
    json_persons
}

/// 获取指定人员信息
/// 
/// 根据人员 ID 获取详细的人员信息，包括所有关联的属性和数据
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `person_id` - 人员的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 人员详细信息
/// * `Err(String)` - 查询失败或人员不存在的错误信息
#[tauri::command]
pub async fn get_person(app_handle: AppHandle, genealogy_id: String, person_id: String) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = PersonService::new(db);
    let uuid_id = parse_uuid(&person_id)?;
    let person = service.find_by_id(uuid_id).await.map_err(convert_error)?;
    match person {
        Some(p) => to_json_value(p),
        None => Err(format!("Person not found: {}", person_id)),
    }
}

/// 更新人员信息
/// 
/// 更新指定人员的基本信息，如姓名、性别、出生日期、逝世日期等。
/// 支持部分字段更新，未提供的字段保持原值不变。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `person_id` - 人员的 UUID 字符串
/// * `request` - 更新请求，包含要更新的字段
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 更新后的人员信息
/// * `Err(String)` - 更新失败的错误信息
#[tauri::command]
pub async fn update_person(
    app_handle: AppHandle,
    genealogy_id: String,
    person_id: String,
    request: UpdatePersonInput,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = PersonService::new(db);
    let uuid_id = parse_uuid(&person_id)?;
    let person = service.update(uuid_id, request).await.map_err(convert_error)?;
    to_json_value(person)
}

/// 删除人员
/// 
/// 从族谱中删除指定的人员记录。
/// 注意：此操作会同时删除与该人员相关的所有关系、事件等数据，
/// 操作不可逆，请谨慎使用。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `person_id` - 人员的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(())` - 删除成功
/// * `Err(String)` - 删除失败的错误信息
#[tauri::command]
pub async fn delete_person(app_handle: AppHandle, genealogy_id: String, person_id: String) -> Result<()> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = PersonService::new(db);
    let uuid_id = parse_uuid(&person_id)?;
    service.delete(uuid_id).await.map_err(convert_error)
}
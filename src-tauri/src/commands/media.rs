//! 媒体管理命令模块
//! 
//! 提供族谱中媒体文件管理的 Tauri 命令，包括：
//! - 媒体文件的创建、查询、更新、删除操作
//! - 照片、文档、音频、视频等多媒体内容管理
//! - 媒体文件与人员、事件的关联管理

use super::utils::{convert_error, get_project_db_connection, parse_uuid, Result};
use genealogy_core::services::media::MediaService;
use genealogy_core::{CreateMediaInput, MediaType, UpdateMediaInput};
use tauri::AppHandle;

/// 创建新媒体记录
/// 
/// 在族谱中创建一个新的媒体文件记录。媒体可以是照片、文档、
/// 音频、视频等类型，用于丰富族谱的多媒体内容。
/// 
/// # 参数
/// * `genealogy_id` - 所属族谱的 ID 字符串
/// * `input` - 创建媒体的请求数据，包含文件路径、类型、描述等信息
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 成功创建的媒体信息
/// * `Err(String)` - 创建失败的错误信息
#[tauri::command]
pub async fn create_media(
    app_handle: AppHandle,
    genealogy_id: String,
    input: CreateMediaInput,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = MediaService::new(db);
    let media = service.create(input).await.map_err(convert_error)?;
    Ok(serde_json::to_value(media).map_err(|e| e.to_string())?)
}

/// 获取媒体文件列表
/// 
/// 检索指定族谱中的媒体文件记录，支持分页查询
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `limit` - 返回记录数限制（可选）
/// * `offset` - 跳过记录数（可选）
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 媒体文件信息列表
/// * `Err(String)` - 查询失败的错误信息
#[tauri::command]
pub async fn get_media(
    app_handle: AppHandle,
    genealogy_id: String,
    limit: Option<u64>,
    offset: Option<u64>,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = MediaService::new(db);
    let media_items = service.find_all(limit, offset).await.map_err(convert_error)?;
    Ok(media_items
        .into_iter()
        .map(|m| serde_json::to_value(m).unwrap())
        .collect())
}

/// 获取指定媒体文件信息
/// 
/// 根据媒体 ID 获取详细的媒体文件信息，包括文件元数据和关联信息
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `id` - 媒体文件的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 媒体文件详细信息
/// * `Err(String)` - 查询失败或媒体文件不存在的错误信息
#[tauri::command]
pub async fn get_media_by_id(app_handle: AppHandle, genealogy_id: String, id: String) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = MediaService::new(db);
    let media_id = parse_uuid(&id)?;
    let media = service.find_by_id(media_id).await.map_err(convert_error)?;
    Ok(serde_json::to_value(media).map_err(|e| e.to_string())?)
}

/// 获取指定人员的媒体文件
/// 
/// 查询与指定人员相关联的所有媒体文件，如个人照片、文档等
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `person_id` - 人员的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 该人员相关的媒体文件列表
/// * `Err(String)` - 查询失败的错误信息
#[tauri::command]
pub async fn get_person_media(
    app_handle: AppHandle,
    genealogy_id: String,
    person_id: String,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = MediaService::new(db);
    let person_uuid = parse_uuid(&person_id)?;
    let media_items = service.find_by_person(person_uuid).await.map_err(convert_error)?;
    Ok(media_items
        .into_iter()
        .map(|m| serde_json::to_value(m).unwrap())
        .collect())
}

/// 按媒体类型获取文件
/// 
/// 根据媒体类型过滤并获取相应的媒体文件列表，
/// 如获取所有照片、所有文档等
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `media_type` - 媒体类型字符串（photo、document、audio、video等）
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 指定类型的媒体文件列表
/// * `Err(String)` - 查询失败或媒体类型无效的错误信息
#[tauri::command]
pub async fn get_media_by_type(
    app_handle: AppHandle,
    genealogy_id: String,
    media_type: String,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = MediaService::new(db);
    let media_type_enum = media_type.parse::<MediaType>()
        .map_err(|_| "Invalid media type".to_string())?;
    let media_items = service.find_by_type(media_type_enum).await.map_err(convert_error)?;
    Ok(media_items
        .into_iter()
        .map(|m| serde_json::to_value(m).unwrap())
        .collect())
}

/// 更新媒体文件信息
/// 
/// 更新指定媒体文件的元数据信息，如标题、描述、标签等。
/// 注意：此操作不会修改实际的文件内容，仅更新数据库中的记录信息。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `id` - 媒体文件的 UUID 字符串
/// * `input` - 更新请求，包含要更新的字段
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 更新后的媒体文件信息
/// * `Err(String)` - 更新失败的错误信息
#[tauri::command]
pub async fn update_media(
    app_handle: AppHandle,
    genealogy_id: String,
    id: String,
    input: UpdateMediaInput,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = MediaService::new(db);
    let media_id = parse_uuid(&id)?;
    let media = service.update(media_id, input).await.map_err(convert_error)?;
    Ok(serde_json::to_value(media).map_err(|e| e.to_string())?)
}

/// 删除媒体文件
/// 
/// 删除指定的媒体文件记录。此操作会删除数据库中的媒体记录，
/// 但不会删除实际的文件内容，需要手动清理文件系统中的文件。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `id` - 媒体文件的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(())` - 删除成功
/// * `Err(String)` - 删除失败的错误信息
#[tauri::command]
pub async fn delete_media(app_handle: AppHandle, genealogy_id: String, id: String) -> Result<()> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = MediaService::new(db);
    let media_id = parse_uuid(&id)?;
    service.delete(media_id).await.map_err(convert_error)
}
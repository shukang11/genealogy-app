//! 关系管理命令模块
//! 
//! 提供族谱中人员关系管理的 Tauri 命令，包括：
//! - 家族关系的创建、查询、更新、删除操作
//! - 人员间血缘关系、法律关系等的维护
//! - 关系类型的管理和查询

use super::utils::{convert_error, get_project_db_connection, parse_uuid, Result};
use genealogy_core::services::relationship::RelationshipService;
use genealogy_core::{CreateRelationshipInput, UpdateRelationshipInput};
use tauri::AppHandle;

/// 创建新关系
/// 
/// 在两个人员之间建立新的关系连接。关系可以是血缘关系（如父子、母女）
/// 或法律关系（如夫妻、养父母子女）等。
/// 
/// # 参数
/// * `genealogy_id` - 所属族谱的 ID 字符串
/// * `request` - 创建关系的请求数据，包含关系双方和关系类型
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 成功创建的关系信息
/// * `Err(String)` - 创建失败的错误信息
#[tauri::command]
pub async fn create_relationship(
    app_handle: AppHandle,
    genealogy_id: String,
    request: CreateRelationshipInput,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = RelationshipService::new(db);
    let relationship = service.create(request).await.map_err(convert_error)?;
    Ok(serde_json::to_value(relationship).map_err(|e| e.to_string())?)
}

/// 获取所有关系列表
/// 
/// 检索指定族谱中的所有人员关系记录，返回关系的详细信息列表
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 关系信息列表
/// * `Err(String)` - 查询失败的错误信息
#[tauri::command]
pub async fn get_relationships(app_handle: AppHandle, genealogy_id: String) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = RelationshipService::new(db);
    let relationships = service.find_all().await.map_err(convert_error)?;
    Ok(relationships
        .into_iter()
        .map(|r| serde_json::to_value(r).unwrap())
        .collect())
}

/// 获取指定人员的所有关系
/// 
/// 查询指定人员参与的所有关系，包括作为关系主体和关系对象的情况
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `person_id` - 人员的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 该人员的所有关系列表
/// * `Err(String)` - 查询失败的错误信息
#[tauri::command]
pub async fn get_person_relationships(
    app_handle: AppHandle,
    genealogy_id: String,
    person_id: String,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = RelationshipService::new(db);
    let person_uuid = parse_uuid(&person_id)?;
    let relationships = service.find_by_person(person_uuid).await.map_err(convert_error)?;
    Ok(relationships
        .into_iter()
        .map(|r| serde_json::to_value(r).unwrap())
        .collect())
}

/// 更新关系信息
/// 
/// 更新指定关系的详细信息，如关系类型、关系描述、关系时间等。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `id` - 关系的 UUID 字符串
/// * `request` - 更新请求，包含要更新的字段
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 更新后的关系信息
/// * `Err(String)` - 更新失败的错误信息
#[tauri::command]
pub async fn update_relationship(
    app_handle: AppHandle,
    genealogy_id: String,
    id: String,
    request: UpdateRelationshipInput,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = RelationshipService::new(db);
    let relationship_id = parse_uuid(&id)?;
    let relationship = service.update(relationship_id, request).await.map_err(convert_error)?;
    Ok(serde_json::to_value(relationship).map_err(|e| e.to_string())?)
}

/// 删除关系
/// 
/// 删除指定的人员关系记录。删除关系不会影响关系双方的人员信息，
/// 仅删除他们之间的关系连接。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `id` - 关系的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(())` - 删除成功
/// * `Err(String)` - 删除失败的错误信息
#[tauri::command]
pub async fn delete_relationship(app_handle: AppHandle, genealogy_id: String, id: String) -> Result<()> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = RelationshipService::new(db);
    let relationship_id = parse_uuid(&id)?;
    service.delete(relationship_id).await.map_err(convert_error)
}
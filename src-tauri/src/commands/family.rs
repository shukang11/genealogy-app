//! 家庭管理命令模块
//! 
//! 提供族谱中家庭单位管理的 Tauri 命令，包括：
//! - 家庭的创建、查询、更新、删除操作
//! - 家庭成员的添加和移除管理
//! - 家庭关系的维护和查询

use super::utils::{convert_error, get_project_db_connection, parse_uuid, Result};
use genealogy_core::services::family::FamilyService;
use genealogy_core::{AddFamilyMemberInput, CreateFamilyInput, UpdateFamilyInput};
use tauri::AppHandle;

/// 创建新家庭
/// 
/// 在族谱中创建一个新的家庭单位。家庭通常以夫妻关系为核心，
/// 包含其子女等成员，是族谱中的重要组织单位。
/// 
/// # 参数
/// * `genealogy_id` - 所属族谱的 ID 字符串
/// * `input` - 创建家庭的请求数据，包含家庭基本信息
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 成功创建的家庭信息
/// * `Err(String)` - 创建失败的错误信息
#[tauri::command]
pub async fn create_family(
    app_handle: AppHandle,
    genealogy_id: String,
    input: CreateFamilyInput,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = FamilyService::new(db);
    let family = service.create_family(input).await.map_err(convert_error)?;
    Ok(serde_json::to_value(family).map_err(|e| e.to_string())?)
}

/// 获取所有家庭列表
/// 
/// 检索指定族谱中的所有家庭记录，返回家庭的基本信息列表
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 家庭信息列表
/// * `Err(String)` - 查询失败的错误信息
#[tauri::command]
pub async fn get_families(app_handle: AppHandle, genealogy_id: String) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = FamilyService::new(db);
    let families = service.find_all().await.map_err(convert_error)?;
    Ok(families
        .into_iter()
        .map(|f| serde_json::to_value(f).unwrap())
        .collect())
}

/// 获取指定家庭信息
/// 
/// 根据家庭 ID 获取详细的家庭信息，包括家庭成员和相关数据
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `id` - 家庭的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 家庭详细信息
/// * `Err(String)` - 查询失败或家庭不存在的错误信息
#[tauri::command]
pub async fn get_family(app_handle: AppHandle, genealogy_id: String, id: String) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = FamilyService::new(db);
    let family_id = parse_uuid(&id)?;
    let family = service.find_by_id(family_id).await.map_err(convert_error)?;
    Ok(serde_json::to_value(family).map_err(|e| e.to_string())?)
}

/// 更新家庭信息
/// 
/// 更新指定家庭的基本信息，如家庭名称、描述等
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `id` - 家庭的 UUID 字符串
/// * `input` - 更新请求，包含要更新的字段
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 更新后的家庭信息
/// * `Err(String)` - 更新失败的错误信息
#[tauri::command]
pub async fn update_family(
    app_handle: AppHandle,
    genealogy_id: String,
    id: String,
    input: UpdateFamilyInput,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = FamilyService::new(db);
    let family_id = parse_uuid(&id)?;
    let family = service.update_family(family_id, input).await.map_err(convert_error)?;
    Ok(serde_json::to_value(family).map_err(|e| e.to_string())?)
}

/// 删除家庭
/// 
/// 删除指定的家庭记录。删除家庭不会删除成员信息，
/// 仅删除家庭单位和成员的家庭归属关系。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `id` - 家庭的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(())` - 删除成功
/// * `Err(String)` - 删除失败的错误信息
#[tauri::command]
pub async fn delete_family(app_handle: AppHandle, genealogy_id: String, id: String) -> Result<()> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = FamilyService::new(db);
    let family_id = parse_uuid(&id)?;
    service.delete_family(family_id).await.map_err(convert_error)
}

/// 添加家庭成员
/// 
/// 将指定人员添加为家庭成员，建立人员与家庭的归属关系。
/// 可以指定成员在家庭中的角色（如父亲、母亲、子女等）。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `input` - 添加成员的请求数据，包含人员ID和角色信息
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 成功添加的成员关系信息
/// * `Err(String)` - 添加失败的错误信息
#[tauri::command]
pub async fn add_family_member(
    app_handle: AppHandle,
    genealogy_id: String,
    input: AddFamilyMemberInput,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = FamilyService::new(db);
    let member = service.add_member(input).await.map_err(convert_error)?;
    Ok(serde_json::to_value(member).map_err(|e| e.to_string())?)
}

/// 移除家庭成员
/// 
/// 将指定人员从家庭中移除，解除人员与家庭的归属关系。
/// 不会删除人员信息，仅删除家庭成员关系。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `family_id` - 家庭的 UUID 字符串
/// * `person_id` - 人员的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(())` - 移除成功
/// * `Err(String)` - 移除失败的错误信息
#[tauri::command]
pub async fn remove_family_member(
    app_handle: AppHandle,
    genealogy_id: String,
    family_id: String,
    person_id: String,
) -> Result<()> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = FamilyService::new(db);
    let family_uuid = parse_uuid(&family_id)?;
    let person_uuid = parse_uuid(&person_id)?;
    service.remove_member(family_uuid, person_uuid).await.map_err(convert_error)
}

/// 获取家庭成员列表
/// 
/// 获取指定家庭的所有成员信息，包括成员的角色和关系
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `family_id` - 家庭的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 家庭成员信息列表
/// * `Err(String)` - 查询失败的错误信息
#[tauri::command]
pub async fn get_family_members(
    app_handle: AppHandle,
    genealogy_id: String,
    family_id: String,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = FamilyService::new(db);
    let family_uuid = parse_uuid(&family_id)?;
    let members = service.get_family_members(family_uuid).await.map_err(convert_error)?;
    Ok(members
        .into_iter()
        .map(|m| serde_json::to_value(m).unwrap())
        .collect())
}

/// 获取人员所属家庭列表
/// 
/// 查询指定人员所属的所有家庭，一个人员可能属于多个家庭
/// （如原生家庭和组建的家庭）
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `person_id` - 人员的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 该人员所属的家庭列表
/// * `Err(String)` - 查询失败的错误信息
#[tauri::command]
pub async fn get_person_families(
    app_handle: AppHandle,
    genealogy_id: String,
    person_id: String,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = FamilyService::new(db);
    let person_uuid = parse_uuid(&person_id)?;
    let families = service.get_person_families(person_uuid).await.map_err(convert_error)?;
    Ok(families
        .into_iter()
        .map(|f| serde_json::to_value(f).unwrap())
        .collect())
}
//! 项目管理命令模块
//! 
//! 提供项目和族谱管理的 Tauri 命令，包括：
//! - 项目的创建、查询、更新、删除操作
//! - 族谱的创建、查询、克隆操作
//! - 项目与族谱的关联管理

use super::utils::{Result, to_json_value, convert_error, get_project_db_connection, parse_uuid};
use genealogy_core::services::project::ProjectService;
use genealogy_core::{CreateProjectInput, UpdateProjectInput, CreateGenealogyInput};
use tauri::AppHandle;

/// 创建新项目
/// 
/// 在系统中创建一个新的族谱项目。每个项目可以包含多个族谱。
/// 
/// # 参数
/// * `input` - 项目创建输入，包含name和description
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 成功创建的项目信息
/// * `Err(String)` - 创建失败的错误信息
#[tauri::command]
pub async fn create_project(app_handle: AppHandle, input: CreateProjectInput) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, "main").await?;
    let service = ProjectService::new(db, "projects");
    let project = service.create_project(input).await.map_err(convert_error)?;
    to_json_value(project)
}

/// 获取所有项目列表
/// 
/// 检索系统中的所有项目，返回项目的基本信息列表
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 项目列表
/// * `Err(String)` - 查询失败的错误信息
#[tauri::command]
pub async fn find_all_projects(app_handle: AppHandle) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, "main").await?;
    let service = ProjectService::new(db, "projects");
    let projects = service.find_all_projects().await.map_err(convert_error)?;
    let json_projects: std::result::Result<Vec<serde_json::Value>, String> = projects
        .into_iter()
        .map(|p| to_json_value(p))
        .collect();
    json_projects
}

/// 获取所有项目列表 (兼容性别名)
/// 
/// 检索系统中的所有项目，返回项目的基本信息列表
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 项目列表
/// * `Err(String)` - 查询失败的错误信息
#[tauri::command]
pub async fn get_projects(app_handle: AppHandle) -> Result<Vec<serde_json::Value>> {
    find_all_projects(app_handle).await
}

/// 获取指定项目信息
/// 
/// 根据项目 ID 获取项目的详细信息
/// 
/// # 参数
/// * `id` - 项目的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 项目详细信息
/// * `Err(String)` - 查询失败或项目不存在的错误信息
#[tauri::command]
pub async fn get_project(app_handle: AppHandle, id: String) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, "main").await?;
    let service = ProjectService::new(db, "projects");
    let uuid_id = parse_uuid(&id)?;
    let project = service.find_project_by_id(uuid_id).await.map_err(convert_error)?;
    match project {
        Some(p) => to_json_value(p),
        None => Err(format!("Project not found: {}", id)),
    }
}

/// 更新项目信息
/// 
/// 更新指定项目的名称、描述等基本信息
/// 
/// # 参数
/// * `id` - 项目的 UUID 字符串
/// * `request` - 更新请求，包含要更新的字段
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 更新后的项目信息
/// * `Err(String)` - 更新失败的错误信息
#[tauri::command]
pub async fn update_project(app_handle: AppHandle, id: String, request: UpdateProjectInput) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, "main").await?;
    let service = ProjectService::new(db, "projects");
    let uuid_id = parse_uuid(&id)?;
    let project = service.update_project(uuid_id, request).await.map_err(convert_error)?;
    to_json_value(project)
}

/// 删除项目
/// 
/// 删除指定的项目及其关联的所有数据。
/// 注意：此操作不可逆，将同时删除项目下的所有族谱数据。
/// 
/// # 参数
/// * `id` - 项目的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(())` - 删除成功
/// * `Err(String)` - 删除失败的错误信息
#[tauri::command]
pub async fn delete_project(app_handle: AppHandle, id: String) -> Result<()> {
    let db = get_project_db_connection(&app_handle, "main").await?;
    let service = ProjectService::new(db, "projects");
    let uuid_id = parse_uuid(&id)?;
    service.delete_project(uuid_id).await.map_err(convert_error)
}

// ==================== 族谱管理命令 ====================

/// 在项目中创建新族谱
/// 
/// 在指定项目下创建一个新的族谱。每个项目可以包含多个族谱，
/// 用于管理不同的家族分支或版本。
/// 
/// # 参数
/// * `project_id` - 所属项目的 UUID 字符串
/// * `name` - 族谱名称
/// * `description` - 族谱描述（可选）
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 成功创建的族谱信息
/// * `Err(String)` - 创建失败的错误信息
#[tauri::command]
pub async fn create_genealogy(
    app_handle: AppHandle,
    project_id: String,
    name: String,
    description: Option<String>,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, "main").await?;
    let service = ProjectService::new(db, "projects");
    let project_uuid = parse_uuid(&project_id)?;
    let genealogy = service
        .create_genealogy(
            project_uuid,
            CreateGenealogyInput { 
                name, 
                description, 
                root_person_id: None, 
                clone_from_id: None 
            },
        )
        .await.map_err(convert_error)?;
    to_json_value(genealogy)
}

/// 获取项目下的所有族谱
/// 
/// 检索指定项目下的所有族谱列表
/// 
/// # 参数
/// * `project_id` - 项目的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 族谱列表
/// * `Err(String)` - 查询失败的错误信息
#[tauri::command]
pub async fn get_genealogies(app_handle: AppHandle, project_id: String) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, "main").await?;
    let service = ProjectService::new(db, "projects");
    let project_uuid = parse_uuid(&project_id)?;
    let genealogies = service.find_genealogies_by_project(project_uuid).await.map_err(convert_error)?;
    let json_genealogies: std::result::Result<Vec<serde_json::Value>, String> = genealogies
        .into_iter()
        .map(|g| to_json_value(g))
        .collect();
    json_genealogies
}

/// 克隆族谱
/// 
/// 基于现有族谱创建一个完整的副本。克隆后的族谱包含源族谱的所有数据，
/// 但作为独立的实体存在，可以单独进行修改和管理。
/// 
/// # 参数
/// * `id` - 源族谱的 UUID 字符串
/// * `new_name` - 新族谱的名称
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 成功克隆的族谱信息
/// * `Err(String)` - 克隆失败的错误信息
#[tauri::command]
pub async fn clone_genealogy(app_handle: AppHandle, id: String, new_name: String) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, "main").await?;
    let service = ProjectService::new(db, "projects");
    let uuid_id = parse_uuid(&id)?;
    let genealogy = service.clone_genealogy(uuid_id, new_name).await.map_err(convert_error)?;
    to_json_value(genealogy)
}
//! 家族树构建命令模块
//! 
//! 提供家族树构建和关系分析的 Tauri 命令，包括：
//! - 多代家族树的构建和可视化
//! - 人员间关系路径的查找
//! - 共同祖先的查找和分析
//! - 家族关系图的生成

use super::utils::{Result, TreeDirection, get_project_db_connection, parse_uuid, to_json_value, convert_error};
use genealogy_core::services::family_tree::FamilyTreeService;
use tauri::AppHandle;

/// 构建家族树
/// 
/// 以指定人员为根节点，构建多代家族树结构。可以选择向上追溯祖先、
/// 向下追溯后代，或者双向构建完整的家族树。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `root_person_id` - 根节点人员的 UUID 字符串
/// * `generations` - 要包含的代数（正数表示代数）
/// * `direction` - 构建方向（"ancestors"、"descendants"、"both"）
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 构建的家族树结构数据
/// * `Err(String)` - 构建失败的错误信息
#[tauri::command]
pub async fn build_family_tree(
    app_handle: AppHandle,
    genealogy_id: String,
    root_person_id: String,
    generations: i32,
    direction: String,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = FamilyTreeService::new(db);
    let root_uuid = parse_uuid(&root_person_id)?;
    let tree_direction = TreeDirection::from_string(&direction)?;

    // 将本地的 TreeDirection 转换为服务层的 TreeDirection
    let service_direction = match tree_direction {
        TreeDirection::Ancestors => genealogy_core::services::family_tree::TreeDirection::Ancestors,
        TreeDirection::Descendants => {
            genealogy_core::services::family_tree::TreeDirection::Descendants
        }
        TreeDirection::Both => genealogy_core::services::family_tree::TreeDirection::Both,
    };

    let tree = service
        .build_family_tree(root_uuid, generations, service_direction)
        .await.map_err(convert_error)?;
    to_json_value(tree)
}

/// 查找最短关系路径
/// 
/// 查找两个人员之间的最短关系路径，帮助理解他们之间的血缘关系。
/// 返回从第一个人员到第二个人员的最短关系链。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `person1_id` - 第一个人员的 UUID 字符串
/// * `person2_id` - 第二个人员的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 关系路径上的人员和关系信息列表
/// * `Err(String)` - 查找失败的错误信息
#[tauri::command]
pub async fn find_shortest_path(
    app_handle: AppHandle,
    genealogy_id: String,
    person1_id: String,
    person2_id: String,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = FamilyTreeService::new(db);
    let person1_uuid = parse_uuid(&person1_id)?;
    let person2_uuid = parse_uuid(&person2_id)?;
    let path = service
        .find_shortest_path(person1_uuid, person2_uuid)
        .await.map_err(convert_error)?;

    let json_path: std::result::Result<Vec<serde_json::Value>, _> =
        path.into_iter().map(|p| to_json_value(p)).collect();
    json_path.map_err(|e| e)
}

/// 查找共同祖先
/// 
/// 查找两个人员的共同祖先，在指定的代数范围内寻找他们的共同血缘来源。
/// 这对于理解家族分支的合并点很有帮助。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `person1_id` - 第一个人员的 UUID 字符串
/// * `person2_id` - 第二个人员的 UUID 字符串
/// * `max_generations` - 最大搜索代数限制
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 共同祖先信息列表
/// * `Err(String)` - 查找失败的错误信息
#[tauri::command]
pub async fn find_common_ancestors(
    app_handle: AppHandle,
    genealogy_id: String,
    person1_id: String,
    person2_id: String,
    max_generations: i32,
) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = FamilyTreeService::new(db);
    let person1_uuid = parse_uuid(&person1_id)?;
    let person2_uuid = parse_uuid(&person2_id)?;
    let ancestors = service
        .find_common_ancestors(person1_uuid, person2_uuid, max_generations)
        .await.map_err(convert_error)?;

    let json_ancestors: std::result::Result<Vec<serde_json::Value>, _> =
        ancestors.into_iter().map(|p| to_json_value(p)).collect();
    json_ancestors.map_err(|e| e)
}

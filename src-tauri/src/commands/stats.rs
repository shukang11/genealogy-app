//! 统计分析命令模块
//! 
//! 提供族谱数据统计分析功能的 Tauri 命令，包括：
//! - 族谱概览统计信息
//! - 家庭规模和结构分析
//! - 人口增长趋势分析
//! - 地理分布统计
//! - 年龄结构分析

use super::utils::{Result, get_project_db_connection, parse_uuid, to_json_value, convert_error};
use genealogy_core::services::stats::StatsService;
use tauri::AppHandle;

/// 获取族谱概览统计
/// 
/// 获取指定族谱的整体统计信息，包括总人数、家庭数量、
/// 事件数量、媒体文件数量等基础指标。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 包含概览统计信息的JSON对象
/// * `Err(String)` - 统计失败的错误信息
#[tauri::command]
pub async fn get_overview_stats(app_handle: AppHandle, genealogy_id: String) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = StatsService::new(db);
    let stats = service.get_overview_stats().await.map_err(convert_error)?;
    to_json_value(stats)
}

/// 获取家庭统计信息
/// 
/// 获取指定家庭的统计信息，包括家庭成员数量、世代信息、
/// 子女数量等家庭结构数据。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// * `family_id` - 家庭的 UUID 字符串
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 包含家庭统计信息的JSON对象
/// * `Err(String)` - 统计失败的错误信息
#[tauri::command]
pub async fn get_family_stats(
    app_handle: AppHandle,
    genealogy_id: String,
    family_id: String,
) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = StatsService::new(db);
    let family_uuid = parse_uuid(&family_id)?;
    let stats = service.get_family_stats(family_uuid).await.map_err(convert_error)?;
    to_json_value(stats)
}

/// 获取媒体文件统计
/// 
/// 获取族谱中媒体文件的统计信息，包括各类型媒体的数量、
/// 总存储大小、最近添加的媒体等信息。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 包含媒体统计信息的JSON对象
/// * `Err(String)` - 统计失败的错误信息
#[tauri::command]
pub async fn get_media_stats(app_handle: AppHandle, genealogy_id: String) -> Result<serde_json::Value> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = StatsService::new(db);
    let stats = service.get_media_stats().await.map_err(convert_error)?;
    to_json_value(stats)
}

/// 获取事件类型统计
/// 
/// 获取族谱中各种类型事件的统计信息，如出生事件数量、
/// 婚姻事件数量、死亡事件数量等。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 各种事件类型的统计信息列表
/// * `Err(String)` - 统计失败的错误信息
#[tauri::command]
pub async fn get_event_type_stats(app_handle: AppHandle, genealogy_id: String) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = StatsService::new(db);
    let stats = service.get_event_type_stats().await.map_err(convert_error)?;
    let json_stats: std::result::Result<Vec<serde_json::Value>, String> = stats
        .into_iter()
        .map(|s| to_json_value(s))
        .collect();
    json_stats
}

/// 获取出生趋势统计
/// 
/// 分析族谱中人员的出生趋势，按年份或年代统计出生人数，
/// 用于了解家族的人口增长模式。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 按时间排列的出生趋势数据
/// * `Err(String)` - 统计失败的错误信息
#[tauri::command]
pub async fn get_birth_trends(app_handle: AppHandle, genealogy_id: String) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = StatsService::new(db);
    let trends = service.get_birth_trends().await.map_err(convert_error)?;
    let json_trends: std::result::Result<Vec<serde_json::Value>, String> = trends
        .into_iter()
        .map(|t| to_json_value(t))
        .collect();
    json_trends
}

/// 获取年龄分布统计
/// 
/// 分析族谱中人员的年龄分布情况，包括不同年龄段的人数统计，
/// 用于了解家族的年龄结构。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 按年龄段分组的人数分布数据
/// * `Err(String)` - 统计失败的错误信息
#[tauri::command]
pub async fn get_age_distribution(app_handle: AppHandle, genealogy_id: String) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = StatsService::new(db);
    let distribution = service.get_age_distribution().await.map_err(convert_error)?;
    let json_distribution: std::result::Result<Vec<serde_json::Value>, String> = distribution
        .into_iter()
        .map(|d| to_json_value(d))
        .collect();
    json_distribution
}

/// 获取地理位置统计
/// 
/// 分析族谱中人员的地理分布情况，统计不同地区的人员数量，
/// 用于了解家族的地域分布特点。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 按地理位置分组的人员分布数据
/// * `Err(String)` - 统计失败的错误信息
#[tauri::command]
pub async fn get_location_stats(app_handle: AppHandle, genealogy_id: String) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = StatsService::new(db);
    let stats = service.get_location_stats().await.map_err(convert_error)?;
    let json_stats: std::result::Result<Vec<serde_json::Value>, String> = stats
        .into_iter()
        .map(|s| to_json_value(s))
        .collect();
    json_stats
}

/// 获取家族增长趋势
/// 
/// 分析家族规模的历史增长趋势，按时间段统计家族成员的增长情况，
/// 用于了解家族发展的历史轨迹。
/// 
/// # 参数
/// * `genealogy_id` - 族谱的 ID 字符串
/// 
/// # 返回值
/// * `Ok(Vec<serde_json::Value>)` - 按时间排列的家族增长趋势数据
/// * `Err(String)` - 统计失败的错误信息
#[tauri::command]
pub async fn get_growth_trends(app_handle: AppHandle, genealogy_id: String) -> Result<Vec<serde_json::Value>> {
    let db = get_project_db_connection(&app_handle, &genealogy_id).await?;
    let service = StatsService::new(db);
    let trends = service.get_growth_trends().await.map_err(convert_error)?;
    let json_trends: std::result::Result<Vec<serde_json::Value>, String> = trends
        .into_iter()
        .map(|t| to_json_value(t))
        .collect();
    json_trends
}

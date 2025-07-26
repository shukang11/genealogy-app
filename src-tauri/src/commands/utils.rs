//! 通用工具模块
//! 
//! 为 Tauri 命令提供通用的工具函数和类型定义，包括：
//! - 错误处理和类型转换
//! - 数据库连接管理
//! - UUID 解析和验证
//! - JSON 序列化工具

use genealogy_core::{errors::GenealogyError, get_db_conn};
use uuid::Uuid;

/// Tauri 兼容的结果类型
/// 
/// 使用 String 作为错误类型以确保与 Tauri IPC 系统的兼容性
pub type Result<T> = std::result::Result<T, String>;

/// 族谱树构建方向枚举
/// 
/// 定义在构建家族树时的查询方向
#[derive(Debug, Clone, Copy)]
pub enum TreeDirection {
    /// 祖先方向（向上追溯）
    Ancestors,
    /// 后代方向（向下追溯）
    Descendants,
    /// 双向（同时包含祖先和后代）
    Both,
}

impl TreeDirection {
    /// 从字符串解析树构建方向
    /// 
    /// # 参数
    /// * `s` - 方向字符串 ("ancestors", "descendants", "both")
    /// 
    /// # 返回值
    /// * `Ok(TreeDirection)` - 成功解析的方向
    /// * `Err(String)` - 解析失败的错误信息
    pub fn from_string(s: &str) -> Result<Self> {
        match s {
            "ancestors" => Ok(TreeDirection::Ancestors),
            "descendants" => Ok(TreeDirection::Descendants),
            "both" => Ok(TreeDirection::Both),
            _ => Err("Invalid tree direction".to_string()),
        }
    }
}

/// 获取项目数据库连接
/// 
/// 根据项目 ID 创建对应的 SQLite 数据库连接。
/// 数据库文件存储在 projects/{project_id}.db 路径下。
/// 
/// # 参数
/// * `project_id` - 项目唯一标识符
/// 
/// # 返回值
/// * `Ok(DBConnection)` - 成功建立的数据库连接
/// * `Err(String)` - 连接失败的错误信息
pub async fn get_project_db_connection(project_id: &str) -> Result<genealogy_core::DBConnection> {
    let db_path = format!("projects/{}.db", project_id);
    get_db_conn(format!("sqlite://{}?mode=rwc", db_path))
        .await
        .map_err(|e| format!("Database connection failed: {}", e))
}

/// 解析字符串为 UUID
/// 
/// 将字符串形式的 ID 转换为 UUID 类型，用于数据库查询
/// 
/// # 参数
/// * `id` - 字符串形式的 UUID
/// 
/// # 返回值
/// * `Ok(Uuid)` - 成功解析的 UUID
/// * `Err(String)` - 解析失败的错误信息
pub fn parse_uuid(id: &str) -> Result<Uuid> {
    Uuid::parse_str(id).map_err(|_| format!("Invalid UUID: {}", id))
}

/// 将值序列化为 JSON
/// 
/// 提供统一的 JSON 序列化功能，包含适当的错误处理
/// 
/// # 参数
/// * `value` - 需要序列化的值（必须实现 Serialize trait）
/// 
/// # 返回值
/// * `Ok(serde_json::Value)` - 序列化后的 JSON 值
/// * `Err(String)` - 序列化失败的错误信息
pub fn to_json_value<T: serde::Serialize>(value: T) -> Result<serde_json::Value> {
    serde_json::to_value(value).map_err(|e| format!("JSON serialization failed: {}", e))
}

/// 将 GenealogyError 转换为字符串
/// 
/// 为了 Tauri IPC 兼容性，将核心库的错误类型转换为字符串
/// 
/// # 参数
/// * `error` - 核心库的错误类型
/// 
/// # 返回值
/// * `String` - 错误的字符串表示
pub fn convert_error(error: GenealogyError) -> String {
    error.to_string()
}

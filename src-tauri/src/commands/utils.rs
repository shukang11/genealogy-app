//! 通用工具模块
//! 
//! 为 Tauri 命令提供通用的工具函数和类型定义，包括：
//! - 错误处理和类型转换
//! - 数据库连接管理
//! - UUID 解析和验证
//! - JSON 序列化工具

use genealogy_core::{errors::GenealogyError, get_db_conn};
use uuid::Uuid;
use tauri::{Manager, AppHandle};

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
/// 数据库文件存储在 Tauri 应用数据目录的 databases/{project_id}.db 路径下。
/// 
/// # 参数
/// * `app_handle` - Tauri 应用句柄，用于获取应用数据目录
/// * `project_id` - 项目唯一标识符
/// 
/// # 返回值
/// * `Ok(DBConnection)` - 成功建立的数据库连接
/// * `Err(String)` - 连接失败的错误信息
pub async fn get_project_db_connection(app_handle: &AppHandle, project_id: &str) -> Result<genealogy_core::DBConnection> {
    use std::fs;
    
    // 获取应用数据目录
    let app_data_dir = app_handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data directory: {}", e))?;
    
    // 创建数据库目录
    let db_dir = app_data_dir.join("databases");
    if let Err(e) = fs::create_dir_all(&db_dir) {
        return Err(format!("Failed to create database directory: {}", e));
    }
    
    // 构建数据库文件路径
    let db_path = db_dir.join(format!("{}.db", project_id));
    let db_path_str = db_path.to_string_lossy();
    
    println!("App data directory: {}", app_data_dir.display());
    println!("Database directory: {}", db_dir.display());
    println!("Connecting to database: {}", db_path_str);
    
    match get_db_conn(format!("sqlite://{}?mode=rwc", db_path_str)).await {
        Ok(conn) => {
            println!("Database connection successful");
            
            // 现在所有数据都存储在 main 数据库中
            if project_id == "main" {
                ensure_main_database_schema(&conn).await?;
            }
            
            Ok(conn)
        }
        Err(e) => {
            let error_msg = format!("Database connection failed: {}", e);
            println!("{}", error_msg);
            Err(error_msg)
        }
    }
}

/// 确保主数据库包含projects表
async fn ensure_main_database_schema(conn: &genealogy_core::DBConnection) -> Result<()> {
    use sea_orm::{ConnectionTrait, Statement};
    
    let create_projects_table = r#"
        CREATE TABLE IF NOT EXISTS projects (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT,
            database_path TEXT NOT NULL,
            thumbnail TEXT,
            last_opened_at DATETIME,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            total_genealogies INTEGER NOT NULL DEFAULT 0,
            total_persons INTEGER NOT NULL DEFAULT 0,
            total_families INTEGER NOT NULL DEFAULT 0,
            total_events INTEGER NOT NULL DEFAULT 0,
            total_media INTEGER NOT NULL DEFAULT 0
        )
    "#;
    
    let create_genealogies_table = r#"
        CREATE TABLE IF NOT EXISTS genealogies (
            id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL,
            name TEXT NOT NULL,
            description TEXT,
            root_person_id TEXT,
            thumbnail TEXT,
            last_opened_at DATETIME,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            total_persons INTEGER NOT NULL DEFAULT 0,
            total_families INTEGER NOT NULL DEFAULT 0,
            total_events INTEGER NOT NULL DEFAULT 0,
            total_media INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        )
    "#;
    
    let create_genealogies_index = r#"
        CREATE INDEX IF NOT EXISTS idx_genealogies_project_id ON genealogies(project_id)
    "#;
    
    conn.execute(Statement::from_string(sea_orm::DatabaseBackend::Sqlite, create_projects_table.to_string()))
        .await
        .map_err(|e| format!("Failed to create projects table: {}", e))?;
    
    conn.execute(Statement::from_string(sea_orm::DatabaseBackend::Sqlite, create_genealogies_table.to_string()))
        .await
        .map_err(|e| format!("Failed to create genealogies table: {}", e))?;
        
    conn.execute(Statement::from_string(sea_orm::DatabaseBackend::Sqlite, create_genealogies_index.to_string()))
        .await
        .map_err(|e| format!("Failed to create genealogies index: {}", e))?;
    
    println!("Main database schema ensured");
    Ok(())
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

/// 获取应用数据目录路径
/// 
/// 返回 Tauri 应用的数据目录路径，用于前端显示和调试
/// 
/// # 参数
/// * `app_handle` - Tauri 应用句柄
/// 
/// # 返回值
/// * `Ok(String)` - 应用数据目录路径
/// * `Err(String)` - 获取失败的错误信息
#[tauri::command]
pub async fn get_app_data_dir(app_handle: AppHandle) -> Result<String> {
    let app_data_dir = app_handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data directory: {}", e))?;
    
    let path_str = app_data_dir.to_string_lossy().to_string();
    println!("App data directory requested: {}", path_str);
    
    Ok(path_str)
}

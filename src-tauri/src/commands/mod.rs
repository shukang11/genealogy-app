//! Tauri 命令模块
//! 
//! 这个模块包含了所有的 Tauri 命令实现，为前端提供完整的族谱管理 API。
//! 模块采用分层架构，每个子模块专注于特定的功能域。
//! 
//! # 模块结构
//! 
//! ## 核心功能模块
//! - [`utils`] - 通用工具函数和类型定义
//! - [`project`] - 项目和族谱管理命令
//! - [`person`] - 人员信息管理命令
//! - [`relationship`] - 关系管理命令
//! - [`event`] - 事件管理命令
//! - [`family`] - 家庭管理命令
//! 
//! ## 扩展功能模块
//! - [`media`] - 媒体文件管理命令
//! - [`search`] - 搜索功能命令
//! - [`stats`] - 统计分析命令
//! - [`family_tree`] - 家族树构建命令
//! - [`export`] - 导出功能命令
//! 
//! # 架构特点
//! 
//! - **统一错误处理**：所有命令使用统一的 `Result<T>` 类型和错误转换
//! - **数据库连接管理**：通过 `utils` 模块统一管理数据库连接
//! - **JSON 序列化**：所有数据通过 JSON 格式在前后端间传输
//! - **UUID 处理**：统一的 UUID 解析和验证机制
//! 
//! # 使用示例
//! 
//! 所有的命令函数都会被重新导出，可以直接在 Tauri 应用中使用：
//! 
//! ```rust
//! use crate::commands::*;
//! 
//! // 在 tauri::Builder 中注册命令
//! tauri::Builder::default()
//!     .invoke_handler(tauri::generate_handler![
//!         create_project,
//!         get_projects,
//!         create_person,
//!         // ... 其他命令
//!     ])
//! ```

pub mod utils;
pub mod project;
pub mod person;
pub mod relationship;
pub mod event;
pub mod family;
pub mod media;
pub mod search;
pub mod stats;
pub mod family_tree;
pub mod export;

// 重新导出所有命令函数，便于在主应用中访问
pub use utils::*;
pub use project::*;
pub use person::*;
pub use relationship::*;
pub use event::*;
pub use family::*;
pub use media::*;
pub use search::*;
pub use stats::*;
pub use family_tree::*;
pub use export::*;
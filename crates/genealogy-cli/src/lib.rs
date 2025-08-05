pub mod commands;
pub mod config;
pub mod utils;
pub mod interactive;

// 导出常用类型和函数
pub use config::ProjectConfig;
pub use interactive::InteractiveSession;

/// CLI版本信息
pub const VERSION: &str = env!("CARGO_PKG_VERSION");
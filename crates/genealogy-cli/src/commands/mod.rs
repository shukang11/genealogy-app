//! 命令模块
//! 
//! 提供所有 CLI 命令的实现，支持模块化和互相调用

pub mod init;
pub mod import;
pub mod validate;
pub mod export;
pub mod stats;
pub mod list;

// 重新导出所有命令处理函数
pub use init::handle_init;
pub use import::handle_import;
pub use validate::handle_validate;
pub use export::handle_export;
pub use stats::handle_stats;
pub use list::handle_list;

// 公共类型和辅助函数
use anyhow::Result;
use std::path::PathBuf;

/// 工作区统计信息
#[derive(Debug, Clone)]
pub struct WorkspaceStats {
    pub sql_files: usize,
    pub image_files: usize,
    pub text_files: usize,
    pub config_available: bool,
}

/// 收集工作区统计信息
pub fn collect_workspace_stats(workspace: &PathBuf) -> Result<WorkspaceStats> {
    let mut sql_files = 0;
    let mut image_files = 0;
    let mut text_files = 0;
    let config_available;

    // 统计 SQL 文件
    let sql_dir = workspace.join("structured-sql");
    if sql_dir.exists() {
        sql_files = walkdir::WalkDir::new(&sql_dir)
            .into_iter()
            .filter_map(|e| e.ok())
            .filter(|e| e.path().extension().and_then(|s| s.to_str()) == Some("sql"))
            .count();
    }

    // 统计图片文件
    let inputs_dir = workspace.join("inputs");
    if inputs_dir.exists() {
        image_files = walkdir::WalkDir::new(&inputs_dir)
            .into_iter()
            .filter_map(|e| e.ok())
            .filter(|e| {
                if let Some(ext) = e.path().extension().and_then(|s| s.to_str()) {
                    matches!(ext.to_lowercase().as_str(), "jpg" | "jpeg" | "png" | "gif")
                } else {
                    false
                }
            })
            .count();
    }

    // 统计文本文件
    let text_dir = workspace.join("text-conversion");
    if text_dir.exists() {
        text_files = walkdir::WalkDir::new(&text_dir)
            .into_iter()
            .filter_map(|e| e.ok())
            .filter(|e| e.path().extension().and_then(|s| s.to_str()) == Some("txt"))
            .count();
    }

    // 检查配置文件
    let config_dir = workspace.join("genealogy-config");
    config_available = config_dir.exists() && config_dir.join("genealogy-master.yaml").exists();

    Ok(WorkspaceStats {
        sql_files,
        image_files,
        text_files,
        config_available,
    })
}

use walkdir;
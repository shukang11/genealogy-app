//! 数据验证命令模块
//! 
//! 负责验证数据库中族谱数据的完整性和一致性，以及SQL文件的导入验证

pub mod basic_validation;
pub mod import_validation;
pub mod schema_validation;
pub mod business_validation;

use anyhow::Result;
use std::path::PathBuf;

pub use import_validation::{handle_validate_import, ImportValidationOptions};

/// 验证数据完整性的主入口
/// 
/// # 参数
/// - `workspace`: 工作目录路径
/// - `scope`: 验证范围（all, relationships, generations, names, import）
pub async fn handle_validate(workspace: &PathBuf, scope: &str) -> Result<()> {
    match scope {
        "import" => {
            // 处理SQL导入验证
            let options = ImportValidationOptions {
                sql_dir: workspace.join("workspace/structured-sql"),
                dry_run: true,
                verbose: true,
            };
            handle_validate_import(workspace, options).await
        }
        _ => {
            // 处理基础数据验证
            basic_validation::handle_basic_validate(workspace, scope).await
        }
    }
}
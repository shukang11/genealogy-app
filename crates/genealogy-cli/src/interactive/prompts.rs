use anyhow::Result;
use inquire::{Text, Confirm};
use std::path::Path;

/// 提示用户输入项目信息
pub fn prompt_for_project_info() -> Result<(String, Option<String>)> {
    let name = Text::new("项目名称:")
        .with_help_message("输入您的族谱项目名称")
        .prompt()?;
    
    let description = Text::new("项目描述 (可选):")
        .with_help_message("输入项目的简短描述")
        .with_default("")
        .prompt()?;
    
    let description = if description.trim().is_empty() {
        None
    } else {
        Some(description)
    };
    
    Ok((name, description))
}

/// 提示用户输入文件或目录路径
pub fn prompt_for_path(prompt_text: &str, default_path: &Path) -> Result<String> {
    let default_str = default_path.to_string_lossy().to_string();
    
    let path = Text::new(&format!("{}:", prompt_text))
        .with_help_message("输入文件或目录的完整路径")
        .with_default(&default_str)
        .prompt()?;
    
    Ok(path)
}

/// 确认操作
pub fn confirm_action(message: &str) -> Result<bool> {
    let confirmed = Confirm::new(message)
        .with_default(false)
        .prompt()?;
    
    Ok(confirmed)
}

/// 提示选择多个选项中的一个
pub fn select_from_options(prompt: &str, options: Vec<&str>) -> Result<String> {
    let selection = inquire::Select::new(prompt, options)
        .prompt()?;
    
    Ok(selection.to_string())
}
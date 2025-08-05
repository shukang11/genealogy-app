use anyhow::Result;
use console::style;
use inquire::{Select, Confirm};
use std::path::Path;

use super::menu::{MainMenu, MenuItem};
use super::prompts::{prompt_for_path, prompt_for_project_info};
use crate::commands::{database, convert, validate, init, project};

pub struct InteractiveSession {
    workspace: String,
    current_project: Option<String>,
}

impl InteractiveSession {
    pub fn new(workspace: &str) -> Self {
        Self {
            workspace: workspace.to_string(),
            current_project: None,
        }
    }
    
    pub async fn run(&mut self) -> Result<()> {
        loop {
            // 显示当前状态
            self.show_status();
            
            // 显示主菜单
            let menu = MainMenu::new();
            let selection = Select::new("请选择操作:", menu.get_items())
                .prompt()?;
            
            // 处理用户选择
            match self.handle_selection(selection).await {
                Ok(should_continue) => {
                    if !should_continue {
                        break;
                    }
                }
                Err(e) => {
                    println!("{} {}", style("❌ 错误:").red(), e);
                    println!();
                    
                    // 询问是否继续
                    let continue_prompt = Confirm::new("是否继续?")
                        .with_default(true)
                        .prompt()?;
                    
                    if !continue_prompt {
                        break;
                    }
                }
            }
            
            // 暂停一下让用户看到结果
            println!();
            let _ = inquire::Text::new("按 Enter 继续...")
                .with_default("")
                .prompt();
            println!();
        }
        
        println!("{}", style("👋 感谢使用族谱数据处理工具！").green());
        Ok(())
    }
    
    fn show_status(&self) {
        println!("{}", style("📍 当前状态").bold());
        println!("工作目录: {}", style(&self.workspace).cyan());
        
        if let Some(project) = &self.current_project {
            println!("当前项目: {}", style(project).green());
        } else {
            println!("当前项目: {}", style("未选择").dim());
        }
        println!();
    }
    
    async fn handle_selection(&mut self, item: MenuItem) -> Result<bool> {
        match item {
            MenuItem::InitProject => self.handle_init_project().await?,
            MenuItem::SelectProject => self.handle_select_project().await?,
            MenuItem::CreateDatabase => self.handle_create_database().await?,
            MenuItem::VerifyDatabase => self.handle_verify_database().await?,
            MenuItem::ConvertToConfig => self.handle_convert_to_config().await?,
            MenuItem::ValidateData => self.handle_validate_data().await?,
            MenuItem::ExportData => self.handle_export_data().await?,
            MenuItem::ProjectManagement => self.handle_project_management().await?,
            MenuItem::Exit => return Ok(false),
        }
        Ok(true)
    }
    
    async fn handle_init_project(&mut self) -> Result<()> {
        println!("{}", style("🆕 初始化新项目").bold().blue());
        
        let (name, description) = prompt_for_project_info()?;
        
        init::handle_init(name.clone(), description, &self.workspace).await?;
        
        // 设置为当前项目
        self.current_project = Some(name);
        
        Ok(())
    }
    
    async fn handle_select_project(&mut self) -> Result<()> {
        println!("{}", style("📁 选择项目").bold().blue());
        
        // 扫描工作目录中的项目
        let projects = self.scan_projects()?;
        
        if projects.is_empty() {
            println!("未找到任何项目。请先初始化一个项目。");
            return Ok(());
        }
        
        let selection = Select::new("选择项目:", projects.clone())
            .prompt()?;
        
        self.current_project = Some(selection);
        println!("已选择项目: {}", style(self.current_project.as_ref().unwrap()).green());
        
        Ok(())
    }
    
    async fn handle_create_database(&mut self) -> Result<()> {
        println!("{}", style("🗄️  创建数据库").bold().blue());
        
        let project_name = match &self.current_project {
            Some(name) => name,
            None => {
                println!("请先选择一个项目");
                return Ok(());
            }
        };
        
        let project_dir = Path::new(&self.workspace).join(project_name);
        let sql_dir = prompt_for_path("SQL脚本目录", &project_dir.join("structured-sql"))?;
        let db_path = prompt_for_path("数据库文件路径", &project_dir.join("genealogy.db"))?;
        
        database::handle_create_database(&sql_dir, &db_path).await?;
        
        Ok(())
    }
    
    async fn handle_verify_database(&mut self) -> Result<()> {
        println!("{}", style("✅ 验证数据库").bold().blue());
        
        let project_name = match &self.current_project {
            Some(name) => name,
            None => {
                println!("请先选择一个项目");
                return Ok(());
            }
        };
        
        let project_dir = Path::new(&self.workspace).join(project_name);
        let db_path = prompt_for_path("数据库文件路径", &project_dir.join("genealogy.db"))?;
        
        database::handle_verify_database(&db_path).await?;
        
        Ok(())
    }
    
    async fn handle_convert_to_config(&mut self) -> Result<()> {
        println!("{}", style("📄 转换为YAML配置").bold().blue());
        
        let project_name = match &self.current_project {
            Some(name) => name,
            None => {
                println!("请先选择一个项目");
                return Ok(());
            }
        };
        
        let project_dir = Path::new(&self.workspace).join(project_name);
        let input_dir = prompt_for_path("SQL目录", &project_dir.join("structured-sql"))?;
        let output_dir = prompt_for_path("YAML输出目录", &project_dir.join("genealogy-config"))?;
        
        convert::handle_sql_to_config(&input_dir, &output_dir).await?;
        
        Ok(())
    }
    
    async fn handle_validate_data(&mut self) -> Result<()> {
        println!("{}", style("🔍 验证数据").bold().blue());
        
        let path = prompt_for_path("要验证的路径", Path::new("."))?;
        validate::handle_validate(&path).await?;
        
        Ok(())
    }
    
    async fn handle_export_data(&mut self) -> Result<()> {
        println!("{}", style("📊 导出数据").bold().blue());
        println!("导出功能暂未实现");
        
        Ok(())
    }
    
    async fn handle_project_management(&mut self) -> Result<()> {
        println!("{}", style("📋 项目管理").bold().blue());
        
        let options = vec![
            "列出所有项目",
            "创建新项目", 
            "导入现有数据",
            "返回主菜单"
        ];
        
        let selection = Select::new("选择操作:", options)
            .prompt()?;
        
        match selection {
            "列出所有项目" => project::handle_list().await?,
            "创建新项目" => {
                let (name, _) = prompt_for_project_info()?;
                project::handle_create(&name, None).await?;
            }
            "导入现有数据" => {
                let source = prompt_for_path("数据源路径", Path::new("."))?;
                let name = inquire::Text::new("项目名称:").prompt()?;
                project::handle_import(&source, &name).await?;
            }
            _ => {}
        }
        
        Ok(())
    }
    
    fn scan_projects(&self) -> Result<Vec<String>> {
        let mut projects = Vec::new();
        
        // 扫描工作目录寻找项目
        if let Ok(entries) = std::fs::read_dir(&self.workspace) {
            for entry in entries {
                if let Ok(entry) = entry {
                    let path = entry.path();
                    if path.is_dir() {
                        // 检查是否包含项目配置文件
                        let config_file = path.join("genealogy-project.yaml");
                        if config_file.exists() {
                            if let Some(name) = path.file_name() {
                                projects.push(name.to_string_lossy().to_string());
                            }
                        }
                    }
                }
            }
        }
        
        Ok(projects)
    }
}
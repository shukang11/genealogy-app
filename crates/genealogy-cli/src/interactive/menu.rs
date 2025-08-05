use std::fmt::Display;

#[derive(Debug, Clone)]
pub enum MenuItem {
    InitProject,
    SelectProject,
    CreateDatabase,
    VerifyDatabase,
    ConvertToConfig,
    ValidateData,
    ExportData,
    ProjectManagement,
    Exit,
}

impl Display for MenuItem {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let text = match self {
            MenuItem::InitProject => "🆕 初始化新项目",
            MenuItem::SelectProject => "📁 选择/切换项目", 
            MenuItem::CreateDatabase => "🗄️  从SQL创建数据库",
            MenuItem::VerifyDatabase => "✅ 验证数据库数据",
            MenuItem::ConvertToConfig => "📄 转换为YAML配置",
            MenuItem::ValidateData => "🔍 验证数据文件",
            MenuItem::ExportData => "📊 导出数据",
            MenuItem::ProjectManagement => "📋 项目管理",
            MenuItem::Exit => "🚪 退出",
        };
        write!(f, "{}", text)
    }
}

pub struct MainMenu;

impl MainMenu {
    pub fn new() -> Self {
        Self
    }
    
    pub fn get_items(&self) -> Vec<MenuItem> {
        vec![
            MenuItem::InitProject,
            MenuItem::SelectProject,
            MenuItem::CreateDatabase,
            MenuItem::VerifyDatabase,
            MenuItem::ConvertToConfig,
            MenuItem::ValidateData,
            MenuItem::ExportData,
            MenuItem::ProjectManagement,
            MenuItem::Exit,
        ]
    }
}
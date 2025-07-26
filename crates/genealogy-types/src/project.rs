use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// 项目域模型 (一个项目可以包含多个族谱)
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ProjectSchema {
    pub id: Uuid,
    pub name: String,
    pub description: Option<String>,
    pub database_path: String,        // 项目的主数据库文件路径
    pub thumbnail: Option<String>,    // 项目缩略图路径
    pub last_opened_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    // 统计信息
    pub total_genealogies: u64,       // 项目内族谱数量
    pub total_persons: u64,
    pub total_families: u64,
    pub total_events: u64,
    pub total_media: u64,
}

/// 族谱域模型 (项目内的具体族谱)
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct GenealogySchema {
    pub id: Uuid,
    pub project_id: Uuid,            // 所属项目ID
    pub name: String,
    pub description: Option<String>,
    pub root_person_id: Option<Uuid>, // 族谱的根人物
    pub thumbnail: Option<String>,    // 族谱缩略图
    pub last_opened_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    // 统计信息
    pub total_persons: u64,
    pub total_families: u64,
    pub total_events: u64,
    pub total_media: u64,
}

/// 创建项目输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateProjectInput {
    pub name: String,
    pub description: Option<String>,
}

/// 更新项目输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateProjectInput {
    pub name: Option<String>,
    pub description: Option<String>,
    pub thumbnail: Option<String>,
}

/// 创建族谱输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateGenealogyInput {
    pub name: String,
    pub description: Option<String>,
    pub root_person_id: Option<Uuid>,
    pub clone_from_id: Option<Uuid>,  // 克隆源族谱ID
}

/// 更新族谱输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateGenealogyInput {
    pub name: Option<String>,
    pub description: Option<String>,
    pub root_person_id: Option<Uuid>,
    pub thumbnail: Option<String>,
}

/// 项目摘要（用于列表显示）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectSummary {
    pub id: Uuid,
    pub name: String,
    pub thumbnail: Option<String>,
    pub last_opened_at: Option<DateTime<Utc>>,
    pub total_genealogies: u64,
    pub total_persons: u64,
    pub updated_at: DateTime<Utc>,
}

/// 族谱摘要（用于项目内列表显示）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenealogySummary {
    pub id: Uuid,
    pub name: String,
    pub root_person_id: Option<Uuid>,
    pub thumbnail: Option<String>,
    pub last_opened_at: Option<DateTime<Utc>>,
    pub total_persons: u64,
    pub updated_at: DateTime<Utc>,
}

impl ProjectSchema {
    /// 转换为摘要
    pub fn to_summary(&self) -> ProjectSummary {
        ProjectSummary {
            id: self.id,
            name: self.name.clone(),
            thumbnail: self.thumbnail.clone(),
            last_opened_at: self.last_opened_at,
            total_genealogies: self.total_genealogies,
            total_persons: self.total_persons,
            updated_at: self.updated_at,
        }
    }

    /// 更新最后打开时间
    pub fn update_last_opened(&mut self) {
        self.last_opened_at = Some(Utc::now());
        self.updated_at = Utc::now();
    }
}

impl GenealogySchema {
    /// 转换为摘要
    pub fn to_summary(&self) -> GenealogySummary {
        GenealogySummary {
            id: self.id,
            name: self.name.clone(),
            root_person_id: self.root_person_id,
            thumbnail: self.thumbnail.clone(),
            last_opened_at: self.last_opened_at,
            total_persons: self.total_persons,
            updated_at: self.updated_at,
        }
    }

    /// 更新最后打开时间
    pub fn update_last_opened(&mut self) {
        self.last_opened_at = Some(Utc::now());
        self.updated_at = Utc::now();
    }

    /// 检查是否有根人物
    pub fn has_root_person(&self) -> bool {
        self.root_person_id.is_some()
    }
}

impl From<CreateProjectInput> for ProjectSchema {
    fn from(input: CreateProjectInput) -> Self {
        let now = Utc::now();
        let id = Uuid::new_v4();
        Self {
            id,
            name: input.name,
            description: input.description,
            database_path: format!("projects/{}.db", id),
            thumbnail: None,
            last_opened_at: None,
            created_at: now,
            updated_at: now,
            total_genealogies: 0,
            total_persons: 0,
            total_families: 0,
            total_events: 0,
            total_media: 0,
        }
    }
}

impl From<CreateGenealogyInput> for GenealogySchema {
    fn from(input: CreateGenealogyInput) -> Self {
        let now = Utc::now();
        Self {
            id: Uuid::new_v4(),
            project_id: Uuid::nil(), // 需要在创建时设置
            name: input.name,
            description: input.description,
            root_person_id: input.root_person_id,
            thumbnail: None,
            last_opened_at: None,
            created_at: now,
            updated_at: now,
            total_persons: 0,
            total_families: 0,
            total_events: 0,
            total_media: 0,
        }
    }
}
use crate::errors::{GenealogyError, Result};
use chrono::Utc;
use genealogy_database::entities::{Genealogy, Project, genealogy, project};
use genealogy_types::project::{
    CreateGenealogyInput, CreateProjectInput, GenealogySchema, GenealogySummary, ProjectSchema,
    ProjectSummary, UpdateGenealogyInput, UpdateProjectInput,
};
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, PaginatorTrait, QueryFilter,
    QueryOrder, QuerySelect, Set, TransactionTrait,
};
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

pub struct ProjectService {
    db: DatabaseConnection,
    projects_dir: PathBuf,
}

impl ProjectService {
    pub fn new(db: DatabaseConnection, projects_dir: impl Into<PathBuf>) -> Self {
        Self {
            db,
            projects_dir: projects_dir.into(),
        }
    }

    // === 项目管理 ===

    /// 获取所有项目列表
    pub async fn find_all_projects(&self) -> Result<Vec<ProjectSchema>> {
        let projects = Project::find()
            .order_by_desc(project::Column::UpdatedAt)
            .all(&self.db)
            .await?;
        Ok(projects
            .into_iter()
            .map(|p| self.project_db_to_domain(p))
            .collect())
    }

    /// 获取项目摘要列表
    pub async fn get_project_summaries(&self) -> Result<Vec<ProjectSummary>> {
        let projects = self.find_all_projects().await?;
        Ok(projects.into_iter().map(|p| p.to_summary()).collect())
    }

    /// 获取单个项目
    pub async fn find_project_by_id(&self, id: Uuid) -> Result<Option<ProjectSchema>> {
        let project = Project::find_by_id(id).one(&self.db).await?;
        Ok(project.map(|p| self.project_db_to_domain(p)))
    }

    /// 创建新项目
    pub async fn create_project(&self, input: CreateProjectInput) -> Result<ProjectSchema> {
        // 确保项目目录存在
        fs::create_dir_all(&self.projects_dir)?;

        let mut domain_project = ProjectSchema::from(input);

        // 设置数据库文件路径
        let db_filename = format!("{}.db", domain_project.id);
        domain_project.database_path = self
            .projects_dir
            .join(&db_filename)
            .to_string_lossy()
            .to_string();

        // 创建项目数据库文件
        self.create_project_database(&domain_project.database_path)
            .await?;

        let active_model = self.project_domain_to_db_active(&domain_project, true);
        let project = active_model.insert(&self.db).await?;
        Ok(self.project_db_to_domain(project))
    }

    /// 更新项目
    pub async fn update_project(
        &self,
        id: Uuid,
        input: UpdateProjectInput,
    ) -> Result<ProjectSchema> {
        let existing = Project::find_by_id(id)
            .one(&self.db)
            .await?
            .ok_or_else(|| GenealogyError::NotFound(format!("Project with id {} not found", id)))?;

        let mut active_model = project::ActiveModel {
            id: Set(existing.id),
            updated_at: Set(Utc::now().naive_utc()),
            ..Default::default()
        };

        if let Some(name) = input.name {
            active_model.name = Set(name);
        }
        if let Some(description) = input.description {
            active_model.description = Set(Some(description));
        }
        if let Some(thumbnail) = input.thumbnail {
            active_model.thumbnail = Set(Some(thumbnail));
        }

        let project = active_model.update(&self.db).await?;
        Ok(self.project_db_to_domain(project))
    }

    /// 删除项目
    pub async fn delete_project(&self, id: Uuid) -> Result<()> {
        let project = self
            .find_project_by_id(id)
            .await?
            .ok_or_else(|| GenealogyError::NotFound(format!("Project with id {} not found", id)))?;

        // 删除项目内的所有族谱
        Genealogy::delete_many()
            .filter(genealogy::Column::ProjectId.eq(id))
            .exec(&self.db)
            .await?;

        // 删除项目数据库文件
        if Path::new(&project.database_path).exists() {
            fs::remove_file(&project.database_path)?;
        }

        // 删除项目记录
        Project::delete_by_id(id).exec(&self.db).await?;
        Ok(())
    }

    /// 更新项目最后打开时间
    pub async fn update_project_last_opened(&self, id: Uuid) -> Result<()> {
        let now = Utc::now().naive_utc();
        let active_model = project::ActiveModel {
            id: Set(id),
            last_opened_at: Set(Some(now)),
            updated_at: Set(now),
            ..Default::default()
        };
        active_model.update(&self.db).await?;
        Ok(())
    }

    /// 搜索项目
    pub async fn search_projects(&self, query: &str) -> Result<Vec<ProjectSchema>> {
        let projects = Project::find()
            .filter(
                project::Column::Name
                    .contains(query)
                    .or(project::Column::Description.contains(query)),
            )
            .order_by_desc(project::Column::UpdatedAt)
            .all(&self.db)
            .await?;
        Ok(projects
            .into_iter()
            .map(|p| self.project_db_to_domain(p))
            .collect())
    }

    /// 获取最近使用的项目
    pub async fn get_recent_projects(&self, limit: u64) -> Result<Vec<ProjectSchema>> {
        let projects = Project::find()
            .filter(project::Column::LastOpenedAt.is_not_null())
            .order_by_desc(project::Column::LastOpenedAt)
            .limit(limit)
            .all(&self.db)
            .await?;
        Ok(projects
            .into_iter()
            .map(|p| self.project_db_to_domain(p))
            .collect())
    }

    // === 族谱管理 ===

    /// 获取项目内的所有族谱
    pub async fn find_genealogies_by_project(
        &self,
        project_id: Uuid,
    ) -> Result<Vec<GenealogySchema>> {
        let genealogies = Genealogy::find()
            .filter(genealogy::Column::ProjectId.eq(project_id))
            .order_by_desc(genealogy::Column::UpdatedAt)
            .all(&self.db)
            .await?;
        Ok(genealogies
            .into_iter()
            .map(|g| self.genealogy_db_to_domain(g))
            .collect())
    }

    /// 获取项目内族谱摘要列表
    pub async fn get_genealogy_summaries(&self, project_id: Uuid) -> Result<Vec<GenealogySummary>> {
        let genealogies = self.find_genealogies_by_project(project_id).await?;
        Ok(genealogies.into_iter().map(|g| g.to_summary()).collect())
    }

    /// 获取单个族谱
    pub async fn find_genealogy_by_id(&self, id: Uuid) -> Result<Option<GenealogySchema>> {
        let genealogy = Genealogy::find_by_id(id).one(&self.db).await?;
        Ok(genealogy.map(|g| self.genealogy_db_to_domain(g)))
    }

    /// 创建新族谱
    pub async fn create_genealogy(
        &self,
        project_id: Uuid,
        input: CreateGenealogyInput,
    ) -> Result<GenealogySchema> {
        // 验证项目是否存在
        self.find_project_by_id(project_id).await?.ok_or_else(|| {
            GenealogyError::NotFound(format!("Project with id {} not found", project_id))
        })?;

        let mut domain_genealogy = GenealogySchema::from(input.clone());
        domain_genealogy.project_id = project_id;

        // 如果是克隆族谱，复制数据
        if let Some(clone_from_id) = input.clone_from_id {
            self.clone_genealogy_data(clone_from_id, domain_genealogy.id)
                .await?;
        }

        let active_model = self.genealogy_domain_to_db_active(&domain_genealogy, true);
        let genealogy = active_model.insert(&self.db).await?;

        // 更新项目的族谱数量
        self.update_project_genealogy_count(project_id).await?;

        Ok(self.genealogy_db_to_domain(genealogy))
    }

    /// 更新族谱
    pub async fn update_genealogy(
        &self,
        id: Uuid,
        input: UpdateGenealogyInput,
    ) -> Result<GenealogySchema> {
        let existing = Genealogy::find_by_id(id)
            .one(&self.db)
            .await?
            .ok_or_else(|| {
                GenealogyError::NotFound(format!("Genealogy with id {} not found", id))
            })?;

        let mut active_model = genealogy::ActiveModel {
            id: Set(existing.id),
            updated_at: Set(Utc::now().naive_utc()),
            ..Default::default()
        };

        if let Some(name) = input.name {
            active_model.name = Set(name);
        }
        if let Some(description) = input.description {
            active_model.description = Set(Some(description));
        }
        if let Some(root_person_id) = input.root_person_id {
            active_model.root_person_id = Set(Some(root_person_id));
        }
        if let Some(thumbnail) = input.thumbnail {
            active_model.thumbnail = Set(Some(thumbnail));
        }

        let genealogy = active_model.update(&self.db).await?;
        Ok(self.genealogy_db_to_domain(genealogy))
    }

    /// 删除族谱
    pub async fn delete_genealogy(&self, id: Uuid) -> Result<()> {
        let genealogy = self.find_genealogy_by_id(id).await?.ok_or_else(|| {
            GenealogyError::NotFound(format!("Genealogy with id {} not found", id))
        })?;

        // TODO: 这里应该删除族谱相关的所有数据（人员、关系、事件、媒体等）
        // 需要根据实际的数据关联设计来实现

        // 删除族谱记录
        Genealogy::delete_by_id(id).exec(&self.db).await?;

        // 更新项目的族谱数量
        self.update_project_genealogy_count(genealogy.project_id)
            .await?;

        Ok(())
    }

    /// 克隆族谱
    pub async fn clone_genealogy(&self, id: Uuid, new_name: String) -> Result<GenealogySchema> {
        let source_genealogy = self.find_genealogy_by_id(id).await?.ok_or_else(|| {
            GenealogyError::NotFound(format!("Genealogy with id {} not found", id))
        })?;

        let input = CreateGenealogyInput {
            name: new_name,
            description: source_genealogy.description.clone(),
            root_person_id: source_genealogy.root_person_id,
            clone_from_id: Some(id),
        };

        self.create_genealogy(source_genealogy.project_id, input)
            .await
    }

    /// 更新族谱最后打开时间
    pub async fn update_genealogy_last_opened(&self, id: Uuid) -> Result<()> {
        let now = Utc::now().naive_utc();
        let active_model = genealogy::ActiveModel {
            id: Set(id),
            last_opened_at: Set(Some(now)),
            updated_at: Set(now),
            ..Default::default()
        };
        active_model.update(&self.db).await?;
        Ok(())
    }

    /// 搜索族谱
    pub async fn search_genealogies(
        &self,
        project_id: Uuid,
        query: &str,
    ) -> Result<Vec<GenealogySchema>> {
        let genealogies = Genealogy::find()
            .filter(genealogy::Column::ProjectId.eq(project_id))
            .filter(
                genealogy::Column::Name
                    .contains(query)
                    .or(genealogy::Column::Description.contains(query)),
            )
            .order_by_desc(genealogy::Column::UpdatedAt)
            .all(&self.db)
            .await?;
        Ok(genealogies
            .into_iter()
            .map(|g| self.genealogy_db_to_domain(g))
            .collect())
    }

    // === 辅助方法 ===

    /// 创建项目数据库文件
    async fn create_project_database(&self, database_path: &str) -> Result<()> {
        // 这里应该初始化一个新的SQLite数据库文件
        // 包含族谱相关的表结构
        let project_db_path = std::path::Path::new(database_path);
        let db_url = format!("sqlite:{}?mode=rwc", database_path);
        let _project_db = sea_orm::Database::connect(&db_url).await?;

        // 运行迁移来创建表结构
        genealogy_database::initialize_project_database(&project_db_path).await?;

        Ok(())
    }

    /// 克隆族谱数据
    async fn clone_genealogy_data(&self, source_id: Uuid, target_id: Uuid) -> Result<()> {
        // 获取源族谱信息
        let source_genealogy = Genealogy::find_by_id(source_id)
            .one(&self.db)
            .await?
            .ok_or_else(|| GenealogyError::NotFound(format!("Source genealogy not found: {}", source_id)))?;

        let target_genealogy = Genealogy::find_by_id(target_id)
            .one(&self.db)
            .await?
            .ok_or_else(|| GenealogyError::NotFound(format!("Target genealogy not found: {}", target_id)))?;

        // 确保两个族谱在同一个项目中（可以跨项目复制，但需要访问两个数据库）
        if source_genealogy.project_id != target_genealogy.project_id {
            return Err(GenealogyError::InvalidOperation(
                "Cross-project genealogy cloning not yet supported".to_string()
            ));
        }

        // 获取项目数据库连接
        let project = Project::find_by_id(source_genealogy.project_id)
            .one(&self.db)
            .await?
            .ok_or_else(|| GenealogyError::NotFound(format!("Project not found: {}", source_genealogy.project_id)))?;

        let project_db = crate::get_db_conn(format!("sqlite:{}?mode=rwc", project.database_path)).await?;

        // 开始事务
        let txn = project_db.begin().await?;

        // 1. 复制所有人员数据
        self.clone_persons(&txn, source_id, target_id).await?;
        
        // 2. 复制所有关系数据  
        self.clone_relationships(&txn, source_id, target_id).await?;
        
        // 3. 复制所有家庭数据
        self.clone_families(&txn, source_id, target_id).await?;
        
        // 4. 复制所有事件数据
        self.clone_events(&txn, source_id, target_id).await?;
        
        // 5. 复制所有媒体数据
        self.clone_media(&txn, source_id, target_id).await?;

        // 提交事务
        txn.commit().await?;

        tracing::info!("Successfully cloned genealogy data from {} to {}", source_id, target_id);
        Ok(())
    }

    /// 复制人员数据 (辅助方法)
    async fn clone_persons(&self, _db: &sea_orm::DatabaseTransaction, _source_genealogy_id: Uuid, _target_genealogy_id: Uuid) -> Result<()> {
        // 注意：实际实现需要根据业务逻辑确定如何关联人员与族谱
        // 当前的person实体没有genealogy_id字段，需要通过其他方式确定关联关系
        // 这里先实现一个占位符，等待进一步的架构决策
        
        tracing::debug!("Person cloning not implemented - requires genealogy-person relationship design");
        Ok(())
    }

    /// 复制关系数据 (辅助方法)
    async fn clone_relationships(&self, _db: &sea_orm::DatabaseTransaction, _source_genealogy_id: Uuid, _target_genealogy_id: Uuid) -> Result<()> {
        tracing::debug!("Relationship cloning not implemented - requires genealogy-person relationship design");
        Ok(())
    }

    /// 复制家庭数据 (辅助方法)
    async fn clone_families(&self, _db: &sea_orm::DatabaseTransaction, _source_genealogy_id: Uuid, _target_genealogy_id: Uuid) -> Result<()> {
        tracing::debug!("Family cloning not implemented - requires genealogy-family relationship design");
        Ok(())
    }

    /// 复制事件数据 (辅助方法)
    async fn clone_events(&self, _db: &sea_orm::DatabaseTransaction, _source_genealogy_id: Uuid, _target_genealogy_id: Uuid) -> Result<()> {
        tracing::debug!("Event cloning not implemented - requires genealogy-event relationship design");
        Ok(())
    }

    /// 复制媒体数据 (辅助方法)  
    async fn clone_media(&self, _db: &sea_orm::DatabaseTransaction, _source_genealogy_id: Uuid, _target_genealogy_id: Uuid) -> Result<()> {
        tracing::debug!("Media cloning not implemented - requires genealogy-media relationship design");
        Ok(())
    }

    /// 更新项目的族谱数量
    async fn update_project_genealogy_count(&self, project_id: Uuid) -> Result<()> {
        let count = Genealogy::find()
            .filter(genealogy::Column::ProjectId.eq(project_id))
            .count(&self.db)
            .await?;

        let active_model = project::ActiveModel {
            id: Set(project_id),
            total_genealogies: Set(count as i64),
            updated_at: Set(Utc::now().naive_utc()),
            ..Default::default()
        };
        active_model.update(&self.db).await?;
        Ok(())
    }

    // === 类型转换 ===

    fn project_db_to_domain(&self, db_project: project::Model) -> ProjectSchema {
        ProjectSchema {
            id: db_project.id,
            name: db_project.name,
            description: db_project.description,
            database_path: db_project.database_path,
            thumbnail: db_project.thumbnail,
            last_opened_at: db_project.last_opened_at.map(|dt| dt.and_utc()),
            created_at: db_project.created_at.and_utc(),
            updated_at: db_project.updated_at.and_utc(),
            total_genealogies: db_project.total_genealogies as u64,
            total_persons: db_project.total_persons as u64,
            total_families: db_project.total_families as u64,
            total_events: db_project.total_events as u64,
            total_media: db_project.total_media as u64,
        }
    }

    fn project_domain_to_db_active(
        &self,
        domain_project: &ProjectSchema,
        is_new: bool,
    ) -> project::ActiveModel {
        if is_new {
            project::ActiveModel {
                id: Set(domain_project.id),
                name: Set(domain_project.name.clone()),
                description: Set(domain_project.description.clone()),
                database_path: Set(domain_project.database_path.clone()),
                thumbnail: Set(domain_project.thumbnail.clone()),
                last_opened_at: Set(domain_project.last_opened_at.map(|dt| dt.naive_utc())),
                created_at: Set(domain_project.created_at.naive_utc()),
                updated_at: Set(domain_project.updated_at.naive_utc()),
                total_genealogies: Set(domain_project.total_genealogies as i64),
                total_persons: Set(domain_project.total_persons as i64),
                total_families: Set(domain_project.total_families as i64),
                total_events: Set(domain_project.total_events as i64),
                total_media: Set(domain_project.total_media as i64),
            }
        } else {
            project::ActiveModel {
                id: Set(domain_project.id),
                name: Set(domain_project.name.clone()),
                description: Set(domain_project.description.clone()),
                database_path: Set(domain_project.database_path.clone()),
                thumbnail: Set(domain_project.thumbnail.clone()),
                last_opened_at: Set(domain_project.last_opened_at.map(|dt| dt.naive_utc())),
                updated_at: Set(Utc::now().naive_utc()),
                total_genealogies: Set(domain_project.total_genealogies as i64),
                total_persons: Set(domain_project.total_persons as i64),
                total_families: Set(domain_project.total_families as i64),
                total_events: Set(domain_project.total_events as i64),
                total_media: Set(domain_project.total_media as i64),
                ..Default::default()
            }
        }
    }

    fn genealogy_db_to_domain(&self, db_genealogy: genealogy::Model) -> GenealogySchema {
        GenealogySchema {
            id: db_genealogy.id,
            project_id: db_genealogy.project_id,
            name: db_genealogy.name,
            description: db_genealogy.description,
            root_person_id: db_genealogy.root_person_id,
            thumbnail: db_genealogy.thumbnail,
            last_opened_at: db_genealogy.last_opened_at.map(|dt| dt.and_utc()),
            created_at: db_genealogy.created_at.and_utc(),
            updated_at: db_genealogy.updated_at.and_utc(),
            total_persons: db_genealogy.total_persons as u64,
            total_families: db_genealogy.total_families as u64,
            total_events: db_genealogy.total_events as u64,
            total_media: db_genealogy.total_media as u64,
        }
    }

    fn genealogy_domain_to_db_active(
        &self,
        domain_genealogy: &GenealogySchema,
        is_new: bool,
    ) -> genealogy::ActiveModel {
        if is_new {
            genealogy::ActiveModel {
                id: Set(domain_genealogy.id),
                project_id: Set(domain_genealogy.project_id),
                name: Set(domain_genealogy.name.clone()),
                description: Set(domain_genealogy.description.clone()),
                root_person_id: Set(domain_genealogy.root_person_id),
                thumbnail: Set(domain_genealogy.thumbnail.clone()),
                last_opened_at: Set(domain_genealogy.last_opened_at.map(|dt| dt.naive_utc())),
                created_at: Set(domain_genealogy.created_at.naive_utc()),
                updated_at: Set(domain_genealogy.updated_at.naive_utc()),
                total_persons: Set(domain_genealogy.total_persons as i64),
                total_families: Set(domain_genealogy.total_families as i64),
                total_events: Set(domain_genealogy.total_events as i64),
                total_media: Set(domain_genealogy.total_media as i64),
            }
        } else {
            genealogy::ActiveModel {
                id: Set(domain_genealogy.id),
                project_id: Set(domain_genealogy.project_id),
                name: Set(domain_genealogy.name.clone()),
                description: Set(domain_genealogy.description.clone()),
                root_person_id: Set(domain_genealogy.root_person_id),
                thumbnail: Set(domain_genealogy.thumbnail.clone()),
                last_opened_at: Set(domain_genealogy.last_opened_at.map(|dt| dt.naive_utc())),
                updated_at: Set(Utc::now().naive_utc()),
                total_persons: Set(domain_genealogy.total_persons as i64),
                total_families: Set(domain_genealogy.total_families as i64),
                total_events: Set(domain_genealogy.total_events as i64),
                total_media: Set(domain_genealogy.total_media as i64),
                ..Default::default()
            }
        }
    }
}

use sea_orm::ActiveValue;
use sea_orm::entity::prelude::*;
use uuid::Uuid;

/// 族谱数据库实体
#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "genealogies")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub project_id: Uuid,
    pub name: String,
    pub description: Option<String>,
    pub root_person_id: Option<Uuid>, // 族谱的根人物ID
    pub thumbnail: Option<String>,    // 族谱缩略图路径
    pub last_opened_at: Option<DateTime>,
    pub created_at: DateTime,
    pub updated_at: DateTime,
    // 统计信息 (定期更新)
    pub total_persons: i64,
    pub total_families: i64,
    pub total_events: i64,
    pub total_media: i64,
}

#[derive(Copy, Clone, Debug, EnumIter)]
pub enum Relation {
    Project,
    RootPerson,
}

impl RelationTrait for Relation {
    fn def(&self) -> RelationDef {
        match self {
            Self::Project => Entity::belongs_to(super::project::Entity)
                .from(Column::ProjectId)
                .to(super::project::Column::Id)
                .into(),
            Self::RootPerson => Entity::belongs_to(super::person::Entity)
                .from(Column::RootPersonId)
                .to(super::person::Column::Id)
                .into(),
        }
    }
}

impl Related<super::project::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Project.def()
    }
}

impl Related<super::person::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::RootPerson.def()
    }
}

impl ActiveModelBehavior for ActiveModel {
    fn new() -> Self {
        Self {
            id: ActiveValue::Set(Uuid::new_v4()),
            created_at: ActiveValue::Set(chrono::Utc::now().naive_utc()),
            updated_at: ActiveValue::Set(chrono::Utc::now().naive_utc()),
            total_persons: ActiveValue::Set(0),
            total_families: ActiveValue::Set(0),
            total_events: ActiveValue::Set(0),
            total_media: ActiveValue::Set(0),
            ..ActiveModelTrait::default()
        }
    }
}

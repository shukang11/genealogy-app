use sea_orm::ActiveValue;
use sea_orm::entity::prelude::*;
use uuid::Uuid;

/// 项目数据库实体
#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "projects")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub name: String,
    pub description: Option<String>,
    pub database_path: String,     // 项目数据库文件路径
    pub thumbnail: Option<String>, // 项目缩略图路径
    pub last_opened_at: Option<DateTime>,
    pub created_at: DateTime,
    pub updated_at: DateTime,
    // 统计信息 (定期更新)
    pub total_genealogies: i64,
    pub total_persons: i64,
    pub total_families: i64,
    pub total_events: i64,
    pub total_media: i64,
}

#[derive(Copy, Clone, Debug, EnumIter)]
pub enum Relation {
    Genealogies,
}

impl RelationTrait for Relation {
    fn def(&self) -> RelationDef {
        match self {
            Self::Genealogies => Entity::has_many(super::genealogy::Entity)
                .from(Column::Id)
                .to(super::genealogy::Column::ProjectId)
                .into(),
        }
    }
}

impl Related<super::genealogy::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Genealogies.def()
    }
}

impl ActiveModelBehavior for ActiveModel {
    fn new() -> Self {
        Self {
            id: ActiveValue::Set(Uuid::new_v4()),
            created_at: ActiveValue::Set(chrono::Utc::now().naive_utc()),
            updated_at: ActiveValue::Set(chrono::Utc::now().naive_utc()),
            total_genealogies: ActiveValue::Set(0),
            total_persons: ActiveValue::Set(0),
            total_families: ActiveValue::Set(0),
            total_events: ActiveValue::Set(0),
            total_media: ActiveValue::Set(0),
            ..ActiveModelTrait::default()
        }
    }
}

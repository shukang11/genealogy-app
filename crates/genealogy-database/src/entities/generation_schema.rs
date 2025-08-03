use sea_orm::entity::prelude::*;
use sea_orm::ActiveValue;
use uuid::Uuid;

/// Generation schema entity for managing generation characters
#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "generation_schema")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub genealogy_id: Uuid,
    pub generation_number: i32, // 世代编号：1、2、3...
    pub generation_character: Option<String>, // 辈分字："联"、"世"、"树"、"德"等
    pub generation_name: Option<String>, // 世代名称："第一世"、"第二世"
    pub notes: Option<String>,
    pub created_at: DateTime,
}

#[derive(Copy, Clone, Debug, EnumIter)]
pub enum Relation {
    Genealogy,
}

impl RelationTrait for Relation {
    fn def(&self) -> RelationDef {
        match self {
            Self::Genealogy => Entity::belongs_to(super::genealogy::Entity)
                .from(Column::GenealogyId)
                .to(super::genealogy::Column::Id)
                .into(),
        }
    }
}

impl ActiveModelBehavior for ActiveModel {
    fn new() -> Self {
        Self {
            id: ActiveValue::Set(Uuid::new_v4()),
            created_at: ActiveValue::Set(chrono::Utc::now().naive_utc()),
            ..ActiveModelTrait::default()
        }
    }
}
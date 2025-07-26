use sea_orm::entity::prelude::*;
use sea_orm::ActiveValue;
use uuid::Uuid;

/// Relationship entity for database storage
#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "relationships")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub genealogy_id: Uuid,  // 新增：关联到特定族谱
    pub person1_id: Uuid,
    pub person2_id: Uuid,
    pub relationship_type: String, // enum stored as string
    pub start_date: Option<DateTime>,
    pub end_date: Option<DateTime>,
    pub notes: Option<String>,
    pub created_at: DateTime,
    pub updated_at: DateTime,
}

#[derive(Copy, Clone, Debug, EnumIter)]
pub enum Relation {
    Person1,
    Person2,
}

impl RelationTrait for Relation {
    fn def(&self) -> RelationDef {
        match self {
            Self::Person1 => Entity::belongs_to(super::person::Entity)
                .from(Column::Person1Id)
                .to(super::person::Column::Id)
                .into(),
            Self::Person2 => Entity::belongs_to(super::person::Entity)
                .from(Column::Person2Id)
                .to(super::person::Column::Id)
                .into(),
        }
    }
}

impl Related<super::person::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Person1.def()
    }
}

impl ActiveModelBehavior for ActiveModel {
    fn new() -> Self {
        Self {
            id: ActiveValue::Set(Uuid::new_v4()),
            created_at: ActiveValue::Set(chrono::Utc::now().naive_utc()),
            updated_at: ActiveValue::Set(chrono::Utc::now().naive_utc()),
            ..ActiveModelTrait::default()
        }
    }

}
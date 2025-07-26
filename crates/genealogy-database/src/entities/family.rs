use sea_orm::entity::prelude::*;
use sea_orm::ActiveValue;
use uuid::Uuid;

/// Family entity for database storage
#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "families")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub family_name: String,
    pub description: Option<String>,
    pub founded_date: Option<DateTime>,
    pub origin: Option<String>,
    pub motto: Option<String>,
    pub coat_of_arms: Option<String>,
    pub privacy: String, // 'public', 'family', 'private'
    pub created_at: DateTime,
    pub updated_at: DateTime,
}

#[derive(Copy, Clone, Debug, EnumIter)]
pub enum Relation {
    FamilyMembers,
    Media,
}

impl RelationTrait for Relation {
    fn def(&self) -> RelationDef {
        match self {
            Self::FamilyMembers => Entity::has_many(super::family_member::Entity).into(),
            Self::Media => Entity::has_many(super::media::Entity).into(),
        }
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
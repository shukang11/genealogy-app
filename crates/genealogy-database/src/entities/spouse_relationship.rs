use sea_orm::entity::prelude::*;
use sea_orm::ActiveValue;
use uuid::Uuid;

/// Spouse relationship entity for complex marriage handling
#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "spouse_relationships")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub genealogy_id: Uuid,
    pub husband_id: Uuid,
    pub wife_id: Uuid,
    pub marriage_order: i32, // 1=正室，2=继室，3=侧室
    pub marriage_type: String, // 'primary', 'secondary', 'concubine'
    pub marriage_date: Option<DateTime>,
    pub marriage_date_text: Option<String>, // 模糊日期文本
    pub divorce_date: Option<DateTime>,
    pub death_end_date: Option<DateTime>, // 因死亡结束的婚姻
    pub notes: Option<String>,
    pub created_at: DateTime,
    pub updated_at: DateTime,
}

#[derive(Copy, Clone, Debug, EnumIter)]
pub enum Relation {
    Genealogy,
    Husband,
    Wife,
}

impl RelationTrait for Relation {
    fn def(&self) -> RelationDef {
        match self {
            Self::Genealogy => Entity::belongs_to(super::genealogy::Entity)
                .from(Column::GenealogyId)
                .to(super::genealogy::Column::Id)
                .into(),
            Self::Husband => Entity::belongs_to(super::person::Entity)
                .from(Column::HusbandId)
                .to(super::person::Column::Id)
                .into(),
            Self::Wife => Entity::belongs_to(super::person::Entity)
                .from(Column::WifeId)
                .to(super::person::Column::Id)
                .into(),
        }
    }
}

impl ActiveModelBehavior for ActiveModel {
    fn new() -> Self {
        Self {
            id: ActiveValue::Set(Uuid::new_v4()),
            marriage_order: ActiveValue::Set(1),
            marriage_type: ActiveValue::Set("primary".to_string()),
            created_at: ActiveValue::Set(chrono::Utc::now().naive_utc()),
            updated_at: ActiveValue::Set(chrono::Utc::now().naive_utc()),
            ..ActiveModelTrait::default()
        }
    }
}
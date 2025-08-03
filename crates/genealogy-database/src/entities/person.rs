use sea_orm::ActiveValue;
use sea_orm::entity::prelude::*;
use uuid::Uuid;

/// Person entity for database storage
#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "persons")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub genealogy_id: Uuid,  // 新增：关联到特定族谱
    pub first_name: String,
    pub last_name: String,
    pub middle_name: Option<String>,
    pub courtesy_name: Option<String>, // 字号，如"字奎山"
    pub aliases: Option<String>, // 别名，JSON数组形式存储
    pub generation: Option<i32>, // 世代，如第五世为5
    pub generation_method: Option<String>, // 世代确定方式：auto/manual/paternal/maternal
    pub generation_notes: Option<String>, // 世代备注，解释特殊情况
    pub birth_order: Option<i32>, // 排行：1=长子，2=次子
    pub birth_order_text: Option<String>, // 排行文本："长子"、"次子"、"长女"
    pub adoption_status: Option<String>, // 'biological', 'adopted_in', 'adopted_out'
    pub adoption_from_person_id: Option<Uuid>, // 承嗣来源
    pub adoption_to_person_id: Option<Uuid>, // 出嗣去向
    pub adoption_notes: Option<String>, // 出嗣/承嗣备注
    pub residence: Option<String>, // 居住地
    pub married_out_to: Option<String>, // 女性外嫁到哪个家族
    pub gender: String, // 'male', 'female', 'unknown'
    pub birth_date: Option<DateTime>,
    pub death_date: Option<DateTime>,
    pub birth_year_text: Option<String>, // 模糊年代文本，如"明朝末年"
    pub death_year_text: Option<String>, // 模糊年代文本
    pub birth_place: Option<String>,
    pub death_place: Option<String>,
    pub occupation: Option<String>,
    pub biography: Option<String>,
    pub avatar: Option<String>,
    pub is_living: bool,
    pub privacy: String, // 'public', 'family', 'private'
    pub created_at: DateTime,
    pub updated_at: DateTime,
}

#[derive(Copy, Clone, Debug, EnumIter)]
pub enum Relation {
    Genealogy,
    Relationships1,
    Relationships2,
    Events,
    Media,
    FamilyMembers,
}

impl RelationTrait for Relation {
    fn def(&self) -> RelationDef {
        match self {
            Self::Genealogy => Entity::belongs_to(super::genealogy::Entity)
                .from(Column::GenealogyId)
                .to(super::genealogy::Column::Id)
                .into(),
            Self::Relationships1 => Entity::has_many(super::relationship::Entity)
                .from(Column::Id)
                .to(super::relationship::Column::Person1Id)
                .into(),
            Self::Relationships2 => Entity::has_many(super::relationship::Entity)
                .from(Column::Id)
                .to(super::relationship::Column::Person2Id)
                .into(),
            Self::Events => Entity::has_many(super::event::Entity).into(),
            Self::Media => Entity::has_many(super::media::Entity).into(),
            Self::FamilyMembers => Entity::has_many(super::family_member::Entity).into(),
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

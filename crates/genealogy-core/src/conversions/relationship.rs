use genealogy_types::{Relationship as DomainRelationship, RelationshipType, CreateRelationshipInput, UpdateRelationshipInput};
use genealogy_database::entities::relationship;
use sea_orm::ActiveValue::Set;
use uuid::Uuid;
use chrono::Utc;
use crate::conversions::person::{ToDomain, ToActiveModel};

/// Conversion from database model to domain model
impl ToDomain<DomainRelationship> for relationship::Model {
    fn to_domain(self) -> DomainRelationship {
        DomainRelationship {
            id: self.id,
            genealogy_id: self.genealogy_id,
            person1_id: self.person1_id,
            person2_id: self.person2_id,
            relationship_type: RelationshipType::from(self.relationship_type),
            start_date: self.start_date.map(|dt| dt.and_utc()),
            end_date: self.end_date.map(|dt| dt.and_utc()),
            notes: self.notes,
            created_at: self.created_at.and_utc(),
            updated_at: self.updated_at.and_utc(),
        }
    }
}

/// Conversion from domain model to database active model
impl ToActiveModel<relationship::ActiveModel> for DomainRelationship {
    fn to_active_model(self) -> relationship::ActiveModel {
        relationship::ActiveModel {
            id: Set(self.id),
            genealogy_id: Set(self.genealogy_id),
            person1_id: Set(self.person1_id),
            person2_id: Set(self.person2_id),
            relationship_type: Set(String::from(self.relationship_type)),
            start_date: Set(self.start_date.map(|dt| dt.naive_utc())),
            end_date: Set(self.end_date.map(|dt| dt.naive_utc())),
            notes: Set(self.notes),
            created_at: Set(self.created_at.naive_utc()),
            updated_at: Set(self.updated_at.naive_utc()),
        }
    }
}

/// Helper methods for relationship active models
pub struct RelationshipActiveModel;

impl RelationshipActiveModel {
    pub fn from_create_input(input: CreateRelationshipInput) -> relationship::ActiveModel {
        let now = Utc::now().naive_utc();
        relationship::ActiveModel {
            id: Set(Uuid::new_v4()),
            genealogy_id: Set(input.genealogy_id),
            person1_id: Set(input.person1_id),
            person2_id: Set(input.person2_id),
            relationship_type: Set(String::from(input.relationship_type)),
            start_date: Set(input.start_date.map(|dt| dt.naive_utc())),
            end_date: Set(input.end_date.map(|dt| dt.naive_utc())),
            notes: Set(input.notes),
            created_at: Set(now),
            updated_at: Set(now),
        }
    }

    pub fn from_update_input(id: Uuid, genealogy_id: Uuid, input: UpdateRelationshipInput) -> relationship::ActiveModel {
        use sea_orm::ActiveValue::NotSet;
        
        relationship::ActiveModel {
            id: Set(id),
            genealogy_id: Set(genealogy_id),
            person1_id: NotSet,
            person2_id: NotSet,
            relationship_type: input.relationship_type.map_or(NotSet, |rt| Set(String::from(rt))),
            start_date: Set(input.start_date.map(|dt| dt.naive_utc())),
            end_date: Set(input.end_date.map(|dt| dt.naive_utc())),
            notes: Set(input.notes),
            created_at: NotSet,
            updated_at: Set(Utc::now().naive_utc()),
        }
    }
}
use chrono::Utc;
use genealogy_database::entities::generation_schema;
use genealogy_types::{
    CreateGenerationSchemaInput, GenerationSchemaSchema as DomainGenerationSchema,
    UpdateGenerationSchemaInput,
};
use sea_orm::ActiveValue::Set;
use uuid::Uuid;

use super::person::{ToDomain, ToActiveModel};

/// Conversion from database model to domain model
impl ToDomain<DomainGenerationSchema> for generation_schema::Model {
    fn to_domain(self) -> DomainGenerationSchema {
        DomainGenerationSchema {
            id: self.id,
            genealogy_id: self.genealogy_id,
            generation_number: self.generation_number,
            generation_character: self.generation_character,
            generation_name: self.generation_name,
            notes: self.notes,
            created_at: self.created_at.and_utc(),
        }
    }
}

/// Conversion from domain model to database active model
impl ToActiveModel<generation_schema::ActiveModel> for DomainGenerationSchema {
    fn to_active_model(self) -> generation_schema::ActiveModel {
        generation_schema::ActiveModel {
            id: Set(self.id),
            genealogy_id: Set(self.genealogy_id),
            generation_number: Set(self.generation_number),
            generation_character: Set(self.generation_character),
            generation_name: Set(self.generation_name),
            notes: Set(self.notes),
            created_at: Set(self.created_at.naive_utc()),
        }
    }
}

/// Helper functions for creating generation schema active models
pub struct GenerationSchemaActiveModel;

impl GenerationSchemaActiveModel {
    /// Create a new ActiveModel from CreateGenerationSchemaInput
    pub fn from_create_input(input: CreateGenerationSchemaInput) -> generation_schema::ActiveModel {
        let now = Utc::now().naive_utc();
        generation_schema::ActiveModel {
            id: Set(Uuid::new_v4()),
            genealogy_id: Set(input.genealogy_id),
            generation_number: Set(input.generation_number),
            generation_character: Set(input.generation_character),
            generation_name: Set(input.generation_name),
            notes: Set(input.notes),
            created_at: Set(now),
        }
    }

    /// Update ActiveModel from UpdateGenerationSchemaInput
    pub fn from_update_input(id: Uuid, genealogy_id: Uuid, generation_number: i32, input: UpdateGenerationSchemaInput) -> generation_schema::ActiveModel {
        use sea_orm::ActiveValue::NotSet;

        generation_schema::ActiveModel {
            id: Set(id),
            genealogy_id: Set(genealogy_id),
            generation_number: Set(generation_number),
            generation_character: Set(input.generation_character),
            generation_name: Set(input.generation_name),
            notes: Set(input.notes),
            created_at: NotSet,
        }
    }
}
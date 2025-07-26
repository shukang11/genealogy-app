use crate::errors::{GenealogyError, Result};
use chrono::Utc;
use genealogy_database::entities::{Relationship, relationship};
use genealogy_types::relationship::{
    CreateRelationshipInput, Relationship as RelationshipSchema, RelationshipType,
    UpdateRelationshipInput,
};
use sea_orm::{ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, Set};
use uuid::Uuid;

pub struct RelationshipService {
    db: DatabaseConnection,
}

impl RelationshipService {
    pub fn new(db: DatabaseConnection) -> Self {
        Self { db }
    }

    pub async fn find_all(&self) -> Result<Vec<RelationshipSchema>> {
        let relationships = Relationship::find().all(&self.db).await?;
        Ok(relationships
            .into_iter()
            .map(|r| self.db_to_domain(r))
            .collect())
    }

    pub async fn find_by_id(&self, id: Uuid) -> Result<Option<RelationshipSchema>> {
        let relationship = Relationship::find_by_id(id).one(&self.db).await?;
        Ok(relationship.map(|r| self.db_to_domain(r)))
    }

    pub async fn find_by_person(&self, person_id: Uuid) -> Result<Vec<RelationshipSchema>> {
        let relationships = Relationship::find()
            .filter(
                relationship::Column::Person1Id
                    .eq(person_id)
                    .or(relationship::Column::Person2Id.eq(person_id)),
            )
            .all(&self.db)
            .await?;
        Ok(relationships
            .into_iter()
            .map(|r| self.db_to_domain(r))
            .collect())
    }

    pub async fn find_by_type(
        &self,
        relationship_type: RelationshipType,
    ) -> Result<Vec<RelationshipSchema>> {
        let relationships = Relationship::find()
            .filter(relationship::Column::RelationshipType.eq(relationship_type.to_string()))
            .all(&self.db)
            .await?;
        Ok(relationships
            .into_iter()
            .map(|r| self.db_to_domain(r))
            .collect())
    }

    pub async fn create(&self, input: CreateRelationshipInput) -> Result<RelationshipSchema> {
        let domain_relationship = RelationshipSchema::from(input);
        let active_model = self.domain_to_db_active(&domain_relationship, true);
        let relationship = active_model.insert(&self.db).await?;
        Ok(self.db_to_domain(relationship))
    }

    pub async fn update(
        &self,
        id: Uuid,
        input: UpdateRelationshipInput,
    ) -> Result<RelationshipSchema> {
        let existing = Relationship::find_by_id(id)
            .one(&self.db)
            .await?
            .ok_or_else(|| {
                GenealogyError::NotFound(format!("Relationship with id {} not found", id))
            })?;

        let mut active_model = relationship::ActiveModel {
            id: Set(existing.id),
            updated_at: Set(Utc::now()),
            ..Default::default()
        };

        if let Some(relationship_type) = input.relationship_type {
            active_model.relationship_type = Set(relationship_type.to_string());
        }
        if let Some(start_date) = input.start_date {
            active_model.start_date = Set(start_date);
        }
        if let Some(end_date) = input.end_date {
            active_model.end_date = Set(end_date);
        }
        if let Some(notes) = input.notes {
            active_model.notes = Set(notes);
        }

        let relationship = active_model.update(&self.db).await?;
        Ok(self.db_to_domain(relationship))
    }

    pub async fn delete(&self, id: Uuid) -> Result<()> {
        Relationship::delete_by_id(id).exec(&self.db).await?;
        Ok(())
    }

    pub async fn find_relatives(
        &self,
        person_id: Uuid,
        relationship_type: RelationshipType,
    ) -> Result<Vec<Uuid>> {
        let relationships = self.find_by_person(person_id).await?;

        let relative_ids: Vec<Uuid> = relationships
            .into_iter()
            .filter_map(|rel| {
                if let Some(rel_type) = rel.get_relationship_type_for_person(person_id) {
                    if rel_type == relationship_type {
                        rel.get_other_person_id(person_id)
                    } else {
                        None
                    }
                } else {
                    None
                }
            })
            .collect();

        Ok(relative_ids)
    }

    pub async fn find_active_relationships(
        &self,
        person_id: Uuid,
    ) -> Result<Vec<RelationshipSchema>> {
        let relationships = self.find_by_person(person_id).await?;
        Ok(relationships
            .into_iter()
            .filter(|r| r.is_active())
            .collect())
    }

    fn db_to_domain(&self, db_relationship: relationship::Model) -> RelationshipSchema {
        RelationshipSchema {
            id: db_relationship.id,
            person1_id: db_relationship.person1_id,
            person2_id: db_relationship.person2_id,
            relationship_type: db_relationship
                .relationship_type
                .parse()
                .unwrap_or_default(),
            start_date: db_relationship.start_date,
            end_date: db_relationship.end_date,
            notes: db_relationship.notes,
            created_at: db_relationship.created_at,
            updated_at: db_relationship.updated_at,
        }
    }

    fn domain_to_db_active(
        &self,
        domain_relationship: &RelationshipSchema,
        is_new: bool,
    ) -> relationship::ActiveModel {
        if is_new {
            relationship::ActiveModel {
                id: Set(domain_relationship.id),
                person1_id: Set(domain_relationship.person1_id),
                person2_id: Set(domain_relationship.person2_id),
                relationship_type: Set(domain_relationship.relationship_type.to_string()),
                start_date: Set(domain_relationship.start_date),
                end_date: Set(domain_relationship.end_date),
                notes: Set(domain_relationship.notes.clone()),
                created_at: Set(domain_relationship.created_at),
                updated_at: Set(domain_relationship.updated_at),
            }
        } else {
            relationship::ActiveModel {
                id: Set(domain_relationship.id),
                person1_id: Set(domain_relationship.person1_id),
                person2_id: Set(domain_relationship.person2_id),
                relationship_type: Set(domain_relationship.relationship_type.to_string()),
                start_date: Set(domain_relationship.start_date),
                end_date: Set(domain_relationship.end_date),
                notes: Set(domain_relationship.notes.clone()),
                updated_at: Set(Utc::now()),
                ..Default::default()
            }
        }
    }
}

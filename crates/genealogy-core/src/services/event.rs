use crate::errors::{GenealogyError, Result};
use chrono::Utc;
use genealogy_database::entities::{Event, event};
use genealogy_types::event::{CreateEventInput, EventSchema, EventType, UpdateEventInput};
use sea_orm::{ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, QuerySelect, PaginatorTrait, Set};
use uuid::Uuid;

pub struct EventService {
    db: DatabaseConnection,
}

impl EventService {
    pub fn new(db: DatabaseConnection) -> Self {
        Self { db }
    }

    pub async fn find_all(&self) -> Result<Vec<EventSchema>> {
        let events = Event::find().all(&self.db).await?;
        Ok(events.into_iter().map(|e| self.db_to_domain(e)).collect())
    }

    pub async fn find_by_id(&self, id: Uuid) -> Result<Option<EventSchema>> {
        let event = Event::find_by_id(id).one(&self.db).await?;
        Ok(event.map(|e| self.db_to_domain(e)))
    }

    pub async fn find_by_person(&self, person_id: Uuid) -> Result<Vec<EventSchema>> {
        let events = Event::find()
            .filter(event::Column::PersonId.eq(person_id))
            .all(&self.db)
            .await?;
        Ok(events.into_iter().map(|e| self.db_to_domain(e)).collect())
    }

    pub async fn find_by_type(&self, event_type: EventType) -> Result<Vec<EventSchema>> {
        let events = Event::find()
            .filter(event::Column::EventType.eq(event_type.to_string()))
            .all(&self.db)
            .await?;
        Ok(events.into_iter().map(|e| self.db_to_domain(e)).collect())
    }

    pub async fn find_by_date_range(
        &self,
        start_date: chrono::DateTime<Utc>,
        end_date: chrono::DateTime<Utc>,
    ) -> Result<Vec<EventSchema>> {
        let events = Event::find()
            .filter(event::Column::EventDate.gte(start_date.naive_utc()))
            .filter(event::Column::EventDate.lte(end_date.naive_utc()))
            .all(&self.db)
            .await?;
        Ok(events.into_iter().map(|e| self.db_to_domain(e)).collect())
    }

    pub async fn create(&self, input: CreateEventInput) -> Result<EventSchema> {
        let domain_event = EventSchema::from(input);
        let active_model = self.domain_to_db_active(&domain_event, true);
        let event = active_model.insert(&self.db).await?;
        Ok(self.db_to_domain(event))
    }

    pub async fn update(&self, id: Uuid, input: UpdateEventInput) -> Result<EventSchema> {
        let existing = Event::find_by_id(id)
            .one(&self.db)
            .await?
            .ok_or_else(|| GenealogyError::NotFound(format!("Event with id {} not found", id)))?;

        let mut active_model = event::ActiveModel {
            id: Set(existing.id),
            updated_at: Set(Utc::now().naive_utc()),
            ..Default::default()
        };

        if let Some(event_type) = input.event_type {
            active_model.event_type = Set(event_type.to_string());
        }
        if let Some(title) = input.title {
            active_model.title = Set(title);
        }
        if let Some(description) = input.description {
            active_model.description = Set(Some(description));
        }
        if let Some(event_date) = input.event_date {
            active_model.event_date = Set(Some(event_date.naive_utc()));
        }
        if let Some(location) = input.location {
            active_model.location = Set(Some(location));
        }
        if let Some(source) = input.source {
            active_model.source = Set(Some(source));
        }
        if let Some(certainty) = input.certainty {
            active_model.certainty = Set(certainty.to_string());
        }

        let event = active_model.update(&self.db).await?;
        Ok(self.db_to_domain(event))
    }

    pub async fn delete(&self, id: Uuid) -> Result<()> {
        Event::delete_by_id(id).exec(&self.db).await?;
        Ok(())
    }

    pub async fn find_milestones(&self, person_id: Uuid) -> Result<Vec<EventSchema>> {
        let events = self.find_by_person(person_id).await?;
        Ok(events
            .into_iter()
            .filter(|e| e.event_type.is_milestone())
            .collect())
    }

    pub async fn find_recent_events(&self, limit: u64) -> Result<Vec<EventSchema>> {
        let events = Event::find()
            .order_by_desc(event::Column::CreatedAt)
            .limit(limit)
            .all(&self.db)
            .await?;
        Ok(events.into_iter().map(|e| self.db_to_domain(e)).collect())
    }

    pub async fn count_by_type(&self, event_type: EventType) -> Result<u64> {
        let count = Event::find()
            .filter(event::Column::EventType.eq(event_type.to_string()))
            .count(&self.db)
            .await?;
        Ok(count)
    }

    fn db_to_domain(&self, db_event: event::Model) -> EventSchema {
        EventSchema {
            id: db_event.id,
            person_id: db_event.person_id,
            event_type: db_event.event_type.parse().unwrap_or_default(),
            title: db_event.title,
            description: db_event.description,
            event_date: db_event.event_date.map(|dt| dt.and_utc()),
            location: db_event.location,
            source: db_event.source,
            certainty: db_event.certainty.parse().unwrap_or_default(),
            created_at: db_event.created_at.and_utc(),
            updated_at: db_event.updated_at.and_utc(),
        }
    }

    fn domain_to_db_active(&self, domain_event: &EventSchema, is_new: bool) -> event::ActiveModel {
        if is_new {
            event::ActiveModel {
                id: Set(domain_event.id),
                person_id: Set(domain_event.person_id),
                event_type: Set(domain_event.event_type.to_string()),
                title: Set(domain_event.title.clone()),
                description: Set(domain_event.description.clone()),
                event_date: Set(domain_event.event_date.map(|dt| dt.naive_utc())),
                location: Set(domain_event.location.clone()),
                source: Set(domain_event.source.clone()),
                certainty: Set(domain_event.certainty.to_string()),
                created_at: Set(domain_event.created_at.naive_utc()),
                updated_at: Set(domain_event.updated_at.naive_utc()),
            }
        } else {
            event::ActiveModel {
                id: Set(domain_event.id),
                person_id: Set(domain_event.person_id),
                event_type: Set(domain_event.event_type.to_string()),
                title: Set(domain_event.title.clone()),
                description: Set(domain_event.description.clone()),
                event_date: Set(domain_event.event_date.map(|dt| dt.naive_utc())),
                location: Set(domain_event.location.clone()),
                source: Set(domain_event.source.clone()),
                certainty: Set(domain_event.certainty.to_string()),
                updated_at: Set(Utc::now().naive_utc()),
                ..Default::default()
            }
        }
    }
}

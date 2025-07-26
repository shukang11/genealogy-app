use crate::errors::{GenealogyError, Result};
use chrono::{DateTime, Utc};
use genealogy_database::entities::{Media, media};
use genealogy_types::media::{CreateMediaInput, MediaSchema, MediaType, UpdateMediaInput};
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, PaginatorTrait, QueryFilter, QueryOrder, QuerySelect, Set,
};
use uuid::Uuid;

pub struct MediaService {
    db: DatabaseConnection,
}

impl MediaService {
    pub fn new(db: DatabaseConnection) -> Self {
        Self { db }
    }

    pub async fn find_all(
        &self,
        limit: Option<u64>,
        offset: Option<u64>,
    ) -> Result<Vec<MediaSchema>> {
        let mut query = Media::find().order_by_desc(media::Column::CreatedAt);

        if let Some(limit) = limit {
            query = query.limit(limit);
        }
        if let Some(offset) = offset {
            query = query.offset(offset);
        }

        let media_items = query.all(&self.db).await?;
        Ok(media_items
            .into_iter()
            .map(|m| self.db_to_domain(m))
            .collect())
    }

    pub async fn find_by_id(&self, id: Uuid) -> Result<Option<MediaSchema>> {
        let media_item = Media::find_by_id(id).one(&self.db).await?;
        Ok(media_item.map(|m| self.db_to_domain(m)))
    }

    pub async fn find_by_person(&self, person_id: Uuid) -> Result<Vec<MediaSchema>> {
        let media_items = Media::find()
            .filter(media::Column::PersonId.eq(person_id))
            .order_by_desc(media::Column::CreatedAt)
            .all(&self.db)
            .await?;
        Ok(media_items
            .into_iter()
            .map(|m| self.db_to_domain(m))
            .collect())
    }

    pub async fn find_by_event(&self, event_id: Uuid) -> Result<Vec<MediaSchema>> {
        let media_items = Media::find()
            .filter(media::Column::EventId.eq(event_id))
            .order_by_desc(media::Column::CreatedAt)
            .all(&self.db)
            .await?;
        Ok(media_items
            .into_iter()
            .map(|m| self.db_to_domain(m))
            .collect())
    }

    pub async fn find_by_family(&self, family_id: Uuid) -> Result<Vec<MediaSchema>> {
        let media_items = Media::find()
            .filter(media::Column::FamilyId.eq(family_id))
            .order_by_desc(media::Column::CreatedAt)
            .all(&self.db)
            .await?;
        Ok(media_items
            .into_iter()
            .map(|m| self.db_to_domain(m))
            .collect())
    }

    pub async fn find_by_type(&self, media_type: MediaType) -> Result<Vec<MediaSchema>> {
        let media_items = Media::find()
            .filter(media::Column::MediaType.eq(String::from(media_type)))
            .order_by_desc(media::Column::CreatedAt)
            .all(&self.db)
            .await?;
        Ok(media_items
            .into_iter()
            .map(|m| self.db_to_domain(m))
            .collect())
    }


    pub async fn create(&self, input: CreateMediaInput) -> Result<MediaSchema> {
        let domain_media = MediaSchema::from(input);
        let active_model = self.domain_to_db_active(&domain_media, true);
        let media_item = active_model.insert(&self.db).await?;
        Ok(self.db_to_domain(media_item))
    }

    pub async fn update(&self, id: Uuid, input: UpdateMediaInput) -> Result<MediaSchema> {
        let existing = Media::find_by_id(id)
            .one(&self.db)
            .await?
            .ok_or_else(|| GenealogyError::NotFound(format!("Media with id {} not found", id)))?;

        let mut active_model = media::ActiveModel {
            id: Set(existing.id),
            updated_at: Set(Utc::now().naive_utc()),
            ..Default::default()
        };

        if let Some(title) = input.title {
            active_model.title = Set(Some(title));
        }
        if let Some(description) = input.description {
            active_model.description = Set(Some(description));
        }
        if let Some(capture_date) = input.capture_date {
            active_model.capture_date = Set(Some(capture_date.naive_utc()));
        }
        if let Some(privacy) = input.privacy {
            active_model.privacy = Set(privacy.to_string());
        }
        if let Some(person_id) = input.person_id {
            active_model.person_id = Set(Some(person_id));
        }
        if let Some(event_id) = input.event_id {
            active_model.event_id = Set(Some(event_id));
        }
        if let Some(family_id) = input.family_id {
            active_model.family_id = Set(Some(family_id));
        }

        let media_item = active_model.update(&self.db).await?;
        Ok(self.db_to_domain(media_item))
    }

    pub async fn delete(&self, id: Uuid) -> Result<()> {
        // TODO: Also delete the actual file from filesystem
        Media::delete_by_id(id).exec(&self.db).await?;
        Ok(())
    }

    pub async fn search_by_title(&self, search_term: &str) -> Result<Vec<MediaSchema>> {
        let media_items = Media::find()
            .filter(media::Column::Title.contains(search_term))
            .order_by_desc(media::Column::CreatedAt)
            .all(&self.db)
            .await?;
        Ok(media_items
            .into_iter()
            .map(|m| self.db_to_domain(m))
            .collect())
    }

    pub async fn get_total_storage_used(&self) -> Result<i64> {
        use sea_orm::QuerySelect;

        let result = Media::find()
            .select_only()
            .column_as(media::Column::FileSize.sum(), "total_size")
            .into_tuple::<Option<i64>>()
            .one(&self.db)
            .await?;

        Ok(result.flatten().unwrap_or(0))
    }

    pub async fn count_by_type(&self, media_type: MediaType) -> Result<u64> {
        let count = Media::find()
            .filter(media::Column::MediaType.eq(String::from(media_type)))
            .count(&self.db)
            .await?;
        Ok(count)
    }

    pub async fn get_recent_uploads(&self, limit: u64) -> Result<Vec<MediaSchema>> {
        let media_items = Media::find()
            .order_by_desc(media::Column::CreatedAt)
            .limit(limit)
            .all(&self.db)
            .await?;
        Ok(media_items
            .into_iter()
            .map(|m| self.db_to_domain(m))
            .collect())
    }

    pub async fn find_orphaned_media(&self) -> Result<Vec<MediaSchema>> {
        let media_items = Media::find()
            .filter(media::Column::PersonId.is_null())
            .filter(media::Column::EventId.is_null())
            .filter(media::Column::FamilyId.is_null())
            .all(&self.db)
            .await?;
        Ok(media_items
            .into_iter()
            .map(|m| self.db_to_domain(m))
            .collect())
    }

    pub async fn find_large_files(&self, size_threshold: i64) -> Result<Vec<MediaSchema>> {
        let media_items = Media::find()
            .filter(media::Column::FileSize.gt(size_threshold))
            .order_by_desc(media::Column::FileSize)
            .all(&self.db)
            .await?;
        Ok(media_items
            .into_iter()
            .map(|m| self.db_to_domain(m))
            .collect())
    }

    pub async fn validate_file_exists(&self, id: Uuid) -> Result<bool> {
        if let Some(media_item) = self.find_by_id(id).await? {
            // TODO: Check if file actually exists on filesystem
            // For now, just return true if record exists
            Ok(std::path::Path::new(&media_item.file_path).exists())
        } else {
            Ok(false)
        }
    }

    fn db_to_domain(&self, db_media: media::Model) -> MediaSchema {
        MediaSchema {
            id: db_media.id,
            person_id: db_media.person_id,
            event_id: db_media.event_id,
            family_id: db_media.family_id,
            file_name: db_media.file_name,
            file_path: db_media.file_path,
            file_size: db_media.file_size,
            mime_type: db_media.mime_type,
            media_type: db_media.media_type.parse().unwrap_or_default(),
            title: db_media.title,
            description: db_media.description,
            capture_date: db_media.capture_date.map(|dt| DateTime::<Utc>::from_naive_utc_and_offset(dt, Utc)),
            privacy: db_media.privacy.parse().unwrap_or_default(),
            created_at: DateTime::<Utc>::from_naive_utc_and_offset(db_media.created_at, Utc),
            updated_at: DateTime::<Utc>::from_naive_utc_and_offset(db_media.updated_at, Utc),
        }
    }

    fn domain_to_db_active(&self, domain_media: &MediaSchema, is_new: bool) -> media::ActiveModel {
        if is_new {
            media::ActiveModel {
                id: Set(domain_media.id),
                person_id: Set(domain_media.person_id),
                event_id: Set(domain_media.event_id),
                family_id: Set(domain_media.family_id),
                file_name: Set(domain_media.file_name.clone()),
                file_path: Set(domain_media.file_path.clone()),
                file_size: Set(domain_media.file_size),
                mime_type: Set(domain_media.mime_type.clone()),
                media_type: Set(String::from(domain_media.media_type.clone())),
                title: Set(domain_media.title.clone()),
                description: Set(domain_media.description.clone()),
                capture_date: Set(domain_media.capture_date.map(|dt| dt.naive_utc())),
                privacy: Set(domain_media.privacy.to_string()),
                created_at: Set(domain_media.created_at.naive_utc()),
                updated_at: Set(domain_media.updated_at.naive_utc()),
            }
        } else {
            media::ActiveModel {
                id: Set(domain_media.id),
                person_id: Set(domain_media.person_id),
                event_id: Set(domain_media.event_id),
                family_id: Set(domain_media.family_id),
                file_name: Set(domain_media.file_name.clone()),
                file_path: Set(domain_media.file_path.clone()),
                file_size: Set(domain_media.file_size),
                mime_type: Set(domain_media.mime_type.clone()),
                media_type: Set(String::from(domain_media.media_type.clone())),
                title: Set(domain_media.title.clone()),
                description: Set(domain_media.description.clone()),
                capture_date: Set(domain_media.capture_date.map(|dt| dt.naive_utc())),
                privacy: Set(domain_media.privacy.to_string()),
                updated_at: Set(Utc::now().naive_utc()),
                ..Default::default()
            }
        }
    }
}

use crate::common::Privacy;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::str::FromStr;
use std::fmt;
use uuid::Uuid;

/// Types of media files
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
pub enum MediaType {
    Photo,
    #[default]
    Document,
    Video,
    Audio,
}

impl fmt::Display for MediaType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            MediaType::Photo => write!(f, "photo"),
            MediaType::Document => write!(f, "document"),
            MediaType::Video => write!(f, "video"),
            MediaType::Audio => write!(f, "audio"),
        }  
    }
}

/// Domain model for media files
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MediaSchema {
    pub id: Uuid,
    pub person_id: Option<Uuid>,
    pub event_id: Option<Uuid>,
    pub family_id: Option<Uuid>,
    pub file_name: String,
    pub file_path: String,
    pub file_size: i64,
    pub mime_type: String,
    pub media_type: MediaType,
    pub title: Option<String>,
    pub description: Option<String>,
    pub capture_date: Option<DateTime<Utc>>,
    pub privacy: Privacy,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Input model for creating/uploading new media
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateMediaInput {
    pub person_id: Option<Uuid>,
    pub event_id: Option<Uuid>,
    pub family_id: Option<Uuid>,
    pub file_name: String,
    pub file_path: String,
    pub file_size: i64,
    pub mime_type: String,
    pub media_type: MediaType,
    pub title: Option<String>,
    pub description: Option<String>,
    pub capture_date: Option<DateTime<Utc>>,
    pub privacy: Privacy,
}

/// Input model for updating media metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateMediaInput {
    pub title: Option<String>,
    pub description: Option<String>,
    pub capture_date: Option<DateTime<Utc>>,
    pub privacy: Option<Privacy>,
    pub person_id: Option<Uuid>,
    pub event_id: Option<Uuid>,
    pub family_id: Option<Uuid>,
}

impl MediaType {
    /// Get display name for the media type
    pub fn display_name(&self) -> &'static str {
        match self {
            MediaType::Photo => "Photo",
            MediaType::Document => "Document",
            MediaType::Video => "Video",
            MediaType::Audio => "Audio",
        }
    }

    /// Get icon name for the media type (for UI)
    pub fn icon_name(&self) -> &'static str {
        match self {
            MediaType::Photo => "image",
            MediaType::Document => "file-text",
            MediaType::Video => "video",
            MediaType::Audio => "volume-2",
        }
    }

    /// Check if this media type supports thumbnails
    pub fn supports_thumbnail(&self) -> bool {
        matches!(self, MediaType::Photo | MediaType::Video)
    }

    /// Get allowed file extensions for this media type
    pub fn allowed_extensions(&self) -> Vec<&'static str> {
        match self {
            MediaType::Photo => vec!["jpg", "jpeg", "png", "gif", "bmp", "webp"],
            MediaType::Document => vec!["pdf", "doc", "docx", "txt", "rtf", "odt"],
            MediaType::Video => vec!["mp4", "avi", "mov", "wmv", "flv", "webm"],
            MediaType::Audio => vec!["mp3", "wav", "flac", "aac", "ogg", "m4a"],
        }
    }
}

impl MediaSchema {
    /// Get the display title for the media
    pub fn display_title(&self) -> String {
        self.title.clone().unwrap_or_else(|| self.file_name.clone())
    }

    /// Get file extension
    pub fn file_extension(&self) -> Option<String> {
        self.file_path
            .split('.')
            .last()
            .map(|ext| ext.to_lowercase())
    }

    /// Get formatted file size
    pub fn formatted_file_size(&self) -> String {
        let size = self.file_size as f64;
        if size < 1024.0 {
            format!("{} B", size)
        } else if size < 1024.0 * 1024.0 {
            format!("{:.1} KB", size / 1024.0)
        } else if size < 1024.0 * 1024.0 * 1024.0 {
            format!("{:.1} MB", size / (1024.0 * 1024.0))
        } else {
            format!("{:.1} GB", size / (1024.0 * 1024.0 * 1024.0))
        }
    }

    /// Check if the media is associated with any entity
    pub fn has_association(&self) -> bool {
        self.person_id.is_some() || self.event_id.is_some() || self.family_id.is_some()
    }

    /// Get the primary association type
    pub fn primary_association(&self) -> Option<&'static str> {
        if self.person_id.is_some() {
            Some("person")
        } else if self.event_id.is_some() {
            Some("event")
        } else if self.family_id.is_some() {
            Some("family")
        } else {
            None
        }
    }
}

impl From<MediaType> for String {
    fn from(media_type: MediaType) -> Self {
        match media_type {
            MediaType::Photo => "photo".to_string(),
            MediaType::Document => "document".to_string(),
            MediaType::Video => "video".to_string(),
            MediaType::Audio => "audio".to_string(),
        }
    }
}

impl From<String> for MediaType {
    fn from(s: String) -> Self {
        match s.as_str() {
            "photo" => MediaType::Photo,
            "document" => MediaType::Document,
            "video" => MediaType::Video,
            "audio" => MediaType::Audio,
            _ => MediaType::Document, // default
        }
    }
}

impl FromStr for MediaType {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s {
            "photo" => Ok(MediaType::Photo),
            "document" => Ok(MediaType::Document),
            "video" => Ok(MediaType::Video),
            "audio" => Ok(MediaType::Audio),
            _ => Ok(MediaType::Document), // default, no error
        }
    }
}

impl From<CreateMediaInput> for MediaSchema {
    fn from(input: CreateMediaInput) -> Self {
        let now = Utc::now();
        Self {
            id: Uuid::new_v4(),
            person_id: input.person_id,
            event_id: input.event_id,
            family_id: input.family_id,
            file_name: input.file_name,
            file_path: input.file_path,
            file_size: input.file_size,
            mime_type: input.mime_type,
            media_type: input.media_type,
            title: input.title,
            description: input.description,
            capture_date: input.capture_date,
            privacy: input.privacy,
            created_at: now,
            updated_at: now,
        }
    }
}

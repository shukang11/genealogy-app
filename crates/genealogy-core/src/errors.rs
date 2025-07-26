use std::error::Error as StdError;
use thiserror::Error;

/// Core errors for genealogy operations
#[derive(Error, Debug)]
pub enum GenealogyError {
    #[error("Database error: {0}")]
    Database(#[from] sea_orm::DbErr),

    #[error("Person not found: {id}")]
    PersonNotFound { id: uuid::Uuid },

    #[error("Relationship not found: {id}")]
    RelationshipNotFound { id: uuid::Uuid },

    #[error("Invalid relationship: {reason}")]
    InvalidRelationship { reason: String },

    #[error("Validation error: {field} - {message}")]
    Validation { field: String, message: String },

    #[error("Business logic error: {message}")]
    BusinessLogic { message: String },

    #[error("Not found: {0}")]
    NotFound(String),

    #[error("Internal error: {0}")]
    Internal(String),

    #[error("Conflict: {0}")]
    Conflict(String),

    #[error("IO error: {0}")]
    IoError(#[from] std::io::Error),

    #[error("Invalid operation: {0}")]
    InvalidOperation(String),

    #[error("Database error: {0}")]
    ExternalError(#[from] Box<dyn StdError + Send + Sync>),

    #[error("Invalid input: {0}")]
    InvalidInput(String),
}

pub type Result<T> = std::result::Result<T, GenealogyError>;

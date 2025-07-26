use thiserror::Error;

#[derive(Error, Debug)]
pub enum GenealogyError {
    #[error("Person not found with ID: {id}")]
    PersonNotFound { id: String },
    
    #[error("Relationship not found with ID: {id}")]
    RelationshipNotFound { id: String },
    
    #[error("Family not found with ID: {id}")]
    FamilyNotFound { id: String },
    
    #[error("Event not found with ID: {id}")]
    EventNotFound { id: String },
    
    #[error("Media not found with ID: {id}")]
    MediaNotFound { id: String },
    
    #[error("User not found with ID: {id}")]
    UserNotFound { id: String },
    
    #[error("Invalid date range: birth date {birth} is after death date {death}")]
    InvalidDateRange { birth: String, death: String },
    
    #[error("Circular relationship detected between {person1} and {person2}")]
    CircularRelationship { person1: String, person2: String },
    
    #[error("Duplicate relationship: {relationship_type} already exists between {person1} and {person2}")]
    DuplicateRelationship {
        relationship_type: String,
        person1: String,
        person2: String,
    },
    
    #[error("Invalid file format: {format}")]
    InvalidFileFormat { format: String },
    
    #[error("File not found: {path}")]
    FileNotFound { path: String },
    
    #[error("Database error: {message}")]
    DatabaseError { message: String },
    
    #[error("Authentication error: {message}")]
    AuthenticationError { message: String },
    
    #[error("Authorization error: {message}")]
    AuthorizationError { message: String },
    
    #[error("Validation error: {field} - {message}")]
    ValidationError { field: String, message: String },
}
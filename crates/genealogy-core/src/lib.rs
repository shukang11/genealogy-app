pub mod conversions;
pub mod database;
pub mod errors;
pub mod services;
pub mod utils;

pub use database::*;
pub use errors::*;
pub use services::{
    EventService, FamilyService, MediaService, PersonService, ProjectService, RelationshipService,
};
pub use utils::PersonIdGenerator;

// Re-export commonly used types
pub use genealogy_database::entities;
pub use genealogy_types::{
    event::*, family::*, media::*, person::*, project::*, relationship::*,
    GenealogyError,
};

use sea_orm::entity::prelude::DatabaseConnection;
use sea_orm::{ConnectOptions, Database};
use std::time::Duration;

pub use sea_orm::DbErr;
pub type DBConnection = DatabaseConnection;

/// Get database connection with optimized settings
pub async fn get_db_conn(uri: String) -> std::result::Result<DBConnection, DbErr> {
    let mut opt = ConnectOptions::new(uri.clone());
    opt.max_connections(1000)
        .min_connections(5)
        .connect_timeout(Duration::from_secs(30))
        .idle_timeout(Duration::from_secs(8))
        .sqlx_logging(false);

    let db = Database::connect(opt).await?;
    tracing::info!("Database connected: {}", uri);
    Ok(db)
}

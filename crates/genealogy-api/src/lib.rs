mod commands;
mod error;
mod state;

pub use commands::*;
pub use error::{ApiError, ApiResult};
pub use state::AppState;

use sea_orm::DatabaseConnection;
use std::sync::Arc;
use tauri::{AppHandle, Manager};

pub async fn initialize_database() -> Result<DatabaseConnection, sea_orm::DbErr> {
    use sea_orm::{Database, ConnectOptions};
    
    let database_url = "sqlite:./genealogy.db?mode=rwc";
    let mut opt = ConnectOptions::new(database_url);
    opt.max_connections(100)
        .min_connections(5)
        .connect_timeout(std::time::Duration::from_secs(8))
        .acquire_timeout(std::time::Duration::from_secs(8))
        .idle_timeout(std::time::Duration::from_secs(8))
        .max_lifetime(std::time::Duration::from_secs(8))
        .sqlx_logging(true);

    Database::connect(opt).await
}

pub fn setup_app_state(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let rt = tokio::runtime::Runtime::new()?;
    let db = rt.block_on(initialize_database())?;
    
    let state = AppState {
        db: Arc::new(db),
    };
    
    app.manage(state);
    Ok(())
}
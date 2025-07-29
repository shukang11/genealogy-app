mod commands;

use commands::*;

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_log::Builder::default().build())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            greet,
            // Project management commands
            create_project,
            find_all_projects,
            get_projects,
            get_project,
            update_project,
            delete_project,
            // Genealogy management commands
            create_genealogy,
            get_genealogies,
            clone_genealogy,
            // Person management commands
            create_person,
            get_persons,
            get_person,
            update_person,
            delete_person,
            // Relationship management commands
            create_relationship,
            get_relationships,
            get_person_relationships,
            update_relationship,
            delete_relationship,
            // Event management commands
            create_event,
            get_events,
            get_event,
            get_person_events,
            get_events_by_type,
            update_event,
            delete_event,
            // Family management commands
            create_family,
            get_families,
            get_family,
            update_family,
            delete_family,
            add_family_member,
            remove_family_member,
            get_family_members,
            get_person_families,
            // Media management commands
            create_media,
            get_media,
            get_media_by_id,
            get_person_media,
            get_media_by_type,
            update_media,
            delete_media,
            // Search commands
            global_search,
            search_persons,
            search_families,
            search_events,
            get_search_suggestions,
            search_by_location,
            search_by_date_range,
            advanced_person_search,
            // Family Tree commands
            build_family_tree,
            find_shortest_path,
            find_common_ancestors,
            // Statistics commands
            get_overview_stats,
            get_family_stats,
            get_media_stats,
            get_event_type_stats,
            get_birth_trends,
            get_age_distribution,
            get_location_stats,
            get_growth_trends,
            // Export/Import commands
            export_html,
            export_pdf,
            export_gedcom,
            import_gedcom
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

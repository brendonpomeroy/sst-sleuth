mod sst_stream;

use sst_stream::StreamState;

/// Write UTF-8 text to a path the user chose via the save dialog.
///
/// Privileged file I/O lives in Rust behind a narrow command rather than the
/// broad `fs` plugin: the frontend only ever hands us a path the user already
/// picked, and we surface failures as a structured string the repository maps.
#[tauri::command]
fn write_text_file(path: String, contents: String) -> Result<(), String> {
    std::fs::write(&path, contents).map_err(|e| format!("io: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(StreamState::default())
        .invoke_handler(tauri::generate_handler![
            write_text_file,
            sst_stream::start_sst_stream,
            sst_stream::stop_sst_stream
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

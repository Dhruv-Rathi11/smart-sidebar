use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tokio::sync::RwLock;

pub const MAX_STORAGE_VALUE_BYTES: usize = 100 * 1024; // 100 KB size limit

pub struct StorageManager {
    base_dir: PathBuf,
    cache: Arc<RwLock<HashMap<String, Value>>>,
    app_handle: Arc<RwLock<Option<AppHandle>>>,
}

impl StorageManager {
    pub fn new() -> Self {
        let mut base = dirs_sys_app_data().unwrap_or_else(|| PathBuf::from("."));
        base.push("SlimBar");
        base.push("data");
        let _ = fs::create_dir_all(&base);

        let cache = HashMap::new();

        Self {
            base_dir: base,
            cache: Arc::new(RwLock::new(cache)),
            app_handle: Arc::new(RwLock::new(None)),
        }
    }

    pub async fn set_app_handle(&self, handle: AppHandle) {
        let mut guard = self.app_handle.write().await;
        *guard = Some(handle);
    }

    fn key_to_filename(&self, key: &str) -> PathBuf {
        let sanitized = key
            .replace("slimbar:", "")
            .replace(":", "_")
            .replace("/", "_")
            .replace("\\", "_");

        let file_name = match sanitized.as_str() {
            "settings" => "settings.json",
            "layout" => "layout.json",
            "tasks" => "tasks.json",
            "notes" => "notes.json",
            "pomodoro" => "pomodoro.json",
            "counters" => "counters.json",
            "countdowns" => "countdowns.json",
            "calendar_cache" | "calendarCache" => "calendar-cache.json",
            "license" => "license.json",
            other => {
                if other.is_empty() {
                    "general.json"
                } else {
                    return self.base_dir.join(format!("{}.json", other));
                }
            }
        };

        self.base_dir.join(file_name)
    }

    pub async fn get(&self, key: &str) -> Option<Value> {
        // 1. Check in-memory cache
        {
            let cache = self.cache.read().await;
            if let Some(val) = cache.get(key) {
                return Some(val.clone());
            }
        }

        // 2. Read from disk with corruption recovery
        let file_path = self.key_to_filename(key);
        if !file_path.exists() {
            return None;
        }

        let val = Self::read_with_recovery(&file_path);
        if let Some(ref v) = val {
            let mut cache = self.cache.write().await;
            cache.insert(key.to_string(), v.clone());
        }

        val
    }

    pub async fn set(&self, key: String, value: Value) -> Result<(), String> {
        let serialized = serde_json::to_string(&value).map_err(|e| e.to_string())?;
        if serialized.len() > MAX_STORAGE_VALUE_BYTES {
            return Err(format!(
                "Payload size ({} bytes) exceeds limit of {} bytes",
                serialized.len(),
                MAX_STORAGE_VALUE_BYTES
            ));
        }

        // 1. Update in-memory cache
        {
            let mut cache = self.cache.write().await;
            cache.insert(key.clone(), value.clone());
        }

        // 2. Emit cross-window event so all webviews update live
        {
            let guard = self.app_handle.read().await;
            if let Some(ref app) = *guard {
                let _ = app.emit(
                    "storage://changed",
                    serde_json::json!({
                        "key": key,
                        "value": value
                    }),
                );
            }
        }

        // 3. Persist atomically to disk
        let file_path = self.key_to_filename(&key);
        Self::atomic_write(&file_path, &serialized)?;

        Ok(())
    }

    pub async fn remove(&self, key: &str) -> Result<(), String> {
        // 1. Remove from cache
        {
            let mut cache = self.cache.write().await;
            cache.remove(key);
        }

        // 2. Emit event
        {
            let guard = self.app_handle.read().await;
            if let Some(ref app) = *guard {
                let _ = app.emit(
                    "storage://changed",
                    serde_json::json!({
                        "key": key,
                        "value": serde_json::Value::Null
                    }),
                );
            }
        }

        // 3. Remove disk file if exists
        let file_path = self.key_to_filename(key);
        if file_path.exists() {
            let _ = fs::remove_file(file_path);
        }

        Ok(())
    }

    pub async fn wipe_all_data(&self) -> Result<(), String> {
        {
            let mut cache = self.cache.write().await;
            cache.clear();
        }

        if self.base_dir.exists() {
            let _ = fs::remove_dir_all(&self.base_dir);
            let _ = fs::create_dir_all(&self.base_dir);
        }

        // Notify all windows
        let guard = self.app_handle.read().await;
        if let Some(ref app) = *guard {
            let _ = app.emit("storage://wiped", ());
        }

        Ok(())
    }

    pub async fn export_all_data(&self) -> Result<Value, String> {
        let mut map = serde_json::Map::new();

        if let Ok(entries) = fs::read_dir(&self.base_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|e| e.to_str()) == Some("json") {
                    let key = path.file_stem().and_then(|s| s.to_str()).unwrap_or("");
                    if let Some(val) = Self::read_with_recovery(&path) {
                        map.insert(key.to_string(), val);
                    }
                }
            }
        }

        Ok(Value::Object(map))
    }

    /// Performs an atomic write by writing to a temporary file,
    /// creating a .bak copy of the current file, and renaming the temp file.
    pub fn atomic_write(path: &Path, content: &str) -> Result<(), String> {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }

        let tmp_path = path.with_extension("tmp");
        let bak_path = path.with_extension("bak");

        // 1. Write content to temp file
        fs::write(&tmp_path, content).map_err(|e| format!("Failed to write tmp file: {}", e))?;

        // 2. Create backup of current file if it exists
        if path.exists() {
            let _ = fs::copy(path, &bak_path);
        }

        // 3. Rename temp file to target path atomically
        fs::rename(&tmp_path, path).map_err(|e| format!("Failed to rename tmp file: {}", e))?;

        Ok(())
    }

    /// Reads JSON file with automatic corruption recovery:
    /// - If valid JSON, returns Value.
    /// - If corrupt, moves file to .corrupt.bak, attempts to restore from .bak.
    /// - If .bak is also missing or invalid, logs a warning and returns None.
    pub fn read_with_recovery(path: &Path) -> Option<Value> {
        if !path.exists() {
            return None;
        }

        let content = match fs::read_to_string(path) {
            Ok(c) => c,
            Err(_) => return None,
        };

        match serde_json::from_str::<Value>(&content) {
            Ok(val) => Some(val),
            Err(err) => {
                eprintln!(
                    "[SlimBar Storage Warning] Corrupt JSON detected at {:?}: {}. Initiating recovery...",
                    path, err
                );

                // Preserve corrupted file for forensics
                let corrupt_path = path.with_extension("corrupt.bak");
                let _ = fs::rename(path, &corrupt_path);

                // Try restoring from .bak
                let bak_path = path.with_extension("bak");
                if bak_path.exists() {
                    if let Ok(bak_content) = fs::read_to_string(&bak_path) {
                        if let Ok(val) = serde_json::from_str::<Value>(&bak_content) {
                            eprintln!("[SlimBar Storage] Restored data from backup: {:?}", bak_path);
                            let _ = fs::copy(&bak_path, path);
                            return Some(val);
                        }
                    }
                }

                None
            }
        }
    }
}

fn dirs_sys_app_data() -> Option<PathBuf> {
    std::env::var_os("APPDATA").map(PathBuf::from)
}

// ============================================================================
// UNIT TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    fn setup_test_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join("slimbar_test").join(name);
        let _ = fs::remove_dir_all(&dir);
        let _ = fs::create_dir_all(&dir);
        dir
    }

    #[test]
    fn test_atomic_write_and_recovery() {
        let dir = setup_test_dir("atomic");
        let file = dir.join("settings.json");

        // 1. Initial write
        let content1 = r#"{"theme":"dark","edge":"top"}"#;
        assert!(StorageManager::atomic_write(&file, content1).is_ok());

        let read1 = StorageManager::read_with_recovery(&file);
        assert!(read1.is_some());
        assert_eq!(read1.unwrap()["theme"], "dark");

        // 2. Second write updates backup
        let content2 = r#"{"theme":"light","edge":"top"}"#;
        assert!(StorageManager::atomic_write(&file, content2).is_ok());
        assert_eq!(StorageManager::read_with_recovery(&file).unwrap()["theme"], "light");

        // 3. Simulate corrupt primary file
        fs::write(&file, "{corrupt json").unwrap();

        // 4. Recovery should fall back to backup (which was content1 or content2)
        let recovered = StorageManager::read_with_recovery(&file);
        assert!(recovered.is_some());
        assert_eq!(recovered.unwrap()["edge"], "top");
    }

    #[test]
    fn test_size_limit_rejection() {
        let manager = StorageManager::new();
        let large_string = "a".repeat(MAX_STORAGE_VALUE_BYTES + 10);
        let val = serde_json::json!({ "huge": large_string });

        tokio::runtime::Runtime::new().unwrap().block_on(async {
            let res = manager.set("test_large".into(), val).await;
            assert!(res.is_err());
            assert!(res.unwrap_err().contains("exceeds limit"));
        });
    }
}

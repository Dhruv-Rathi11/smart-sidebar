use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::RwLock;

pub struct StorageManager {
    file_path: PathBuf,
    data: Arc<RwLock<HashMap<String, Value>>>,
}

impl StorageManager {
    pub fn new() -> Self {
        let mut app_data = dirs_sys_app_data().unwrap_or_else(|| PathBuf::from("."));
        app_data.push("SlimBar");
        let _ = fs::create_dir_all(&app_data);
        let file_path = app_data.join("storage.json");

        let initial_data = if file_path.exists() {
            fs::read_to_string(&file_path)
                .ok()
                .and_then(|content| serde_json::from_str(&content).ok())
                .unwrap_or_default()
        } else {
            HashMap::new()
        };

        Self {
            file_path,
            data: Arc::new(RwLock::new(initial_data)),
        }
    }

    pub async fn get(&self, key: &str) -> Option<Value> {
        let map = self.data.read().await;
        map.get(key).cloned()
    }

    pub async fn set(&self, key: String, value: Value) {
        {
            let mut map = self.data.write().await;
            map.insert(key, value);
        }
        self.persist().await;
    }

    pub async fn remove(&self, key: &str) {
        {
            let mut map = self.data.write().await;
            map.remove(key);
        }
        self.persist().await;
    }

    async fn persist(&self) {
        let map = self.data.read().await;
        if let Ok(content) = serde_json::to_string_pretty(&*map) {
            let _ = fs::write(&self.file_path, content);
        }
    }
}

fn dirs_sys_app_data() -> Option<PathBuf> {
    std::env::var_os("APPDATA").map(PathBuf::from)
}

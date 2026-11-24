use std::collections::HashMap;
use std::sync::Arc;
use tauri::{Emitter, WebviewWindow};
use tokio::sync::Mutex;
use tokio::task::JoinHandle;

pub struct SchedulerManager {
    tasks: Arc<Mutex<HashMap<String, JoinHandle<()>>>>,
}

impl SchedulerManager {
    pub fn new() -> Self {
        Self {
            tasks: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub async fn schedule_at(&self, window: WebviewWindow, id: String, when_ms: u64) {
        let mut map = self.tasks.lock().await;
        if let Some(existing) = map.remove(&id) {
            existing.abort();
        }

        let now_ms = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64;

        let delay_ms = when_ms.saturating_sub(now_ms);
        let task_id = id.clone();

        let handle = tokio::spawn(async move {
            tokio::time::sleep(tokio::time::Duration::from_millis(delay_ms)).await;
            let _ = window.emit("scheduler://fire", task_id);
        });

        map.insert(id, handle);
    }

    pub async fn cancel(&self, id: &str) {
        let mut map = self.tasks.lock().await;
        if let Some(handle) = map.remove(id) {
            handle.abort();
        }
    }
}

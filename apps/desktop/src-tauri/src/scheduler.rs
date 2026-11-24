use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tokio::sync::Mutex;
use tokio::task::JoinHandle;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ScheduledJob {
    pub id: String,
    pub when_ms: u64,
    pub interval_ms: Option<u64>,
    pub job_type: String,
}

pub struct SchedulerManager {
    file_path: PathBuf,
    jobs: Arc<Mutex<HashMap<String, ScheduledJob>>>,
    tasks: Arc<Mutex<HashMap<String, JoinHandle<()>>>>,
    app_handle: Arc<Mutex<Option<AppHandle>>>,
}

impl SchedulerManager {
    pub fn new() -> Self {
        let mut path = dirs_sys_app_data().unwrap_or_else(|| PathBuf::from("."));
        path.push("SlimBar");
        path.push("data");
        let _ = fs::create_dir_all(&path);
        let file_path = path.join("scheduler.json");

        let initial_jobs = if file_path.exists() {
            fs::read_to_string(&file_path)
                .ok()
                .and_then(|s| serde_json::from_str::<HashMap<String, ScheduledJob>>(&s).ok())
                .unwrap_or_default()
        } else {
            HashMap::new()
        };

        Self {
            file_path,
            jobs: Arc::new(Mutex::new(initial_jobs)),
            tasks: Arc::new(Mutex::new(HashMap::new())),
            app_handle: Arc::new(Mutex::new(None)),
        }
    }

    pub async fn init(&self, app_handle: AppHandle) {
        {
            let mut guard = self.app_handle.lock().await;
            *guard = Some(app_handle.clone());
        }

        // Check overdue jobs on startup (e.g. PC slept or app was closed during Pomodoro)
        self.recompute_and_dispatch_overdue().await;

        // Ensure default recurring intervals are scheduled
        let now_ms = Self::current_time_ms();
        // 1. Calendar refresh: every 15 minutes
        self.schedule(
            "calendar-refresh".into(),
            now_ms + 15 * 60 * 1000,
            Some(15 * 60 * 1000),
            "calendar-refresh".into(),
        )
        .await;

        // 2. License refresh: every 24 hours
        self.schedule(
            "license-refresh".into(),
            now_ms + 24 * 60 * 60 * 1000,
            Some(24 * 60 * 60 * 1000),
            "license-refresh".into(),
        )
        .await;
    }

    pub async fn recompute_and_dispatch_overdue(&self) {
        let now_ms = Self::current_time_ms();
        let overdue_jobs: Vec<ScheduledJob> = {
            let jobs = self.jobs.lock().await;
            jobs.values()
                .filter(|j| j.when_ms <= now_ms)
                .cloned()
                .collect()
        };

        let app_guard = self.app_handle.lock().await;
        if let Some(ref app) = *app_guard {
            for job in overdue_jobs {
                // If it was a pomodoro timer that ended while app was closed or PC slept
                let _ = app.emit(
                    "scheduler://fire",
                    serde_json::json!({
                        "id": job.id,
                        "jobType": job.job_type,
                        "completedWhileClosed": true,
                    }),
                );

                if let Some(interval) = job.interval_ms {
                    // Reschedule next recurring occurrence
                    drop(app_guard);
                    self.schedule(job.id, now_ms + interval, Some(interval), job.job_type)
                        .await;
                    return;
                } else {
                    self.cancel(&job.id).await;
                }
            }
        }
    }

    pub async fn schedule(
        &self,
        id: String,
        when_ms: u64,
        interval_ms: Option<u64>,
        job_type: String,
    ) {
        let now_ms = Self::current_time_ms();
        let delay_ms = when_ms.saturating_sub(now_ms);

        let job = ScheduledJob {
            id: id.clone(),
            when_ms,
            interval_ms,
            job_type: job_type.clone(),
        };

        // 1. Persist to map & disk
        {
            let mut map = self.jobs.lock().await;
            map.insert(id.clone(), job.clone());
            self.persist_jobs(&map);
        }

        // 2. Abort existing running task if any
        {
            let mut tasks = self.tasks.lock().await;
            if let Some(h) = tasks.remove(&id) {
                h.abort();
            }
        }

        // 3. Spawn asynchronous Tokio timer
        let app_handle_lock = self.app_handle.clone();
        let self_jobs = self.jobs.clone();
        let file_path = self.file_path.clone();

        let handle = tokio::spawn(async move {
            tokio::time::sleep(tokio::time::Duration::from_millis(delay_ms)).await;

            let app_guard = app_handle_lock.lock().await;
            if let Some(ref app) = *app_guard {
                let _ = app.emit(
                    "scheduler://fire",
                    serde_json::json!({
                        "id": id,
                        "jobType": job_type,
                        "completedWhileClosed": false,
                    }),
                );
            }

            // Remove non-recurring job from persistence
            if interval_ms.is_none() {
                let mut map = self_jobs.lock().await;
                map.remove(&id);
                if let Ok(content) = serde_json::to_string_pretty(&*map) {
                    let _ = fs::write(&file_path, content);
                }
            }
        });

        let mut tasks = self.tasks.lock().await;
        tasks.insert(id, handle);
    }

    pub async fn cancel(&self, id: &str) {
        {
            let mut tasks = self.tasks.lock().await;
            if let Some(h) = tasks.remove(id) {
                h.abort();
            }
        }

        {
            let mut map = self.jobs.lock().await;
            map.remove(id);
            self.persist_jobs(&map);
        }
    }

    fn persist_jobs(&self, map: &HashMap<String, ScheduledJob>) {
        if let Ok(content) = serde_json::to_string_pretty(map) {
            let tmp = self.file_path.with_extension("tmp");
            if fs::write(&tmp, content).is_ok() {
                let _ = fs::rename(&tmp, &self.file_path);
            }
        }
    }

    pub fn current_time_ms() -> u64 {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64
    }
}

fn dirs_sys_app_data() -> Option<PathBuf> {
    std::env::var_os("APPDATA").map(PathBuf::from)
}

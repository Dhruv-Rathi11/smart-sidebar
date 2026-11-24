use base64::Engine;
use serde::{Deserialize, Serialize};
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession,
    GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus,
};
use windows::Storage::Streams::DataReader;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MediaState {
    pub source_app_id: Option<String>,
    pub source_app_name: Option<String>,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub artwork: Option<String>,
    pub playing: bool,
    pub volume: f64,
    pub current_time: f64,
    pub duration: f64,
    pub updated_at: u64,
    pub last_played_at: u64,
}

impl Default for MediaState {
    fn default() -> Self {
        Self {
            source_app_id: None,
            source_app_name: None,
            title: None,
            artist: None,
            album: None,
            artwork: None,
            playing: false,
            volume: 1.0,
            current_time: 0.0,
            duration: 0.0,
            updated_at: 0,
            last_played_at: 0,
        }
    }
}

/// Pure function to pick the active MediaState among all available sessions:
/// 1. If any are playing, pick the playing one with the most recent updated_at.
/// 2. If none are playing, pick the one with the most recent last_played_at.
/// 3. Returns None if empty.
pub fn pick_active(sessions: &[MediaState]) -> Option<MediaState> {
    if sessions.is_empty() {
        return None;
    }

    let mut playing: Vec<&MediaState> = sessions.iter().filter(|s| s.playing).collect();
    if !playing.is_empty() {
        playing.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
        return Some((*playing[0]).clone());
    }

    let mut all: Vec<&MediaState> = sessions.iter().collect();
    all.sort_by(|a, b| b.last_played_at.cmp(&a.last_played_at));
    all.first().copied().cloned()
}

pub struct MediaController;

impl MediaController {
    fn get_manager() -> Option<GlobalSystemMediaTransportControlsSessionManager> {
        let op = GlobalSystemMediaTransportControlsSessionManager::RequestAsync().ok()?;
        op.get().ok()
    }

    fn get_sessions(
        manager: &GlobalSystemMediaTransportControlsSessionManager,
    ) -> Vec<GlobalSystemMediaTransportControlsSession> {
        let mut list = Vec::new();
        if let Ok(sessions) = manager.GetSessions() {
            for session in sessions {
                list.push(session);
            }
        }
        list
    }

    fn session_to_state(
        session: &GlobalSystemMediaTransportControlsSession,
        now_ms: u64,
    ) -> Option<MediaState> {
        let app_id = session.SourceAppUserModelId().ok().map(|s| s.to_string());
        let app_name = app_id.as_ref().map(|id| {
            if id.to_lowercase().contains("spotify") {
                "Spotify".to_string()
            } else if id.to_lowercase().contains("chrome") {
                "Chrome".to_string()
            } else if id.to_lowercase().contains("msedge") {
                "Edge".to_string()
            } else {
                "Media Player".to_string()
            }
        });

        let mut playing = false;
        if let Ok(info) = session.GetPlaybackInfo() {
            if let Ok(status) = info.PlaybackStatus() {
                playing = status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing;
            }
        }

        let mut current_time = 0.0;
        let mut duration = 0.0;
        if let Ok(timeline) = session.GetTimelineProperties() {
            if let Ok(pos) = timeline.Position() {
                current_time = pos.Duration as f64 / 10_000_000.0;
            }
            if let Ok(dur) = timeline.EndTime() {
                duration = dur.Duration as f64 / 10_000_000.0;
            }
        }

        let mut title = None;
        let mut artist = None;
        let mut album = None;
        let mut artwork = None;

        if let Ok(props_op) = session.TryGetMediaPropertiesAsync() {
            if let Ok(props) = props_op.get() {
                if let Ok(t) = props.Title() {
                    let s = t.to_string();
                    if !s.trim().is_empty() {
                        title = Some(s);
                    }
                }
                if let Ok(a) = props.Artist() {
                    let s = a.to_string();
                    if !s.trim().is_empty() {
                        artist = Some(s);
                    }
                }
                if let Ok(al) = props.AlbumTitle() {
                    let s = al.to_string();
                    if !s.trim().is_empty() {
                        album = Some(s);
                    }
                }

                if let Ok(thumb_ref) = props.Thumbnail() {
                    if let Ok(stream_op) = thumb_ref.OpenReadAsync() {
                        if let Ok(stream) = stream_op.get() {
                            if let Ok(size) = stream.Size() {
                                if size > 0 && size < 5 * 1024 * 1024 {
                                    if let Ok(reader) = DataReader::CreateDataReader(&stream) {
                                        if let Ok(load_op) = reader.LoadAsync(size as u32) {
                                            if load_op.get().is_ok() {
                                                let mut buf = vec![0u8; size as usize];
                                                if reader.ReadBytes(&mut buf).is_ok() {
                                                    let b64 = base64::engine::general_purpose::STANDARD
                                                        .encode(&buf);
                                                    artwork = Some(format!("data:image/jpeg;base64,{}", b64));
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        if title.is_none() && artist.is_none() {
            return None;
        }

        Some(MediaState {
            source_app_id: app_id,
            source_app_name: app_name,
            title,
            artist,
            album,
            artwork,
            playing,
            volume: 1.0,
            current_time,
            duration,
            updated_at: now_ms,
            last_played_at: if playing { now_ms } else { 0 },
        })
    }

    pub fn get_active_media(now_ms: u64) -> Option<MediaState> {
        let manager = Self::get_manager()?;
        let sessions = Self::get_sessions(&manager);
        let states: Vec<MediaState> = sessions
            .iter()
            .filter_map(|s| Self::session_to_state(s, now_ms))
            .collect();

        pick_active(&states)
    }

    fn get_preferred_session(
        manager: &GlobalSystemMediaTransportControlsSessionManager,
    ) -> Option<GlobalSystemMediaTransportControlsSession> {
        let sessions = Self::get_sessions(manager);
        for s in &sessions {
            if let Ok(info) = s.GetPlaybackInfo() {
                if let Ok(status) = info.PlaybackStatus() {
                    if status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing {
                        return Some(s.clone());
                    }
                }
            }
        }
        sessions.first().cloned().or_else(|| manager.GetCurrentSession().ok())
    }

    pub fn toggle() {
        if let Some(manager) = Self::get_manager() {
            if let Some(session) = Self::get_preferred_session(&manager) {
                let _ = session.TryTogglePlayPauseAsync().map(|op| op.get());
            }
        }
    }

    pub fn play() {
        if let Some(manager) = Self::get_manager() {
            if let Some(session) = Self::get_preferred_session(&manager) {
                let _ = session.TryPlayAsync().map(|op| op.get());
            }
        }
    }

    pub fn pause() {
        if let Some(manager) = Self::get_manager() {
            if let Some(session) = Self::get_preferred_session(&manager) {
                let _ = session.TryPauseAsync().map(|op| op.get());
            }
        }
    }

    pub fn next() {
        if let Some(manager) = Self::get_manager() {
            if let Some(session) = Self::get_preferred_session(&manager) {
                let _ = session.TrySkipNextAsync().map(|op| op.get());
            }
        }
    }

    pub fn previous() {
        if let Some(manager) = Self::get_manager() {
            if let Some(session) = Self::get_preferred_session(&manager) {
                let _ = session.TrySkipPreviousAsync().map(|op| op.get());
            }
        }
    }

    pub fn seek(position_sec: f64) {
        if let Some(manager) = Self::get_manager() {
            if let Some(session) = Self::get_preferred_session(&manager) {
                let ticks = (position_sec * 10_000_000.0) as i64;
                let _ = session.TryChangePlaybackPositionAsync(ticks).map(|op| op.get());
            }
        }
    }
}

// ============================================================================
// UNIT TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    fn mock_state(
        id: &str,
        title: &str,
        playing: bool,
        updated_at: u64,
        last_played_at: u64,
    ) -> MediaState {
        MediaState {
            source_app_id: Some(id.to_string()),
            source_app_name: Some("test".to_string()),
            title: Some(title.to_string()),
            artist: Some("Test Artist".to_string()),
            album: None,
            artwork: None,
            playing,
            volume: 1.0,
            current_time: 10.0,
            duration: 100.0,
            updated_at,
            last_played_at,
        }
    }

    #[test]
    fn test_returns_none_when_empty() {
        assert_eq!(pick_active(&[]), None);
    }

    #[test]
    fn test_returns_single_paused_track() {
        let single = mock_state("101", "Paused Song", false, 1000, 1000);
        let result = pick_active(&[single.clone()]);
        assert_eq!(result, Some(single));
    }

    #[test]
    fn test_returns_most_recently_updated_when_two_playing() {
        let t1 = mock_state("101", "Song 1", true, 2000, 2000);
        let t2 = mock_state("102", "Song 2", true, 3000, 3000);
        let result = pick_active(&[t1, t2.clone()]);
        assert_eq!(result, Some(t2));
    }

    #[test]
    fn test_returns_playing_track_when_one_playing_one_paused() {
        let paused = mock_state("101", "Paused", false, 5000, 5000);
        let playing = mock_state("102", "Playing", true, 1000, 1000);
        let result = pick_active(&[paused, playing.clone()]);
        assert_eq!(result, Some(playing));
    }

    #[test]
    fn test_returns_highest_last_played_when_all_paused() {
        let t1 = mock_state("101", "Old Song", false, 4000, 1000);
        let t2 = mock_state("102", "Recent Song", false, 2000, 3000);
        let t3 = mock_state("103", "Ancient Song", false, 5000, 500);
        let result = pick_active(&[t1, t2.clone(), t3]);
        assert_eq!(result, Some(t2));
    }
}

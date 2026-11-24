use base64::Engine;
use serde::{Deserialize, Serialize};
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession,
    GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus,
};
use windows::Storage::Streams::DataReader;

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct MediaPayload {
    pub title: String,
    pub artist: String,
    pub artwork: Option<String>,
    #[serde(rename = "isPlaying")]
    pub is_playing: bool,
    #[serde(rename = "hasSession")]
    pub has_session: bool,
}

pub struct MediaController;

impl MediaController {
    /// Selects the best active session:
    /// Chooses the playing session first, otherwise the current/last-active session.
    fn get_preferred_session(
        manager: &GlobalSystemMediaTransportControlsSessionManager,
    ) -> Option<GlobalSystemMediaTransportControlsSession> {
        if let Ok(sessions) = manager.GetSessions() {
            let mut best_session: Option<GlobalSystemMediaTransportControlsSession> = None;
            for session in sessions {
                if let Ok(playback_info) = session.GetPlaybackInfo() {
                    if let Ok(status) = playback_info.PlaybackStatus() {
                        if status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing {
                            return Some(session);
                        }
                    }
                }
                if best_session.is_none() {
                    best_session = Some(session);
                }
            }
            if best_session.is_some() {
                return best_session;
            }
        }

        manager.GetCurrentSession().ok()
    }

    /// Reads media properties from the currently preferred session
    pub fn get_current_media() -> MediaPayload {
        let manager_async = GlobalSystemMediaTransportControlsSessionManager::RequestAsync();
        let manager = match manager_async.and_then(|op| op.get()) {
            Ok(mgr) => mgr,
            Err(_) => {
                return MediaPayload {
                    title: "Nothing playing".into(),
                    artist: String::new(),
                    artwork: None,
                    is_playing: false,
                    has_session: false,
                }
            }
        };

        let session = match Self::get_preferred_session(&manager) {
            Some(s) => s,
            None => {
                return MediaPayload {
                    title: "Nothing playing".into(),
                    artist: String::new(),
                    artwork: None,
                    is_playing: false,
                    has_session: false,
                }
            }
        };

        let mut is_playing = false;
        if let Ok(info) = session.GetPlaybackInfo() {
            if let Ok(status) = info.PlaybackStatus() {
                is_playing = status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing;
            }
        }

        let mut title = "Nothing playing".to_string();
        let mut artist = String::new();
        let mut artwork: Option<String> = None;

        if let Ok(props_op) = session.TryGetMediaPropertiesAsync() {
            if let Ok(props) = props_op.get() {
                if let Ok(t) = props.Title() {
                    let s = t.to_string();
                    if !s.trim().is_empty() {
                        title = s;
                    }
                }
                if let Ok(a) = props.Artist() {
                    artist = a.to_string();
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
                                                    artwork = Some(base64::engine::general_purpose::STANDARD.encode(&buf));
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

        MediaPayload {
            title,
            artist,
            artwork,
            is_playing,
            has_session: true,
        }
    }

    pub fn play_pause() {
        let manager_async = GlobalSystemMediaTransportControlsSessionManager::RequestAsync();
        if let Ok(manager) = manager_async.and_then(|op| op.get()) {
            if let Some(session) = Self::get_preferred_session(&manager) {
                let _ = session.TryTogglePlayPauseAsync().map(|op| op.get());
            }
        }
    }

    pub fn next() {
        let manager_async = GlobalSystemMediaTransportControlsSessionManager::RequestAsync();
        if let Ok(manager) = manager_async.and_then(|op| op.get()) {
            if let Some(session) = Self::get_preferred_session(&manager) {
                let _ = session.TrySkipNextAsync().map(|op| op.get());
            }
        }
    }

    pub fn previous() {
        let manager_async = GlobalSystemMediaTransportControlsSessionManager::RequestAsync();
        if let Ok(manager) = manager_async.and_then(|op| op.get()) {
            if let Some(session) = Self::get_preferred_session(&manager) {
                let _ = session.TrySkipPreviousAsync().map(|op| op.get());
            }
        }
    }
}

use base64::Engine;
use serde::{Deserialize, Serialize};
use std::net::TcpListener;
use std::sync::Arc;
use tokio::sync::oneshot;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct PkceChallenge {
    pub verifier: String,
    pub challenge: String,
}

pub struct OAuthLoopback;

impl OAuthLoopback {
    /// Generates a PKCE code verifier and S256 code challenge
    pub fn generate_pkce() -> PkceChallenge {
        use std::time::SystemTime;
        let seed = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        let raw = format!("slimbar_pkce_verifier_{}_{}", seed, std::process::id());
        let verifier = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(raw.as_bytes());

        // Simple S256 / SHA-256 computation
        use windows::Win32::Security::Cryptography::{
            BCryptCloseAlgorithmProvider, BCryptCreateHash, BCryptDestroyHash, BCryptFinishHash,
            BCryptHashData, BCryptOpenAlgorithmProvider, BCRYPT_ALG_HANDLE,
            BCRYPT_HASH_HANDLE, BCRYPT_SHA256_ALGORITHM,
        };

        let mut hash_output = vec![0u8; 32];
        unsafe {
            let mut alg_handle = BCRYPT_ALG_HANDLE::default();
            if BCryptOpenAlgorithmProvider(&mut alg_handle, BCRYPT_SHA256_ALGORITHM, None, 0).is_ok() {
                let mut hash_handle = BCRYPT_HASH_HANDLE::default();
                if BCryptCreateHash(alg_handle, &mut hash_handle, None, None, 0).is_ok() {
                    let _ = BCryptHashData(hash_handle, verifier.as_bytes(), 0);
                    let _ = BCryptFinishHash(hash_handle, &mut hash_output, 0);
                    let _ = BCryptDestroyHash(hash_handle);
                }
                let _ = BCryptCloseAlgorithmProvider(alg_handle, 0);
            }
        }

        let challenge = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(&hash_output);

        PkceChallenge {
            verifier,
            challenge,
        }
    }

    /// Starts a temporary localhost listener for OAuth redirect authorization code and validates state
    pub async fn listen_for_code(port: u16, expected_state: String) -> Result<String, String> {
        let (tx, rx) = oneshot::channel();
        let tx = Arc::new(tokio::sync::Mutex::new(Some(tx)));

        std::thread::spawn(move || {
            let addr = format!("127.0.0.1:{}", port);
            if let Ok(listener) = TcpListener::bind(&addr) {
                if let Ok((mut stream, _)) = listener.accept() {
                    use std::io::{Read, Write};
                    let mut buffer = [0; 2048];
                    let _ = stream.read(&mut buffer);
                    let request = String::from_utf8_lossy(&buffer);

                    // Check state
                    let state_valid = if let Some(state_idx) = request.find("state=") {
                        let sub = &request[state_idx + 6..];
                        let end = sub.find('&').or_else(|| sub.find(' ')).unwrap_or(sub.len());
                        sub[..end] == expected_state
                    } else {
                        false
                    };

                    let code = if state_valid {
                        if let Some(code_idx) = request.find("code=") {
                            let sub = &request[code_idx + 5..];
                            let end = sub.find('&').or_else(|| sub.find(' ')).unwrap_or(sub.len());
                            sub[..end].to_string()
                        } else {
                            String::new()
                        }
                    } else {
                        String::new()
                    };

                    let response = if !code.is_empty() {
                        "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\n\r\n<html><body style='font-family:sans-serif;text-align:center;padding:40px;background:#0f172a;color:#f8fafc;'><h2>Google Calendar Connected!</h2><p>You can close this tab and return to SlimBar.</p></body></html>"
                    } else {
                        "HTTP/1.1 400 Bad Request\r\nContent-Type: text/html\r\n\r\n<html><body><h2>Authentication failed or state mismatch.</h2></body></html>"
                    };

                    let _ = stream.write_all(response.as_bytes());

                    let _ = tx.try_lock().map(|mut guard| {
                        if let Some(sender) = guard.take() {
                            let _ = sender.send(code);
                        }
                    });
                }
            }
        });

        match tokio::time::timeout(tokio::time::Duration::from_secs(120), rx).await {
            Ok(Ok(code)) if !code.is_empty() => Ok(code),
            _ => Err("OAuth callback timed out or state mismatch".to_string()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_pkce_generation() {
        let pkce = OAuthLoopback::generate_pkce();
        assert!(!pkce.verifier.is_empty());
        assert!(!pkce.challenge.is_empty());
        assert_ne!(pkce.verifier, pkce.challenge);
    }
}

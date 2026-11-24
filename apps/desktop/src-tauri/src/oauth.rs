use std::net::TcpListener;
use std::sync::Arc;
use tokio::sync::oneshot;

pub struct OAuthLoopback;

impl OAuthLoopback {
    /// Starts a temporary localhost listener for OAuth redirect authorization code
    pub async fn listen_for_code(port: u16) -> Result<String, String> {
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

                    let code = if let Some(code_idx) = request.find("code=") {
                        let sub = &request[code_idx + 5..];
                        let end = sub.find('&').or_else(|| sub.find(' ')).unwrap_or(sub.len());
                        sub[..end].to_string()
                    } else {
                        String::new()
                    };

                    let response = "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\n\r\n<html><body><h2>Authentication successful! You can close this window.</h2></body></html>";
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
            _ => Err("OAuth callback timed out or failed".to_string()),
        }
    }
}

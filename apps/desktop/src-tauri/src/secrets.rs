use keyring::Entry;

pub const KEYRING_SERVICE: &str = "com.slimbar.app";

pub struct SecretsManager;

impl SecretsManager {
    /// Retrieves a secret from the OS credential store (Windows Credential Locker).
    pub fn get(key: &str) -> Option<String> {
        let entry = Entry::new(KEYRING_SERVICE, key).ok()?;
        entry.get_password().ok()
    }

    /// Stores a secret into the OS credential store.
    pub fn set(key: &str, value: &str) -> Result<(), String> {
        let entry = Entry::new(KEYRING_SERVICE, key).map_err(|e| e.to_string())?;
        entry.set_password(value).map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Deletes a secret from the OS credential store.
    pub fn remove(key: &str) -> Result<(), String> {
        let entry = Entry::new(KEYRING_SERVICE, key).map_err(|e| e.to_string())?;
        let _ = entry.delete_password();
        Ok(())
    }

    /// Deletes all known SlimBar secrets from the OS credential store.
    pub fn wipe_all() -> Result<(), String> {
        let known_keys = [
            "google_refresh_token",
            "github_token",
            "sync_passphrase",
            "license_key",
        ];

        for key in known_keys {
            let _ = Self::remove(key);
        }

        Ok(())
    }
}

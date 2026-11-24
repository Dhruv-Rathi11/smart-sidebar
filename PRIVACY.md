# SlimBar Desktop Privacy Policy

**Effective Date:** November 2026  
**Last Updated:** November 2026

SlimBar ("we", "our", or "the application") is a native desktop application engineered with a strict **Privacy-First** architecture. We believe that your personal desktop activity, media choices, calendar events, and productivity notes belong entirely and exclusively to you.

---

## 1. Core Commitment: What We NEVER Collect

- **Zero Screen Recording / Screenshots**: SlimBar never takes screenshots, captures video of your screen, or inspects the visual output of any window or application.
- **Zero Keystroke / Input Logging**: We do not monitor, intercept, or log global keystrokes or typing activity. Hotkeys (`Alt+S`) are handled purely via standard OS shortcut registration to toggle the bar.
- **Zero Third-Party Telemetry**: We do not bundle Google Analytics, Mixpanel, Sentry, Segment, or any commercial telemetry or ad-tracking SDKs.
- **Zero Window Content Scraping**: SlimBar does not inspect the document contents, web pages, or data displayed within other running applications.

---

## 2. Data We Process and How It Is Handled

### 2.1 Windows Media Session (GSMTC)
To provide universal media controls (play, pause, next, previous) for music and podcasts, SlimBar queries the Windows Global System Media Transport Controls (GSMTC) API:
- **Data Accessed**: Active playback state (`Playing`, `Paused`), track title, artist name, and album artwork thumbnail.
- **Usage & Handling**: This information is processed exclusively in volatile local memory to render the media playback widget on the bar.
- **Guarantee**: Track titles, artist names, and playback history are **NEVER logged to disk, transmitted to our servers, or shared with third parties**.

### 2.2 Local File Storage
Your productivity data is saved locally on your computer inside your user profile directory:  
`%LOCALAPPDATA%\SlimBar\data\` (Windows)
- Files include: `settings.json`, `layout.json`, `tasks.json`, `notes.json`, `pomodoro.json`, `counters.json`, and `calendar-cache.json`.
- **Atomic Operations & Corruption Recovery**: Writes are performed atomically using temporary files and safe renames, with automatic `.bak` backups. Data never leaves your machine unless you explicitly enable Pro Cloud Sync.

### 2.3 Windows Credential Locker (Secrets)
Authentication credentials—specifically Google OAuth refresh tokens and optional GitHub Personal Access Tokens—are stored exclusively in the **Windows Credential Manager** via the OS `keyring` service under `com.slimbar.app`:
- Tokens are encrypted at rest using Windows DPAPI (Data Protection API) tied to your Windows user account.
- Secrets are **never written to plaintext JSON files** or logs.

### 2.4 Google Calendar Integration & Limited Use Compliance
If you optionally connect Google Calendar:
- **Authentication**: SlimBar uses PKCE OAuth 2.0 with a temporary localhost loopback server (`127.0.0.1`).
- **Scope**: Requests read-only access to calendar events (`https://www.googleapis.com/auth/calendar.events.readonly`).
- **Data Use**: Event summaries, start/end timestamps, and meeting URLs are fetched directly from Google's API to your local PC to display upcoming schedule reminders.
- **Google API Services User Data Policy Compliance**: SlimBar's use and transfer of information received from Google APIs adhere strictly to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the **Limited Use** requirements:
  - Calendar data is never used to serve advertisements.
  - Calendar data is never transferred to external servers or sold to third parties.
  - Human beings do not read your calendar events.

### 2.5 Developer Widgets (GitHub & LeetCode)
- **GitHub Widget**: Queries public contributions from `https://api.github.com/` to calculate activity streaks. If an optional GitHub token is configured, it is stored in the Windows Credential Manager and transmitted solely to GitHub's official API.
- **LeetCode Tracker**: Operates as an offline manual counter with zero network requests. Any optional public username queries are conducted client-side directly from your machine.

### 2.6 Opt-In Anonymous Telemetry (OFF by Default)
SlimBar includes a strictly privacy-respecting product measurement feature:
- **Disabled by Default**: Telemetry is completely disabled unless you explicitly opt in during onboarding or in Settings.
- **Coarse Aggregate Counters Only**: When enabled, the app sends a batched report containing only integer counts: `bar_reveals`, widget click counts, and app version.
- **Zero Identifiers**: No machine GUIDs, hardware serial numbers, MAC addresses, IP addresses, or user identifiers are collected.
- **Network Privacy**: IP addresses are stripped at the Cloudflare edge network and are never recorded in our database.

---

## 3. SlimBar Pro & End-to-End Encrypted Cloud Sync

For users who subscribe to SlimBar Pro:
- **License Validation**: We verify your license key against our Cloudflare Worker API. We store a cryptographic hash (`SHA-256`) of your license key, your billing email address, and an anonymous device identifier (`instanceId`) to enforce the 3-device limit. The plaintext key is never stored on our servers.
- **Zero-Knowledge Cloud Sync**: When layout and profile sync is enabled, your data is encrypted **client-side on your PC** using AES-GCM-256 with a key derived from your sync passphrase (PBKDF2 SHA-256 with 310,000 iterations) before transmission. Our servers receive and store only opaque ciphertext and initialization vectors. We have no master keys and cannot decrypt your synced data.

---

## 4. Third-Party Service Providers

- **Lemon Squeezy**: Acts as Merchant of Record for subscription billing and invoicing. Payment details (credit cards, PayPal) are processed directly by Lemon Squeezy and never touch SlimBar servers.
- **Resend**: Delivers transactional emails (such as license key delivery and waitlist notifications).

---

## 5. User Data Control & Deletion

You have absolute sovereignty over your data:
1. **Delete All My Data**: Open SlimBar > **Settings > Advanced > "Delete All My Data"**. This instantly wipes all local JSON data files and removes all stored tokens from the Windows Credential Locker.
2. **Uninstalling**: Uninstalling SlimBar via Windows "Installed apps" cleanly removes application binaries and autostart registry entries.
3. **Cloud License Record Deletion**: To request deletion of your license activation hash or cloud sync records from our servers, email:  
   **privacy@slimbar.dev**  
   All matching records are permanently purged within 48 hours.

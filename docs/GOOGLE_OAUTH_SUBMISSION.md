# Google OAuth 2.0 Verification Submission Package (Desktop Client)

This package contains complete configuration metadata, exact justification copy, Limited Use disclosures, and demo video script for the Google Cloud OAuth Consent Screen verification of **SlimBar Desktop** (`com.slimbar.app`).

---

## 1. OAuth Application Configuration

| Field | Submission Value | Notes |
|---|---|---|
| **Application Name** | `SlimBar` | Displayed on Google OAuth consent screen |
| **Application Type** | Desktop App / Native Installed Client | Tauri v2 desktop application for Windows 10 & 11 |
| **User Support Email** | `support@slimbar.dev` | Monitored review contact inbox |
| **Application Home Page** | `https://slimbar.dev` | Official landing page with download links |
| **Application Privacy Policy Link** | `https://slimbar.dev/privacy` | Live privacy policy with Limited Use clause |
| **Application Terms of Service Link** | `https://slimbar.dev/terms` | Live terms of service |
| **Authorized Domains** | `slimbar.dev` | Domain ownership verified via Google Search Console DNS TXT record |
| **Redirect URIs** | `http://127.0.0.1:<port>/oauth/callback` | Loopback redirect listener via ephemeral localhost port |

---

## 2. Requested Scope & Justification

### Requested Scope:
```text
https://www.googleapis.com/auth/calendar.events.readonly
```
*(View events on all your calendars)*

### Scope Justification Copy for Google Review Team:
```text
SlimBar is a native Windows desktop productivity dock that hovers unobtrusively at the top edge of the user's screen. We request the read-only scope "https://www.googleapis.com/auth/calendar.events.readonly" strictly to allow users to view upcoming calendar meetings, countdown to their next appointment, and click meeting video links directly from their desktop bar without needing a browser tab or heavy calendar client continuously open.

Data Flow & Privacy Guarantees:
1. Native Desktop PKCE Loopback: Authentication is performed using standard OAuth 2.0 with PKCE (Proof Key for Code Exchange, S256). The user's default web browser opens Google's authorization page and redirects back to a temporary local loopback server (http://127.0.0.1:<port>/oauth/callback) running on the user's PC.
2. OS Credential Locker: Access and refresh tokens are stored encrypted in the Windows Credential Manager via Windows DPAPI (Data Protection API). Tokens are NEVER written to plaintext files on disk.
3. Zero Server Relay: Calendar events are queried directly from Google's official API (https://www.googleapis.com/calendar/v3/calendars/primary/events) to the user's machine. Zero calendar data or token material ever passes through or touches SlimBar servers.
4. Read-Only: SlimBar requests strictly read-only access. It cannot create, edit, or delete any calendar entries.
5. No Advertising / No Third Parties: Calendar data is strictly never sold, never transferred to third parties, and never used for advertising, artificial intelligence model training, or tracking.
```

---

## 3. Limited Use Compliance Disclosure

The following Limited Use disclosure is published in our live Privacy Policy (`https://slimbar.dev/privacy`) and submitted in the review portal:

> **Google API Services User Data Policy Compliance:**  
> *SlimBar's use and transfer to any other app of information received from Google APIs will adhere to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.*

---

## 4. OAuth Review Demo Video Guidelines & Script

Google requires an unlisted 60–90 second YouTube video demonstrating the complete OAuth consent flow and how the requested scope is used in the app.

### Review Requirements:
- **Duration**: 75 seconds.
- **Resolution**: 1080p (60 FPS) on Windows 11.
- **Audio/Captions**: Clear English voiceover.

### Script & Storyboard:

| Timestamp | Visual Action | Voiceover / Audio Script |
|---|---|---|
| **0:00 - 0:12** | Show Windows 11 desktop. Cursor moves to top screen edge; SlimBar smoothly slides down. Right-click tray icon > Open Settings. | *"SlimBar is a native Windows 11 desktop productivity dock that keeps essential tools, music controls, and schedule reminders accessible with zero screen clutter."* |
| **0:12 - 0:25** | In Settings window, click **Calendar** tab. Click **"Connect Google Calendar"** button. | *"To help users stay on time for upcoming meetings, SlimBar connects to Google Calendar using read-only permissions."* |
| **0:25 - 0:42** | Default browser (Edge/Chrome) opens Google OAuth consent screen. Zoom in on browser URL bar to clearly show `client_id` (`...apps.googleusercontent.com`). User selects their account and approves read-only calendar scope. | *"The app initiates standard PKCE OAuth in the user's default browser. Here you can see our client ID clearly displayed in the URL bar. The user approves read-only access."* |
| **0:42 - 0:52** | Browser shows "Authentication successful! You can close this tab and return to SlimBar." Switch back to SlimBar. | *"Google redirects to an ephemeral local loopback server on the user's PC. Tokens are immediately stored encrypted in the Windows Credential Locker using Windows DPAPI."* |
| **0:52 - 1:05** | Hover top edge to reveal SlimBar. Calendar widget displays "Product Review in 12m" with meeting time and clickable video link. | *"SlimBar queries Google's Calendar API directly from the PC. The user's upcoming meeting displays right on the bar with countdown timers and direct join buttons."* |
| **1:05 - 1:15** | Open Settings > Calendar > click **"Disconnect Calendar"**. Show events immediately vanish from bar and token is purged. | *"Users can disconnect their calendar at any time with a single click, instantly purging all cached events and deleting credentials from the system vault."* |

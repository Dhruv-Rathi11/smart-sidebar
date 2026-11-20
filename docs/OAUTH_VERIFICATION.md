# Google OAuth 2.0 Verification Submission Package

This document contains all details, justifications, and submission scripts required to complete Google Cloud OAuth Consent Screen verification for **SlimBar**.

> [!IMPORTANT]
> Google OAuth verification typically takes 3 to 7 business days. Submit this application 2–3 weeks before public launch. While verification is pending, keep the OAuth consent screen in **Testing Mode** and add beta user Google accounts under **Test Users** (allows up to 100 test accounts to authenticate immediately without the unverified app warning).

---

## 1. OAuth App Configuration Details

| Field | Submission Value | Notes |
| :--- | :--- | :--- |
| **App Name** | `SlimBar` | Must match Chrome Web Store title. |
| **User Support Email** | `support@slimbar.app` (or your support email) | Accessible email for review queries. |
| **App Logo** | 120x120 PNG from `apps/extension/public/icons/icon-128.png` | Centered square logo on transparent background. |
| **Application Home Page** | `https://slimbar.app` | Live marketing homepage. |
| **Application Privacy Policy Link** | `https://slimbar.app/privacy` | Live privacy policy containing the Limited Use statement. |
| **Application Terms of Service Link** | `https://slimbar.app/terms` | Live terms of service. |
| **Authorized Domains** | `slimbar.app` | Verified via Google Search Console. |
| **Developer Contact Information** | `hello@slimbar.app` | |

---

## 2. Requested Scope & Justification

### Requested Scope:
```text
https://www.googleapis.com/auth/calendar.readonly
```
*(View events on all your calendars)*

### Exact Scope Justification Text for Google Review Team:
```text
SlimBar is a client-side browser extension that provides a floating productivity rail on web pages. We request the read-only scope "https://www.googleapis.com/auth/calendar.readonly" exclusively so users can view their own upcoming meetings and schedule for the current day inside the sidebar's Calendar widget without needing to keep a separate calendar tab open.

Data Flow & Privacy Guarantees:
1. Client-Side Only: The OAuth token is requested locally using chrome.identity.getAuthToken(). Events are fetched directly from Google's Calendar API (https://www.googleapis.com/calendar/v3/calendars/primary/events) to the user's browser.
2. Zero Server Storage: Calendar events and authentication tokens NEVER pass through or touch SlimBar servers. They are cached locally in chrome.storage.local solely for offline display and refreshed periodically.
3. Read-Only: SlimBar never creates, modifies, or deletes any calendar entries.
4. No Advertising / No Third Parties: Calendar data is strictly never sold, transferred to third parties, or used for targeted advertising, marketing, or user profiling.
```

---

## 3. Google API Limited Use Disclosure

Ensure the following exact paragraph is present in both your live Privacy Policy (`https://slimbar.app/privacy`) and submitted in the review form:

> **Google API Services User Data Policy Compliance:**  
> *SlimBar's use and transfer to any other app of information received from Google APIs will adhere to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.*

---

## 4. OAuth Review Demo Video Guidelines

Google requires an unlisted YouTube video showing the complete user authorization flow and how the requested scope is used in the app.

### Video Requirements:
- **Duration**: 60 to 90 seconds.
- **Resolution**: 1080p (Full HD).
- **Format**: Unlisted YouTube video URL.
- **Audio/Captions**: Clear English voiceover or captions explaining each step.

### Step-by-Step Recording Flow:
1. **Show the Web Store / Extension**: Open Chrome and show the SlimBar extension loaded.
2. **Show Client ID in URL Bar**: Click "Connect Calendar" in the SlimBar onboarding screen or options page. In the Google OAuth popup window, clearly highlight the URL bar showing the `client_id` (must match the OAuth Client ID registered in Google Cloud Console: `738291049281-slimbarcalendar.apps.googleusercontent.com`).
3. **Grant Consent**: Click through the Google account chooser and grant access to read calendar events.
4. **Demonstrate Data Use in SlimBar**:
   - Return to the browser tab.
   - Show the SlimBar floating sidebar opening.
   - Show today's Google Calendar events appearing cleanly inside the Calendar widget.
   - Click an event to show it opening the meeting link.
5. **Show Disconnect Flow**:
   - Open SlimBar Settings.
   - Click "Disconnect Calendar".
   - Show that calendar events are cleared immediately from local storage and the token is revoked.

---

## 5. Beta Phase: Testing Mode Configuration

Before Google completes formal verification:
1. Navigate to **Google Cloud Console** > **APIs & Services** > **OAuth consent screen**.
2. Keep the publishing status as **Testing**.
3. Scroll to **Test users** and click **+ Add users**.
4. Enter your personal testing emails and beta tester accounts.
5. Added test accounts can sign in immediately without seeing the "Google hasn't verified this app" blocking screen.
6. Once the demo video is ready and the privacy policy URL is live, click **Publish App** to submit for full verification.


# SlimBar Privacy Policy

**Effective Date:** November 2026  
**Last Updated:** November 2026

SlimBar ("we", "our", or "the extension") is developed with a strict **Privacy-First** architecture. We believe personal productivity data belongs entirely to the user.

---

## 1. Core Commitment: What We NEVER Collect

- **Page Content**: SlimBar never inspects, scans, reads, stores, or transmits the DOM content, text, passwords, forms, or browsing activity of the web pages you visit.
- **Analytics & Tracking**: We do not include third-party tracking scripts, Google Analytics, telemetry beacons, or advertising trackers.
- **Browsing History**: We do not store or transmit your browsing history.

---

## 2. Data We Process and How It Is Handled

### 2.1 Media Control (Local Only)
To allow you to control audio and video playing in background tabs (such as YouTube, Spotify Web, or YouTube Music), SlimBar detects playback state and reads:
- Track title, artist name, album artwork URL, and duration/current playback position from `navigator.mediaSession` or media elements.
- **Handling**: This metadata stays 100% in local memory and Chrome extension messaging. It is **never transmitted to any remote server**.

### 2.2 Tasks, Notes, and Habits (Local Storage)
- Your tasks, notes scratchpad, Pomodoro statistics, and custom counters are stored exclusively in your browser's `chrome.storage.local`.
- This data remains strictly on your device.

### 2.3 Google Calendar Integration (Read-Only)
- If you connect Google Calendar, SlimBar requests read-only calendar access (`https://www.googleapis.com/auth/calendar.events.readonly`).
- **Use of Data**: Event summaries, start/end times, and meeting links are fetched directly from Google's API to your local browser session to show your upcoming events.
- **Google API Services User Data Policy Compliance**: SlimBar's use and transfer of information received from Google APIs adhere to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the **Limited Use** requirements. Your calendar data is never used for advertising, nor is it transferred to our servers or third parties.

### 2.4 Developer Widgets (LeetCode & GitHub)
- When configured, public profile handles are used to fetch public contribution streaks or problem counts.
- No private credentials or session tokens are required or collected.

---

## 3. SlimBar Pro (Paid Features & Cloud Sync)

For users who optionally subscribe to SlimBar Pro:
- **License Keys & Activation**: We verify your license key against our Cloudflare Worker API. We store a cryptographic hash (`SHA-256`) of your license key, your billing email address, and an anonymous device identifier (`instanceId`) to enforce device limits (up to 3 devices).
- **End-to-End Encrypted Cloud Sync**: When layout or profile sync is enabled in Pro, your data is encrypted **client-side in your browser** using AES-GCM-256 before transmission. Our servers receive and store only opaque ciphertext, initialization vectors (IV), and salt. We cannot read your synced tasks or settings.

---

## 4. Third-Party Processors

- **Lemon Squeezy**: Handles subscription payments and invoices acting as the Merchant of Record. Payment information (such as credit card numbers) is handled directly by Lemon Squeezy and never touches SlimBar servers.
- **Resend**: Sends transactional emails (license keys and waitlist confirmations).

---

## 5. Contact & Data Deletion

You can completely remove all locally stored data at any time by right-clicking the SlimBar extension icon in Chrome and selecting **Remove from Chrome**, or by clicking "Reset All Data" in the SlimBar options page.

If you have questions regarding this Privacy Policy or wish to request deletion of your license activation record, contact us at:  
**support@slimbar.dev**


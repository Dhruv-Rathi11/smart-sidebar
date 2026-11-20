# Chrome Web Store Dashboard: Privacy & Data-Use Disclosures

Use the exact copy-paste answers below when filling out the **Privacy practices** and **Permissions** tabs in the Chrome Web Store Developer Dashboard.

---

## 1. Single Purpose Description
```text
SlimBar provides an ultra-slim floating sidebar on web pages to enable universal background media control across tabs, Pomodoro focus timing, and distraction-free local task management without tab switching.
```

---

## 2. Host Permissions Justification (`<all_urls>`)
```text
SlimBar is a universal floating productivity companion that injects a closed Shadow DOM container so users can control background media playback (YouTube, Spotify, etc.), track Pomodoro sessions, and manage local tasks on whatever webpage they are currently working on. Additionally, detecting and controlling active HTML5 media elements requires content script presence on media streaming websites across the web. For users who prefer domain-restricted execution, SlimBar provides an opt-in "Run only on these sites" mode that restricts execution to user-selected domains via dynamic scripting.
```

---

## 3. Remote Code Compliance
**Does your extension execute remote code (e.g., code loaded from an external server)?**
> **Select:** `No, I am not using remote code.`
> 
> *Explanation (if prompted):*  
> All JavaScript, stylesheets, fonts, and assets are 100% bundled locally within the extension zip package. No scripts, iframes, or eval functions execute code from external sources.

---

## 4. Permissions Justifications Table

| Permission | Dashboard Justification Text |
| :--- | :--- |
| **`storage`** | Stores user settings, widget layouts, local tasks, scratchpad notes, and Pomodoro statistics locally in Chrome's sandboxed storage. |
| **`alarms`** | Manages periodic background timers for Pomodoro countdown completion, audio gc, license check, and calendar event caching. |
| **`identity`** | Initiates local OAuth2 flow via Google's official identity API to allow users to view today's Google Calendar meetings directly on-device. |
| **`scripting`** | Injects and registers dynamic content scripts for users who enable the "Run only on these sites" privacy mode. |
| **`notifications`** | Displays desktop notifications when a Pomodoro focus or break timer finishes. |
| **`offscreen`** | Plays a gentle audio chime via an offscreen document when a Pomodoro session completes, complying with Manifest V3 background audio policies. |
| **`tabs`** | Queries tabs to identify background media playback, routes play/pause/skip commands to active media tabs, and focuses the media tab when requested. |

---

## 5. Data Usage & Privacy Practices Disclosures

### A. Certification Questions
1. **The extension does not sell data to third parties, outside of the approved use cases.**  
   👉 **Check: YES (Certified)**
2. **The extension does not use or transfer user data for purposes that are unrelated to the item's core functionality.**  
   👉 **Check: YES (Certified)**
3. **The extension does not use or transfer user data to determine creditworthiness or for lending purposes.**  
   👉 **Check: YES (Certified)**

### B. Data Categories Handled
| Category | Collected? | Stored Where? | Purpose |
| :--- | :---: | :--- | :--- |
| **Authentication Info** | YES | Stored locally in `chrome.storage.local` | Google Calendar OAuth token (read-only, client-side only). Never sent to SlimBar servers. |
| **Personally Identifiable Info** | NO | N/A | No names, physical addresses, phone numbers, or age collected. |
| **Financial and Payment Info** | NO | N/A | Handled 100% by Lemon Squeezy (Merchant of Record). SlimBar servers never touch or store payment credentials. |
| **Health Info** | NO | N/A | None. |
| **Web History / Browsing Content** | NO | N/A | SlimBar NEVER inspects, reads, logs, or transmits page DOM content, visited URLs, or browsing history. |
| **User Activity** | YES | Stored locally in `chrome.storage.local` | Local task items, scratchpad text, Pomodoro completed counts, and custom counter values. (Optionally end-to-end encrypted with PBKDF2/AES-GCM if Pro cloud sync is activated). |
| **Website Content** | NO | N/A | None. |

---

## 6. Official Privacy Policy URL
```text
https://slimbar.app/privacy
```
*(Verified matching `PRIVACY.md` in repository).*


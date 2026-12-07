# SlimBar Chrome Extension Setup Guide (Google OAuth & Stable Extension ID)

Follow these steps to set up local development with a consistent Chrome Extension ID and configure optional Google Calendar integration.

---

## 1. Stable Extension ID for Development (Dev Builds Only)

When loading an unpacked extension in Chrome, Chrome derives a random Extension ID from the folder path unless the manifest specifies a **`"key"`** field. Because Google OAuth "Chrome Extension" clients are bound to one fixed 32-character Extension ID, you should pin a consistent ID during development—and **remove `"key"` before uploading to the Chrome Web Store** (the Web Store rejects packages containing `"key"`).

> **Important:** Never commit private keys (`*.pem`, `*.key`) to git. `.gitignore` already excludes `*.pem` and `*.key`.

### Step A: Generate an RSA 2048 Key Pair with OpenSSL

From `apps/extension/`:

```powershell
# 1. Generate a 2048-bit RSA private key (keep this file secret & untracked)
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out key.pem

# 2. Extract the single-line base64 public key (SubjectPublicKeyInfo DER format)
openssl rsa -in key.pem -pubout -outform DER | openssl base64 -A
```

Copy the single-line base64 string output by step 2 (or keep `apps/extension/key.pem` on disk — our build script reads it automatically).

*(Alternatively, if you have already created a draft item in the Chrome Web Store Developer Dashboard, open **Package > View public key** and copy the base64 key string from between `-----BEGIN PUBLIC KEY-----` and `-----END PUBLIC KEY-----` without line breaks.)*

### Step B: Build with Dev Key vs. Production / Web Store Build

SlimBar provides dedicated npm scripts in [apps/extension/package.json](apps/extension/package.json) backed by [apps/extension/scripts/manifest-key.mjs](apps/extension/scripts/manifest-key.mjs):

```powershell
# Development build: injects "key" from EXTENSION_KEY env var or apps/extension/key.pem
# Prints your fixed 32-character Extension ID in the console!
pnpm --filter @slimbar/extension build:dev

# Or pass EXTENSION_KEY directly in the environment:
$env:EXTENSION_KEY="<single-line-base64-public-key>"
pnpm --filter @slimbar/extension build:dev

# Production / Chrome Web Store build: strips "key" and validates MV3 compliance
pnpm --filter @slimbar/extension build:prod
```

Load `apps/extension/.output/chrome-mv3` via `chrome://extensions` → **Load unpacked**, and note the 32-character **ID** shown under the extension card.

---

## 2. Google Cloud OAuth 2.0 Setup (Google Calendar)

Without a configured Google OAuth Client ID, SlimBar runs normally and displays a friendly **"Calendar not configured"** state in the Calendar widget. To enable Google Calendar read-only sync:

### Step 1: Create a Google Cloud Project
1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Click the project dropdown → **New Project**, name it `SlimBar` (or similar), and click **Create**.

### Step 2: Enable the Google Calendar API
1. In the left sidebar, go to **APIs & Services → Library**.
2. Search for **Google Calendar API**, select it, and click **Enable**.

### Step 3: Configure the OAuth Consent Screen
1. Go to **APIs & Services → OAuth consent screen**.
2. Choose **External** (unless publishing internally to a Workspace org) and click **Create**.
3. Fill in the required app information (App name: `SlimBar`, User support email, Developer contact email).
4. On the **Scopes** step, click **Add or Remove Scopes**, add:
   - `https://www.googleapis.com/auth/calendar.readonly`
5. On the **Test users** step, add your own Google account email(s).
   > **Note:** While your app's Publishing Status is **Testing** (unverified), Google limits OAuth sign-ins strictly to the **Test Users** listed here (up to 100 accounts). Anyone outside the Test Users list will see an access-blocked warning until you complete Google's OAuth app verification process (see [docs/OAUTH_VERIFICATION.md](docs/OAUTH_VERIFICATION.md)).

### Step 4: Create a "Chrome Extension" OAuth Client ID
1. Go to **APIs & Services → Credentials → + Create Credentials → OAuth client ID**.
2. For **Application type**, select **Chrome Extension**.
3. Under **Item ID**, paste your 32-character Extension ID from Section 1.
4. Click **Create** and copy the generated **Client ID** (e.g. `1234567890-abcdefg.apps.googleusercontent.com`).

### Step 5: Configure the Client ID in SlimBar
Set the Client ID via **one** clearly marked location:
- **Option A (Build-time env var — recommended):**
  ```powershell
  $env:GOOGLE_CLIENT_ID="1234567890-abcdefg.apps.googleusercontent.com"
  pnpm --filter @slimbar/extension build:dev
  ```
- **Option B (Constant in config):**
  Edit `PLACEHOLDER_GOOGLE_CLIENT_ID` in [apps/extension/src/config/oauth.ts](apps/extension/src/config/oauth.ts).

---

## 3. Keyboard Shortcuts

SlimBar registers two extension commands:
- **Toggle SlimBar**: `Alt+S`
- **Start / Stop Pomodoro**: `Alt+Shift+P`

Users can inspect or rebind either shortcut at any time by visiting `chrome://extensions/shortcuts` in Chrome.

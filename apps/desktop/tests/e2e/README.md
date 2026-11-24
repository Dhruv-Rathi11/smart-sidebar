# SlimBar Desktop: End-to-End Testing (WebDriver & WebView2)

This directory contains End-to-End (E2E) integration tests for the SlimBar native desktop application using `tauri-driver` and the Windows Edge WebDriver (`msedgedriver.exe`).

---

## 1. Architecture

SlimBar Desktop uses Microsoft WebView2. On Windows, `tauri-driver` bridges standard WebDriver protocols (W3C WebDriver) to `msedgedriver.exe` which attaches to the WebView2 runtime.

```mermaid
flowchart LR
    A["E2E Test Runner (Playwright/WDIO)"] --> B["tauri-driver.exe"]
    B --> C["msedgedriver.exe (Port 17556)"]
    C --> D["SlimBar (Tauri v2 + WebView2)"]
```

---

## 2. Prerequisites for Local E2E Execution

1. **Install Microsoft Edge WebDriver**:
   - Ensure `msedgedriver.exe` matching your installed Edge/WebView2 version (`157.0.*`) is installed in PATH:
     ```powershell
     winget install Microsoft.EdgeDriver
     ```
2. **Install tauri-driver**:
   ```powershell
   cargo install tauri-driver
   ```

---

## 3. Running the E2E Suite

```powershell
# Run the desktop E2E test suite
pnpm --filter @slimbar/desktop test:e2e
```

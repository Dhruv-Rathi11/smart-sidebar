# SlimBar Git Branch Guide

This document explains how to navigate between the finished Chrome Extension and the new Tauri Desktop App branches.

## Switching Between Versions

### Return to the finished extension at any time
```bash
git switch master
```
Or view the exact immutable snapshot as tagged:
```bash
git checkout extension-v0
```

### Come back to desktop work
```bash
git switch desktop-app
```

### Compare what changed
```bash
git diff extension-v0..desktop-app --stat
```

### If the desktop experiment fails
Just switch back to the original branch (`master`); nothing there was changed.

---

## Development Rules

- **Do not edit `apps/extension` on the `desktop-app` branch** except through the planned shared-code refactor (`packages/ui`).
- **Keep extension fixes on the original branch (`master`)** and merge them into `desktop-app` later if needed.


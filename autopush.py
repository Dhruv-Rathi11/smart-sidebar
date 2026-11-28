#!/usr/bin/env python3
"""
SlimBar Automatic GitHub Sync Service
Watches repository for changes, debounces for 10 seconds, performs security & secret scans,
and commits/pushes to origin main automatically.
"""

import os
import re
import sys
import time
import subprocess
from datetime import datetime
from threading import Lock
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

DEBOUNCE_SECONDS = 10.0
REPO_DIR = os.path.dirname(os.path.abspath(__file__))

IGNORED_DIRS = {
    '.git',
    'node_modules',
    '__pycache__',
    'venv',
    '.venv',
    'env',
    'dist',
    '.output',
    '.wxt',
    '.astro',
    'build',
    'target',
    '.pnpm-store',
    '.wrangler',
    '.mf'
}

IGNORED_EXTENSIONS = {
    '.log',
    '.tmp',
    '.swp',
    '.swo',
    '.lock'
}

SECRET_PATTERNS = [
    (re.compile(r'AIza[0-9A-Za-z_-]{35}'), 'Google API Key'),
    (re.compile(r'gh[pousr]_[A-Za-z0-9_]{36,}'), 'GitHub Personal Access Token'),
    (re.compile(r'AKIA[0-9A-Z]{16}'), 'AWS Access Key'),
    (re.compile(r'sk_live_[0-9a-zA-Z]{24}'), 'Stripe Live Key'),
    (re.compile(r'-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----'), 'Private Key PEM'),
]

SENSITIVE_FILE_PATTERNS = [
    re.compile(r'^\.env(\..+)?$', re.IGNORECASE),
    re.compile(r'^\.dev\.vars(\..+)?$', re.IGNORECASE),
    re.compile(r'^id_rsa$', re.IGNORECASE),
    re.compile(r'^id_ed25519$', re.IGNORECASE),
    re.compile(r'credentials\.json$', re.IGNORECASE),
]

def log(msg: str):
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{timestamp}] {msg}", flush=True)

def run_git_cmd(args, check=True):
    result = subprocess.run(
        ["git"] + args,
        cwd=REPO_DIR,
        capture_output=True,
        text=True
    )
    if check and result.returncode != 0:
        raise subprocess.CalledProcessError(result.returncode, args, result.stdout, result.stderr)
    return result

def is_path_ignored(rel_path: str) -> bool:
    normalized = rel_path.replace("\\", "/")
    parts = normalized.split("/")

    # Check ignored directory names
    for part in parts:
        if part in IGNORED_DIRS:
            return True

    # Check ignored extensions
    _, ext = os.path.splitext(normalized)
    if ext.lower() in IGNORED_EXTENSIONS:
        return True

    # Ask git if file is ignored by .gitignore
    res = run_git_cmd(["check-ignore", "-q", rel_path], check=False)
    if res.returncode == 0:
        return True

    return False

class GitSyncWatcher(FileSystemEventHandler):
    def __init__(self):
        super().__init__()
        self.lock = Lock()
        self.changed_files = set()
        self.last_event_time = 0.0

    def on_any_event(self, event):
        if event.is_directory:
            return

        try:
            rel_path = os.path.relpath(event.src_path, REPO_DIR)
        except ValueError:
            return

        if is_path_ignored(rel_path):
            return

        with self.lock:
            self.changed_files.add(rel_path)
            self.last_event_time = time.time()
            log(f"[CHANGE DETECTED] {rel_path} ({event.event_type})")

    def get_pending(self):
        with self.lock:
            if not self.changed_files:
                return None, 0.0
            return set(self.changed_files), self.last_event_time

    def clear_pending(self):
        with self.lock:
            self.changed_files.clear()
            self.last_event_time = 0.0

def perform_sync(pending_files: set) -> bool:
    log("[SYNC] Initiating debounced auto-sync...")

    # 1. Check working directory status
    status_res = run_git_cmd(["status", "--porcelain"], check=False)
    if not status_res.stdout.strip():
        log("[SYNC] Working tree is clean. No changes to commit.")
        return True

    # 2. Stage changes
    stage_res = run_git_cmd(["add", "-A"], check=False)
    if stage_res.returncode != 0:
        log(f"[ERROR] 'git add -A' failed: {stage_res.stderr.strip()}")
        return False

    # 3. Check staged files
    diff_names = run_git_cmd(["diff", "--name-only", "--cached"], check=False)
    staged_files = [f.strip() for f in diff_names.stdout.splitlines() if f.strip()]
    if not staged_files:
        log("[SYNC] Nothing staged to commit.")
        return True

    # 4. SAFETY CHECK: Sensitive file names
    for staged in staged_files:
        basename = os.path.basename(staged)
        if basename.endswith(".example"):
            continue
        for pat in SENSITIVE_FILE_PATTERNS:
            if pat.search(basename):
                log(f"[SAFETY ALERT] Aborting commit! Staged file '{staged}' is sensitive and must not be committed.")
                run_git_cmd(["restore", "--staged", "."], check=False)
                return False

    # 5. SAFETY CHECK: Scan diff for hardcoded secret patterns
    diff_res = run_git_cmd(["diff", "--cached", "-U0"], check=False)
    diff_lines = diff_res.stdout.splitlines()
    for line in diff_lines:
        if line.startswith("+") and not line.startswith("+++"):
            content = line[1:].strip()
            for pattern, name in SECRET_PATTERNS:
                if pattern.search(content):
                    log(f"[SAFETY ALERT] Aborting commit! Potential {name} detected in staged changes.")
                    log(f"  Line: {content[:80]}")
                    run_git_cmd(["restore", "--staged", "."], check=False)
                    return False

    # 6. Build commit message
    file_summary = ", ".join(staged_files[:3])
    if len(staged_files) > 3:
        file_summary += f" and {len(staged_files) - 3} more"
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    commit_msg = f"auto: {file_summary} {now_str}"

    # 7. Commit
    commit_res = run_git_cmd(["commit", "-m", commit_msg], check=False)
    if commit_res.returncode != 0:
        log(f"[ERROR] 'git commit' failed: {commit_res.stderr.strip()}")
        return False
    log(f"[COMMITTED] {commit_msg}")

    # 8. Pull with rebase
    pull_res = run_git_cmd(["pull", "--rebase", "origin", "main"], check=False)
    if pull_res.returncode != 0:
        log("[ERROR] 'git pull --rebase origin main' failed (merge conflict or remote error).")
        log("  Auto-push halted safely to avoid repository corruption. Please resolve manually.")
        log(f"  Details: {pull_res.stderr.strip()}")
        return False
    log("[PULLED] Rebased cleanly with origin/main.")

    # 9. Push
    push_res = run_git_cmd(["push", "origin", "main"], check=False)
    if push_res.returncode != 0:
        log(f"[ERROR] 'git push origin main' failed: {push_res.stderr.strip()}")
        log("  Auto-push halted. Please verify your internet connection or git credentials.")
        return False

    log("[PUSHED] Successfully pushed changes to origin/main.")
    return True

def main():
    print(r"""
============================================================
           SlimBar Auto-Push Sync Service (Active)
   Watching:  """ + REPO_DIR + r"""
   Target:    https://github.com/Dhruv-Rathi11/smart-sidebar.git
   Branch:    main
   Debounce:  10 seconds
============================================================
""", flush=True)

    handler = GitSyncWatcher()
    observer = Observer()
    observer.schedule(handler, path=REPO_DIR, recursive=True)
    observer.start()

    log("[READY] Watching for file modifications...")

    try:
        while True:
            time.sleep(1.0)
            pending_files, last_time = handler.get_pending()
            if pending_files and (time.time() - last_time >= DEBOUNCE_SECONDS):
                perform_sync(pending_files)
                handler.clear_pending()
    except KeyboardInterrupt:
        log("[SHUTDOWN] Stopping file watcher...")
        observer.stop()
    except Exception as e:
        log(f"[FATAL] Watcher exception: {e}")
        observer.stop()

    observer.join()
    log("[STOPPED] Auto-push service exited cleanly.")

if __name__ == "__main__":
    main()

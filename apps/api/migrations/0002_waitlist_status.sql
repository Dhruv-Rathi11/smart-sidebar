-- Migration 0002: Add status, approved_at, and invited_at to waitlist

ALTER TABLE waitlist ADD COLUMN status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected'));
ALTER TABLE waitlist ADD COLUMN approved_at INTEGER;
ALTER TABLE waitlist ADD COLUMN invited_at INTEGER;


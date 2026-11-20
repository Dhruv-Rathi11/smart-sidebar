-- SlimBar Cloudflare D1 Schema Migration: Anonymous Metrics & User Feedback

CREATE TABLE IF NOT EXISTS daily_metrics (
  day_bucket TEXT NOT NULL,
  version TEXT NOT NULL,
  metric_name TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day_bucket, version, metric_name)
);

CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  what_worked TEXT,
  what_broke TEXT,
  most_used_widget TEXT,
  pricing_willingness TEXT,
  email TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_metrics_day ON daily_metrics(day_bucket);
CREATE INDEX IF NOT EXISTS idx_feedback_created ON feedback(created_at);


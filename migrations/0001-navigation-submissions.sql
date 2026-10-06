-- Additive and idempotent: existing market, atlas, session and login data remain unchanged.
CREATE TABLE IF NOT EXISTS navigation_submissions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  description TEXT NOT NULL,
  language TEXT NOT NULL CHECK(language IN ('zh-Hant','zh-Hans','en','all')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','reviewed','dismissed')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS navigation_submissions_created ON navigation_submissions(created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS navigation_submissions_status_created ON navigation_submissions(status,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS navigation_submissions_url_created ON navigation_submissions(url,created_at DESC);
CREATE TABLE IF NOT EXISTS navigation_submission_limits (
  ip_hash TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS navigation_submission_limits_reset ON navigation_submission_limits(reset);

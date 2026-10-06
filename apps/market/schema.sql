CREATE TABLE IF NOT EXISTS archives (id TEXT PRIMARY KEY, title TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS attempts (ip TEXT PRIMARY KEY, count INTEGER NOT NULL, reset INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS atlas_archives (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS atlas_directory_config (id INTEGER PRIMARY KEY, data TEXT NOT NULL, revision INTEGER NOT NULL);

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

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

CREATE TABLE IF NOT EXISTS navigation_site_overrides (
  id TEXT PRIMARY KEY,
  data_json TEXT,
  deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1)),
  updated_at INTEGER NOT NULL,
  CHECK(deleted=1 OR (data_json IS NOT NULL AND json_valid(data_json)))
);
CREATE UNIQUE INDEX IF NOT EXISTS navigation_site_overrides_url
  ON navigation_site_overrides(json_extract(data_json,'$.url')) WHERE deleted=0;

CREATE TABLE IF NOT EXISTS navigation_daily_views (
  day TEXT PRIMARY KEY,
  views INTEGER NOT NULL DEFAULT 0 CHECK(views >= 0)
);
CREATE TABLE IF NOT EXISTS navigation_daily_clicks (
  day TEXT NOT NULL,
  site_id TEXT NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 0 CHECK(clicks >= 0),
  PRIMARY KEY(day, site_id)
);
CREATE TABLE IF NOT EXISTS navigation_event_limits (
  ip_hash TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS navigation_event_limits_reset ON navigation_event_limits(reset);

CREATE TABLE IF NOT EXISTS guestbook_messages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','hidden')),
  reply TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  replied_at INTEGER,
  fingerprint TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS guestbook_messages_created ON guestbook_messages(created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS guestbook_messages_status_created ON guestbook_messages(status,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS guestbook_messages_fingerprint_created ON guestbook_messages(fingerprint,created_at DESC);
CREATE TABLE IF NOT EXISTS guestbook_limits (
  ip_hash TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS guestbook_limits_reset ON guestbook_limits(reset);

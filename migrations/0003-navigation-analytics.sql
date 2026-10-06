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

-- Durable overlays: deleted defaults remain tombstoned across future source deployments.
CREATE TABLE IF NOT EXISTS navigation_site_overrides (
  id TEXT PRIMARY KEY,
  data_json TEXT,
  deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1)),
  updated_at INTEGER NOT NULL,
  CHECK(deleted=1 OR (data_json IS NOT NULL AND json_valid(data_json)))
);
CREATE UNIQUE INDEX IF NOT EXISTS navigation_site_overrides_url
  ON navigation_site_overrides(json_extract(data_json,'$.url')) WHERE deleted=0;

-- Remove the duplicate regex tool even if an earlier reorder materialized an override.
INSERT INTO navigation_site_overrides(id,data_json,deleted,updated_at)
VALUES('tool-regex',NULL,1,CAST(strftime('%s','now') AS INTEGER)*1000)
ON CONFLICT(id) DO UPDATE SET data_json=NULL,deleted=1,updated_at=excluded.updated_at;

-- Preserve a custom author byline; add the personal-site label where it was missing.
UPDATE navigation_site_overrides
SET data_json=json_set(data_json,'$.authorLabel','个人站'),
    updated_at=CAST(strftime('%s','now') AS INTEGER)*1000
WHERE id='usagi-deals' AND deleted=0
  AND COALESCE(TRIM(json_extract(data_json,'$.authorLabel')),'')='';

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

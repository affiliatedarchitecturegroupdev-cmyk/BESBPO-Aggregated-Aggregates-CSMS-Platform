-- Creator profiles, referral links, follows, showcases and earning timestamps.
-- Commission is computed on materials and services only; see packages/fee-engine.
ALTER TABLE creators ADD COLUMN handle TEXT;
ALTER TABLE creators ADD COLUMN display_name TEXT;
ALTER TABLE creators ADD COLUMN bio TEXT;
ALTER TABLE creators ADD COLUMN status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE creators ADD COLUMN created_at TEXT;
ALTER TABLE earnings ADD COLUMN confirmed_at TEXT;
ALTER TABLE earnings ADD COLUMN paid_at TEXT;

CREATE UNIQUE INDEX idx_creators_handle ON creators(handle);
CREATE INDEX idx_creators_status ON creators(status, created_at);

CREATE TABLE creator_links (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  code TEXT UNIQUE NOT NULL,
  label TEXT NOT NULL,
  destination_path TEXT NOT NULL DEFAULT '/',
  active INTEGER NOT NULL DEFAULT 1,
  clicks INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_creator_links_creator ON creator_links(creator_id, created_at);

CREATE TABLE creator_follows (
  creator_id TEXT NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (creator_id, user_id)
);

CREATE TABLE creator_showcases (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  total_cents INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_creator_showcases ON creator_showcases(creator_id, sort);

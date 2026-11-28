CREATE TABLE admins (
  id              TEXT PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE,
  auth_hash       TEXT NOT NULL,
  kdf_salt        TEXT NOT NULL,
  kdf_iterations  INTEGER NOT NULL,
  created_at      TEXT NOT NULL,
  disabled_at     TEXT,
  auth_changed_at TEXT NOT NULL            -- the last moment the administrator's way in changed (Task 4.6): a session issued before it is nobody's
);

CREATE TABLE one_time_links (
  id          TEXT PRIMARY KEY,
  kind        TEXT NOT NULL,             -- 'invite' or 'reset'
  token_hash  TEXT NOT NULL UNIQUE,
  email       TEXT NOT NULL,
  admin_id    TEXT,                      -- the admin a reset is for
  expires_at  TEXT NOT NULL,
  used_at     TEXT
);

CREATE TABLE designs (
  id                 TEXT PRIMARY KEY,
  token_hash         TEXT NOT NULL UNIQUE,
  token_sealed       TEXT,                  -- the private link as the owner's panel reads it back (J.2, Task 4.7), sealed under SESSION_SECRET: a copy of the database without the secret opens nothing
  status             TEXT NOT NULL,       -- 'draft', 'new', 'in_review', 'changes_requested', 'approved'
  paid_status        TEXT NOT NULL DEFAULT 'unpaid',
  library_version    TEXT NOT NULL,
  industry           TEXT,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,
  submitted_at       TEXT,
  contact_json       TEXT,
  current_version    INTEGER NOT NULL DEFAULT 1,
  approved_version   INTEGER,
  approved_at        TEXT,
  photo_uploads      INTEGER NOT NULL DEFAULT 0,   -- the uploads the design has taken in its life (issue #213)
  download_count     INTEGER NOT NULL DEFAULT 0,
  downloaded_at      TEXT,
  downloaded_version INTEGER
);
CREATE INDEX designs_status ON designs(status, created_at DESC);
CREATE INDEX designs_created ON designs(created_at DESC);

CREATE TABLE versions (
  design_id       TEXT NOT NULL,
  number          INTEGER NOT NULL,
  design_json     TEXT NOT NULL,
  content_json    TEXT NOT NULL,
  author_role     TEXT NOT NULL,          -- 'client' or 'admin'
  author_admin_id TEXT,
  note            TEXT,
  created_at      TEXT NOT NULL,
  PRIMARY KEY (design_id, number)
);

CREATE TABLE messages (
  id              TEXT PRIMARY KEY,
  design_id       TEXT NOT NULL,
  author_role     TEXT NOT NULL,          -- 'client' or 'admin'
  author_admin_id TEXT,
  visibility      TEXT NOT NULL,          -- 'client' or 'internal'
  section_id      TEXT,
  version_number  INTEGER,
  body            TEXT NOT NULL,
  created_at      TEXT NOT NULL
);
CREATE INDEX messages_design ON messages(design_id, created_at);

CREATE TABLE photos (
  id         TEXT NOT NULL,               -- the id the browser made: unguessable, and one design's alone
  design_id  TEXT NOT NULL,
  kind       TEXT NOT NULL,               -- 'master' or 'thumb'
  mime       TEXT NOT NULL,
  width      INTEGER NOT NULL,
  height     INTEGER NOT NULL,
  bytes      INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  removed_at TEXT,                        -- set when the photo is removed: the row stays, so its id and size stay taken (issue #213)
  PRIMARY KEY (id, kind)
);
CREATE INDEX photos_design ON photos(design_id);
-- A photo is read by its id alone (J.1), so an id is one design's alone: one master row for an id, whoever sends it.
CREATE UNIQUE INDEX photos_one_design ON photos(id) WHERE kind = 'master';

-- The fallback of a missing rate-limit binding (Task 4.2). A row is named by a signature of the rate key under
-- SESSION_SECRET, never by an address, and lives two minutes.
CREATE TABLE rate_counts (
  signature  TEXT NOT NULL,
  minute     INTEGER NOT NULL,
  hits       INTEGER NOT NULL,
  PRIMARY KEY (signature, minute)
);

-- What a day has taken of the photo store (issue #213): a row per day in UTC, as the rate limits count a row per
-- minute. It is written only after an upload is stored, and it holds no address: at most 1,073,741,824 bytes a day.
CREATE TABLE photo_days (
  day         TEXT PRIMARY KEY,           -- the day in UTC, as YYYY-MM-DD
  bytes       INTEGER NOT NULL
);

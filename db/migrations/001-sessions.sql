-- KUC1. The opener owns the transaction and records the exact script checksum.
PRAGMA application_id = 1263878961;

CREATE TABLE schema_migrations (
  version INTEGER PRIMARY KEY CHECK (version > 0),
  checksum TEXT NOT NULL CHECK (length(checksum) = 64)
) STRICT;

CREATE TABLE bookmarks (
  owner TEXT NOT NULL,
  recipe_id TEXT NOT NULL,
  version TEXT NOT NULL,
  saved_at INTEGER NOT NULL CHECK (saved_at >= 0),
  PRIMARY KEY (owner, recipe_id)
) STRICT;
CREATE INDEX saved_order ON bookmarks (owner, saved_at DESC, recipe_id);

CREATE TABLE cooking_sessions (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  recipe_id TEXT NOT NULL,
  version TEXT NOT NULL,
  snapshot TEXT NOT NULL CHECK (json_valid(snapshot)
    AND recipe_id IS json_extract(snapshot, '$.recipe.id')
    AND version IS json_extract(snapshot, '$.recipe.version')),
  hash TEXT NOT NULL CHECK (length(hash) = 64),
  revision INTEGER NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
  state TEXT NOT NULL CHECK (state IN ('in_progress', 'paused', 'completed', 'abandoned')),
  current_step TEXT NOT NULL,
  completed_steps TEXT NOT NULL CHECK (json_type(completed_steps) = 'array'),
  timers TEXT NOT NULL CHECK (json_type(timers) = 'array' AND json_array_length(timers) <= 32),
  playback_ms INTEGER NOT NULL CHECK (playback_ms BETWEEN 0 AND 86400000),
  updated_at INTEGER NOT NULL CHECK (updated_at >= 0),
  PRIMARY KEY (owner, id)
) STRICT;
CREATE INDEX active_order ON cooking_sessions (owner, updated_at DESC, id)
  WHERE state IN ('in_progress', 'paused');

CREATE TRIGGER fixed_snapshot BEFORE UPDATE OF owner, id, recipe_id, version, snapshot, hash ON cooking_sessions
BEGIN
  SELECT RAISE(ABORT, 'immutable snapshot');
END;

CREATE TRIGGER valid_revision BEFORE UPDATE ON cooking_sessions
WHEN OLD.state IN ('completed', 'abandoned') OR NEW.revision != OLD.revision + 1
BEGIN
  SELECT RAISE(ABORT, 'invalid transition');
END;

CREATE TABLE cooking_history (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  completed_at INTEGER NOT NULL CHECK (completed_at >= 0),
  actual_portions TEXT NOT NULL,
  notes TEXT CHECK (length(notes) <= 500),
  consume_pantry INTEGER NOT NULL CHECK (consume_pantry IN (0, 1)),
  intent_hash TEXT NOT NULL CHECK (length(intent_hash) = 64),
  PRIMARY KEY (owner, id),
  UNIQUE (owner, session_id),
  FOREIGN KEY (owner, session_id) REFERENCES cooking_sessions (owner, id)
) STRICT;
CREATE INDEX history_order ON cooking_history (owner, completed_at DESC, id);

CREATE TRIGGER confirmed_history BEFORE INSERT ON cooking_history
WHEN NOT EXISTS (SELECT 1 FROM cooking_sessions
  WHERE owner = NEW.owner AND id = NEW.session_id AND state = 'completed')
BEGIN
  SELECT RAISE(ABORT, 'unconfirmed session');
END;

-- Keep command receipts small. Replay loads the entitled current session.
CREATE TABLE cooking_events (
  owner TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('start', 'event', 'complete')),
  event_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64),
  revision INTEGER NOT NULL CHECK (revision > 0),
  occurred_at INTEGER NOT NULL CHECK (occurred_at >= 0),
  PRIMARY KEY (owner, operation, event_id),
  FOREIGN KEY (owner, session_id) REFERENCES cooking_sessions (owner, id)
) STRICT;

-- Local pending events only. Private payloads stay in the source tables.
CREATE TABLE outbox_events (
  event_id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  event_type TEXT NOT NULL,
  schema_version INTEGER NOT NULL DEFAULT 1 CHECK (schema_version > 0),
  aggregate_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  occurred_at INTEGER NOT NULL CHECK (occurred_at >= 0),
  correlation_id TEXT NOT NULL,
  UNIQUE (owner, event_type, aggregate_id, revision)
) STRICT;

PRAGMA user_version = 1;

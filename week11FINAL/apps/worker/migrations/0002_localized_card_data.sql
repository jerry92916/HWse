ALTER TABLE cards ADD COLUMN name_zh TEXT NOT NULL DEFAULT '';
ALTER TABLE cards ADD COLUMN set_name_zh TEXT NOT NULL DEFAULT '';
ALTER TABLE cards ADD COLUMN details_json TEXT;
ALTER TABLE cards ADD COLUMN details_language TEXT CHECK (details_language IS NULL OR details_language IN ('zh-tw', 'ja'));

CREATE TABLE IF NOT EXISTS sync_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

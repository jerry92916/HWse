CREATE TABLE IF NOT EXISTS tcg_lookup_cache (
  cache_key TEXT PRIMARY KEY,
  response_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);

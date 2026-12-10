ALTER TABLE price_history ADD COLUMN language TEXT NOT NULL DEFAULT 'ja'
  CHECK (language IN ('ja', 'zh-tw', 'en', 'unknown'));
ALTER TABLE price_history ADD COLUMN condition TEXT NOT NULL DEFAULT 'unknown'
  CHECK (condition IN ('mint', 'near_mint', 'excellent', 'good', 'played', 'poor', 'unknown'));
ALTER TABLE price_history ADD COLUMN snapshot_date TEXT NOT NULL DEFAULT '';

UPDATE price_history
SET snapshot_date = substr(observed_at, 1, 10)
WHERE snapshot_date = '';

DELETE FROM price_history
WHERE id NOT IN (
  SELECT MAX(id)
  FROM price_history
  GROUP BY card_id, source, snapshot_date, language, condition
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_price_history_daily_unique
  ON price_history(card_id, source, snapshot_date, language, condition);

CREATE TABLE IF NOT EXISTS exchange_rates (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  base_currency TEXT NOT NULL CHECK (base_currency IN ('EUR', 'USD', 'JPY', 'TWD')),
  rates_json TEXT NOT NULL,
  source TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

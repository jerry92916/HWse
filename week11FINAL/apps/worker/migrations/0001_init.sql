CREATE TABLE IF NOT EXISTS cards (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_ja TEXT NOT NULL DEFAULT '',
  set_id TEXT NOT NULL DEFAULT '',
  set_name TEXT NOT NULL DEFAULT '',
  rarity TEXT NOT NULL DEFAULT '',
  image TEXT,
  market_price REAL CHECK (market_price IS NULL OR market_price >= 0),
  currency TEXT NOT NULL DEFAULT 'EUR' CHECK (currency IN ('EUR', 'USD', 'JPY', 'TWD')),
  source TEXT NOT NULL DEFAULT 'TCGdex / Cardmarket',
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  price REAL NOT NULL CHECK (price >= 0),
  currency TEXT NOT NULL DEFAULT 'EUR' CHECK (currency IN ('EUR', 'USD', 'JPY', 'TWD')),
  source TEXT NOT NULL,
  observed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_price_history_card_date
  ON price_history(card_id, observed_at DESC);

CREATE TABLE IF NOT EXISTS price_alerts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  target_price REAL NOT NULL CHECK (target_price > 0),
  currency TEXT NOT NULL DEFAULT 'EUR' CHECK (currency IN ('EUR', 'USD', 'JPY', 'TWD')),
  created_at TEXT NOT NULL,
  triggered_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_price_alerts_card_active
  ON price_alerts(card_id, triggered_at);

INSERT OR IGNORE INTO cards (id, name, name_ja, set_id, set_name, rarity, image) VALUES
  ('SV2a-205', 'Mew ex', 'ミュウex', 'SV2a', 'Pokémon Card 151', 'Special Art Rare', 'https://assets.tcgdex.net/ja/SV/SV2a/205'),
  ('SV2a-204', 'Zapdos ex', 'サンダーex', 'SV2a', 'Pokémon Card 151', 'Special Art Rare', 'https://assets.tcgdex.net/ja/SV/SV2a/204'),
  ('SV2a-151', 'Mew ex', 'ミュウex', 'SV2a', 'Pokémon Card 151', 'Double Rare', 'https://assets.tcgdex.net/ja/SV/SV2a/151'),
  ('SV2a-006', 'Charizard ex', 'リザードンex', 'SV2a', 'Pokémon Card 151', 'Double Rare', 'https://assets.tcgdex.net/ja/SV/SV2a/006'),
  ('SV2a-199', 'Bill''s Transfer', 'マサキの転送', 'SV2a', 'Pokémon Card 151', 'Ultra Rare', 'https://assets.tcgdex.net/ja/SV/SV2a/199'),
  ('SV2a-003', 'Venusaur ex', 'フシギバナex', 'SV2a', 'Pokémon Card 151', 'Double Rare', 'https://assets.tcgdex.net/ja/SV/SV2a/003'),
  ('SV2a-189', 'Wigglytuff ex', 'プクリンex', 'SV2a', 'Pokémon Card 151', 'Ultra Rare', 'https://assets.tcgdex.net/ja/SV/SV2a/189'),
  ('SV2a-182', 'Dragonair', 'ハクリュー', 'SV2a', 'Pokémon Card 151', 'Art Rare', 'https://assets.tcgdex.net/ja/SV/SV2a/182'),
  ('SV2a-181', 'Snorlax', 'カビゴン', 'SV2a', 'Pokémon Card 151', 'Art Rare', 'https://assets.tcgdex.net/ja/SV/SV2a/181');

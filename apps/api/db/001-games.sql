CREATE TABLE IF NOT EXISTS games (
  game_id    TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS games_updated_at_idx ON games (updated_at, game_id);
CREATE INDEX IF NOT EXISTS games_name_prefix_idx ON games (lower(name) text_pattern_ops);

INSERT INTO games (game_id, name) VALUES
  ('cs2', 'Counter-Strike 2'),
  ('rust', 'Rust'),
  ('dota2', 'Dota 2'),
  ('pubg', 'PUBG: Battlegrounds'),
  ('apex', 'Apex Legends'),
  ('gta5', 'Grand Theft Auto V'),
  ('bg3', 'Baldur''s Gate 3'),
  ('tf2', 'Team Fortress 2'),
  ('elden', 'Elden Ring'),
  ('pal', 'Palworld')
ON CONFLICT (game_id) DO NOTHING;

-- Intelligence router: which model does which job, what it costs, and proof of every call.

-- One row per job. The Hub and the bots name the job; the router picks the model.
CREATE TABLE routes (
  job          TEXT PRIMARY KEY,
  chain        TEXT NOT NULL,             -- JSON: [{"provider":"anthropic","model":"claude-haiku-5-5","effort":"low"}, ...] tried in order
  daily_cap_usd REAL,                     -- NULL = no cap
  on_cap       TEXT NOT NULL DEFAULT 'warn' CHECK (on_cap IN ('warn','stop')),
  note         TEXT NOT NULL DEFAULT ''
);

-- Price per million tokens. A model with no row is logged with tokens only, never a made-up cost.
CREATE TABLE prices (
  model      TEXT PRIMARY KEY,
  input_usd  REAL NOT NULL,
  output_usd REAL NOT NULL
);

CREATE TABLE calls (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  at          TEXT NOT NULL DEFAULT (datetime('now')),
  day         TEXT NOT NULL DEFAULT (date('now')),
  caller      TEXT NOT NULL,
  job         TEXT NOT NULL,
  provider    TEXT NOT NULL,
  model       TEXT NOT NULL,
  ok          INTEGER NOT NULL,
  fallback    INTEGER NOT NULL DEFAULT 0, -- 1 if an earlier link in the chain failed
  input_tokens  INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd    REAL,                       -- NULL when the price is unknown
  ms          INTEGER NOT NULL,
  error       TEXT
);
CREATE INDEX calls_day_job ON calls(day, job);

INSERT INTO prices VALUES
  ('claude-opus-5-5', 4.00, 20.00),
  ('claude-sonnet-5-5', 2.00, 10.00),
  ('claude-haiku-5-5', 0.10, 0.50);

INSERT INTO routes(job, chain, daily_cap_usd, on_cap, note) VALUES
  ('sort_inbound', '[{"provider":"anthropic","model":"claude-haiku-5-5","effort":"low"},{"provider":"anthropic","model":"claude-sonnet-5-5","effort":"low"}]', 2, 'warn', 'Sort incoming mail'),
  ('judge_email',  '[{"provider":"anthropic","model":"claude-haiku-5-5","effort":"low"},{"provider":"anthropic","model":"claude-sonnet-5-5","effort":"low"}]', 2, 'warn', 'Check an unclear email'),
  ('write_note',   '[{"provider":"anthropic","model":"claude-sonnet-5-5","effort":"medium"},{"provider":"anthropic","model":"claude-opus-5-5","effort":"medium"}]', 5, 'warn', 'Weekly notes, reminders, chases'),
  ('lead_brief',   '[{"provider":"anthropic","model":"claude-opus-5-5","effort":"medium"},{"provider":"anthropic","model":"claude-sonnet-5-5","effort":"medium"}]', 5, 'warn', 'Brief James on a new lead'),
  ('hard',         '[{"provider":"anthropic","model":"claude-opus-5-5","effort":"high"}]', 20, 'warn', 'Quotes, pricing, anything near money'),
  ('default',      '[{"provider":"anthropic","model":"claude-sonnet-5-5","effort":"medium"},{"provider":"anthropic","model":"claude-opus-5-5","effort":"medium"}]', 10, 'warn', 'Anything not named');

-- Clementine OS: one record for the whole business.
CREATE TABLE IF NOT EXISTS records (
  id TEXT PRIMARY KEY, name TEXT NOT NULL,
  stage TEXT NOT NULL CHECK (stage IN ('lead','good_to_test','tester','live','finished','our_project','closed')),
  summary TEXT DEFAULT '', monthly_gbp REAL DEFAULT 0, est_value_gbp REAL DEFAULT 0,
  lead_score REAL, owner_desk TEXT DEFAULT 'mo', last_contact_at TEXT, sent_before INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS people (
  id INTEGER PRIMARY KEY AUTOINCREMENT, record_id TEXT NOT NULL, name TEXT, email TEXT, phone TEXT, role TEXT,
  UNIQUE(record_id, email));
CREATE TABLE IF NOT EXISTS agreed_amounts (record_id TEXT NOT NULL, amount_gbp REAL NOT NULL, note TEXT);
CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY, record_id TEXT NOT NULL, amount_gbp REAL NOT NULL, issued_on TEXT, due_on TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('draft','open','paid','void')), paid_on TEXT, last_chased_on TEXT);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY, record_id TEXT NOT NULL, kind TEXT NOT NULL, from_desk TEXT NOT NULL,
  to_addrs TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('waiting','approved','sent','sent_dry','blocked','declined','failed')),
  blocked TEXT DEFAULT '[]', oneway TEXT DEFAULT '[]', jev TEXT, confidence REAL, decided_by TEXT,
  value_gbp REAL DEFAULT 0, reminders INTEGER DEFAULT 0, last_reminded_at TEXT, created_by TEXT,
  created_at TEXT DEFAULT (datetime('now')), decided_at TEXT, sent_at TEXT, error TEXT);
CREATE TABLE IF NOT EXISTS trust (
  kind TEXT PRIMARY KEY, door TEXT NOT NULL CHECK (door IN ('two_way','one_way')),
  level TEXT NOT NULL DEFAULT 'ask' CHECK (level IN ('ask','auto')), streak INTEGER DEFAULT 0,
  needed INTEGER DEFAULT 10, min_conf REAL DEFAULT 0.9, pinned INTEGER DEFAULT 0, updated_at TEXT);
CREATE TABLE IF NOT EXISTS asks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, record_id TEXT, kind TEXT NOT NULL, question TEXT NOT NULL,
  value_gbp REAL DEFAULT 0, status TEXT NOT NULL DEFAULT 'open', answer TEXT,
  created_at TEXT DEFAULT (datetime('now')), answered_at TEXT);
CREATE TABLE IF NOT EXISTS ideas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, test TEXT NOT NULL, measure TEXT NOT NULL,
  bar TEXT NOT NULL, ends_on TEXT NOT NULL, evidence TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','due','kept','killed')),
  jev TEXT, created_by TEXT, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY, agent TEXT NOT NULL, record_id TEXT, task TEXT NOT NULL, parent_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('QUEUED','RUNNING','EXITED_0','FAILED','STOPPED')),
  evidence TEXT DEFAULT '', verified TEXT CHECK (verified IN ('verified','not_verified','unclear')),
  jev TEXT, started_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS hunts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, record_id TEXT NOT NULL, reason TEXT NOT NULL,
  value_gbp REAL DEFAULT 0, done INTEGER DEFAULT 0, UNIQUE(day, record_id));
CREATE TABLE IF NOT EXISTS journal (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT DEFAULT (datetime('now')), actor TEXT NOT NULL,
  record_id TEXT, kind TEXT NOT NULL, text TEXT NOT NULL, data TEXT);
CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS secrets (name TEXT PRIMARY KEY, iv TEXT NOT NULL, ct TEXT NOT NULL, updated_at TEXT);
CREATE TABLE IF NOT EXISTS bots (name TEXT PRIMARY KEY, key_hash TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS runs (k TEXT PRIMARY KEY, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS messages_status ON messages(status);
CREATE INDEX IF NOT EXISTS journal_record ON journal(record_id, at);

INSERT OR IGNORE INTO trust(kind, door, needed) VALUES
 ('weekly','two_way',10),('reply','two_way',10),('ack','two_way',5),('milestone','two_way',10),
 ('invoice','two_way',10),('reminder','two_way',10),('chase','two_way',10),
 ('price','one_way',0),('scope','one_way',0),('bad_news','one_way',0),('first_contact','one_way',0),
 ('meeting','one_way',0),('money_move','one_way',0),('stage','one_way',0),('idea_verdict','one_way',0);
INSERT OR IGNORE INTO settings(k,v) VALUES ('mail_live','0'),('target_gbp','5000');

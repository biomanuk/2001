-- Clementine Hub: the one record for the whole business.
-- Facts live here, not in a bot's memory or a chat. Bots read and write
-- through the Hub's tools; nothing else holds send rights.

CREATE TABLE IF NOT EXISTS records (
  id            TEXT PRIMARY KEY,                 -- short slug, e.g. 'its', 'charterhouse'
  name          TEXT NOT NULL,
  stage         TEXT NOT NULL CHECK (stage IN
                  ('lead','good_to_test','tester','live','finished','our_project','closed')),
  summary       TEXT NOT NULL DEFAULT '',         -- one line: what we do for them
  done_looks_like TEXT NOT NULL DEFAULT '',
  silence_days  INT  NOT NULL DEFAULT 7,          -- live/tester 7, lead 14
  last_sent_at  TIMESTAMPTZ,
  client_view   BOOLEAN NOT NULL DEFAULT FALSE,   -- shown on clementineland.app
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS people (
  id         SERIAL PRIMARY KEY,
  record_id  TEXT NOT NULL REFERENCES records(id),
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  role       TEXT NOT NULL DEFAULT '',
  address_as TEXT NOT NULL DEFAULT '',            -- how they like to be greeted
  UNIQUE (record_id, email)
);

CREATE TABLE IF NOT EXISTS projects (
  id          SERIAL PRIMARY KEY,
  record_id   TEXT NOT NULL REFERENCES records(id),
  title       TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('planned','in_progress','waiting','done')),
  waiting_on  TEXT NOT NULL DEFAULT '',           -- who, if status = waiting
  next_step   TEXT NOT NULL DEFAULT '',
  client_visible BOOLEAN NOT NULL DEFAULT TRUE,
  finished_at TIMESTAMPTZ,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS promises (
  id         SERIAL PRIMARY KEY,
  record_id  TEXT NOT NULL REFERENCES records(id),
  what       TEXT NOT NULL,
  due        DATE,
  done_at    TIMESTAMPTZ
);

-- Every customer email, from draft to proof of sending.
CREATE TABLE IF NOT EXISTS messages (
  id            TEXT PRIMARY KEY,                 -- e.g. 'M-000123'
  record_id     TEXT NOT NULL REFERENCES records(id),
  from_desk     TEXT NOT NULL CHECK (from_desk IN ('mo','maddie','penny','james')),
  to_addrs      TEXT[] NOT NULL,
  cc_addrs      TEXT[] NOT NULL DEFAULT '{}',
  subject       TEXT NOT NULL,
  body          TEXT NOT NULL,
  kind          TEXT NOT NULL,                    -- weekly, milestone, reply, invoice, reminder, chase, ack, other
  must_go_by    TIMESTAMPTZ,
  status        TEXT NOT NULL CHECK (status IN
                  ('drafted','fix','waiting_for_james','approved','sent','dry_run','blocked','cancelled')),
  signoff       BOOLEAN NOT NULL DEFAULT FALSE,
  reasons       TEXT[] NOT NULL DEFAULT '{}',     -- why it needs James, or why it was blocked
  approved_words   TEXT,                          -- James's words, verbatim
  approved_channel TEXT,                          -- where he said it
  approved_at   TIMESTAMPTZ,
  gmail_id      TEXT,
  sent_at       TIMESTAMPTZ,
  ledger_invoice_id INT,                          -- set for invoices, reminders and chases
  ledger_step   TEXT,
  created_by    TEXT NOT NULL,                    -- which bot or person queued it
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE SEQUENCE IF NOT EXISTS message_seq;

-- Money figures James has signed off for a record. A money email whose
-- amount is not here is blocked.
CREATE TABLE IF NOT EXISTS agreed_amounts (
  id        SERIAL PRIMARY KEY,
  record_id TEXT NOT NULL REFERENCES records(id),
  amount    NUMERIC(12,2) NOT NULL,
  what      TEXT NOT NULL DEFAULT '',
  agreed_by TEXT NOT NULL DEFAULT 'james'
);

-- Ideas we try: every one has a test, a bar and an end date.
CREATE TABLE IF NOT EXISTS ideas (
  id          SERIAL PRIMARY KEY,
  title       TEXT NOT NULL,
  hypothesis  TEXT NOT NULL,
  test        TEXT NOT NULL,
  metric      TEXT NOT NULL,
  success_bar TEXT NOT NULL,
  owner       TEXT NOT NULL DEFAULT 'cos',
  starts_on   DATE NOT NULL DEFAULT current_date,
  ends_on     DATE NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('proposed','running','kept','killed')),
  result      TEXT NOT NULL DEFAULT ''
);

-- Things only James can decide that are not emails.
CREATE TABLE IF NOT EXISTS asks (
  id         SERIAL PRIMARY KEY,
  record_id  TEXT REFERENCES records(id),
  question   TEXT NOT NULL,
  options    TEXT[] NOT NULL DEFAULT '{}',
  asked_by   TEXT NOT NULL,
  answer     TEXT,
  answer_channel TEXT,
  asked_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  answered_at TIMESTAMPTZ
);

-- Append-only log of everything the Hub did. Proof, not claims.
CREATE TABLE IF NOT EXISTS events (
  id        BIGSERIAL PRIMARY KEY,
  at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  record_id TEXT,
  actor     TEXT NOT NULL,
  what      TEXT NOT NULL,
  detail    JSONB NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS messages_status ON messages(status);
CREATE INDEX IF NOT EXISTS events_record ON events(record_id, at);

-- Upgrades for databases made before a column existed.
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_status_check;
ALTER TABLE messages ADD CONSTRAINT messages_status_check CHECK (status IN
  ('drafted','fix','waiting_for_james','approved','sent','dry_run','blocked','cancelled'));

import pg from 'pg';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const pool = new pg.Pool({
  connectionString: process.env.HUB_DATABASE_URL ?? 'postgres://hub:hub@localhost:5432/hub',
  max: 10,
});

export async function migrate(): Promise<void> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const sql = readFileSync(path.join(here, '..', 'db', 'schema.sql'), 'utf8');
  await pool.query(sql);
}

export async function q<T extends pg.QueryResultRow = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool.query<T>(text, params);
  return res.rows;
}

export async function logEvent(actor: string, what: string, recordId: string | null, detail: object = {}): Promise<void> {
  await pool.query('INSERT INTO events(actor, what, record_id, detail) VALUES ($1,$2,$3,$4)', [actor, what, recordId, detail]);
}

/** Unique for ever, even after a database rebuild: M-000123-K7QZ. */
export async function newMessageId(): Promise<string> {
  const [{ n }] = await q<{ n: string }>("SELECT nextval('message_seq') AS n");
  const tail = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
  return `M-${String(n).padStart(6, '0')}-${tail}`;
}

import type { Env } from './env';
export const all = async <T = any>(env: Env, sql: string, ...b: unknown[]) => ((await env.DB.prepare(sql).bind(...b).all()).results ?? []) as T[];
export const one = async <T = any>(env: Env, sql: string, ...b: unknown[]) => (await env.DB.prepare(sql).bind(...b).first()) as T | null;
export const run = (env: Env, sql: string, ...b: unknown[]) => env.DB.prepare(sql).bind(...b).run();
export const nowIso = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
export async function journal(env: Env, actor: string, recordId: string | null, kind: string, text: string, data?: unknown) {
  await run(env, 'INSERT INTO journal(actor,record_id,kind,text,data) VALUES (?,?,?,?,?)', actor, recordId, kind, text, data === undefined ? null : JSON.stringify(data));
}
export async function setting(env: Env, k: string): Promise<string | null> {
  return (await one<{ v: string }>(env, 'SELECT v FROM settings WHERE k=?', k))?.v ?? null;
}
export const setSetting = (env: Env, k: string, v: string) => run(env, 'INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, v);
/** Run a scheduled job once per key (e.g. "money:2026-12-14"). */
export async function once(env: Env, k: string): Promise<boolean> {
  const r = await run(env, 'INSERT OR IGNORE INTO runs(k,at) VALUES (?,?)', k, nowIso());
  return (r.meta.changes ?? 0) > 0;
}
export function newId(prefix: string) {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const r = crypto.getRandomValues(new Uint8Array(6));
  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-5)}${[...r].map((x) => a[x % a.length]).join('')}`;
}

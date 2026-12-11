// Keys James pastes on the Keys page, encrypted at rest with MASTER_KEY (a Worker secret).
import type { Env } from './env';
import { one, run, nowIso } from './db';
export const KEY_NAMES = [
  ['TYPESAFE_API_KEY', 'Jev (TypeSafe) API key: every decision'],
  ['ANTHROPIC_API_KEY', 'Claude API key: writing notes and briefs'],
  ['TELEGRAM_BOT_TOKEN', 'Telegram bot token: alerts to your phone'],
  ['TELEGRAM_CHAT_ID', 'Your Telegram chat id'],
  ['GMAIL_CLIENT_ID', 'Google OAuth client id'], ['GMAIL_CLIENT_SECRET', 'Google OAuth client secret'],
  ['GMAIL_REFRESH_MO', 'Mo Ellis mailbox refresh token'], ['MAIL_MO', 'Mo Ellis address'],
  ['GMAIL_REFRESH_MADDIE', 'Maddie mailbox refresh token'], ['MAIL_MADDIE', 'Maddie address'],
  ['GMAIL_REFRESH_PENNY', 'Penny mailbox refresh token'], ['MAIL_PENNY', 'Penny address'],
] as const;
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function key(env: Env) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(env.MASTER_KEY));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function saveSecret(env: Env, name: string, value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(env), new TextEncoder().encode(value)));
  await run(env, 'INSERT INTO secrets(name,iv,ct,updated_at) VALUES(?,?,?,?) ON CONFLICT(name) DO UPDATE SET iv=excluded.iv, ct=excluded.ct, updated_at=excluded.updated_at', name, b64(iv), b64(ct), nowIso());
}
export async function secret(env: Env, name: string): Promise<string | null> {
  const row = await one<{ iv: string; ct: string }>(env, 'SELECT iv, ct FROM secrets WHERE name=?', name);
  if (row) {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(row.iv) }, await key(env), unb64(row.ct));
    return new TextDecoder().decode(pt);
  }
  const v = env[name];
  return typeof v === 'string' && v ? v : null;
}
export async function sha256(s: string) {
  return b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
}
export function randomToken(n = 24) { return b64(crypto.getRandomValues(new Uint8Array(n))).replace(/[+/=]/g, ''); }
export async function hashPassword(pw: string, saltB64?: string) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, k, 256));
  return `${b64(salt)}:${b64(bits)}`;
}
export async function checkPassword(pw: string, stored: string) {
  const [salt] = stored.split(':');
  const got = await hashPassword(pw, salt);
  return got.length === stored.length && crypto.subtle.timingSafeEqual
    ? crypto.subtle.timingSafeEqual(new TextEncoder().encode(got), new TextEncoder().encode(stored))
    : got === stored;
}

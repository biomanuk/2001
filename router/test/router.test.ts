// Runs the real Worker in Cloudflare's runtime (workerd via Miniflare) with a real local D1.
// Only AI Gateway is faked, so no tokens are spent and no keys are needed.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { Miniflare } from 'miniflare';

type Seen = { path: string; body: any; headers: http.IncomingHttpHeaders };
const seen: Seen[] = [];
const failModels = new Set<string>();
const badJsonModels = new Set<string>();

const gateway = http.createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
  seen.push({ path: req.url!, body, headers: req.headers });
  if (failModels.has(body.model)) { res.writeHead(500); res.end('{"error":"boom"}'); return; }
  const wantsJson = !!(body.output_config?.format || body.response_format);
  const text = badJsonModels.has(body.model) ? 'not json' : wantsJson ? '{"action":"fyi","summary":"ok"}' : `answer from ${body.model}`;
  res.writeHead(200, { 'content-type': 'application/json' });
  if (req.url!.includes('/anthropic/')) {
    res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_details: null, usage: { input_tokens: 1000, output_tokens: 200 } }));
  } else {
    res.end(JSON.stringify({ choices: [{ message: { content: text } }], usage: { prompt_tokens: 500, completion_tokens: 50 } }));
  }
});

let mf: Miniflare;
const HUB = 'hub-key-0123456789abcdef';
const ADMIN = 'admin-key-0123456789abcdef';

async function call(path: string, init: { method?: string; key?: string; body?: unknown } = {}) {
  const res = await mf.dispatchFetch(`http://router${path}`, {
    method: init.method ?? (init.body ? 'POST' : 'GET'),
    headers: { ...(init.key ? { authorization: `Bearer ${init.key}` } : {}), 'content-type': 'application/json' },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  return { status: res.status, body: (await res.json()) as any };
}

before(async () => {
  await new Promise<void>((r) => gateway.listen(0, r));
  const port = (gateway.address() as any).port;
  const out = await build({ entryPoints: ['src/index.ts'], bundle: true, format: 'esm', platform: 'neutral', write: false, conditions: ['workerd', 'worker', 'browser'], mainFields: ['module', 'main'], external: ['node:*'] });
  mf = new Miniflare({
    modules: true,
    script: out.outputFiles[0].text,
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat'],
    d1Databases: ['DB'],
    bindings: { GATEWAY_BASE: `http://localhost:${port}/v1/acct/clementine`, ROUTER_KEYS: `hub:${HUB},grokbot:other-key-000000000000`, ADMIN_KEY: ADMIN, ANTHROPIC_API_KEY: 'sk-test', XAI_API_KEY: 'xai-test' },
  } as any);
  const db = await mf.getD1Database('DB');
  const sql = readFileSync('migrations/0001_router.sql', 'utf8').replace(/--.*$/gm, '');
  for (const stmt of sql.split(';').map((s) => s.trim()).filter(Boolean)) await db.prepare(stmt).run();
});

after(async () => { await mf?.dispose(); gateway.close(); });

test('no key, no entry', async () => {
  assert.equal((await call('/v1/run', { body: { job: 'x', prompt: 'hi' } })).status, 401);
});

test('a small job goes to the cheap model, through the gateway, and its cost is logged', async () => {
  const r = await call('/v1/run', { key: HUB, body: { job: 'sort_inbound', prompt: 'Sort this email' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.model, 'claude-haiku-5-5');
  assert.equal(r.body.fallback, false);
  assert.equal(r.body.usage.cost_usd, (1000 * 0.1 + 200 * 0.5) / 1e6);
  const hit = seen.at(-1)!;
  assert.equal(hit.path, '/v1/acct/clementine/anthropic/v1/messages');
  assert.equal(hit.body.output_config.effort, 'low');
  assert.equal(hit.body.fallbacks, undefined, 'Haiku has no server-side fallback');
});

test('writing goes to the mid model with server-side refusal fallback on', async () => {
  const r = await call('/v1/run', { key: HUB, body: { job: 'write_note', prompt: 'Weekly note' } });
  assert.equal(r.body.model, 'claude-sonnet-5-5');
  assert.equal(seen.at(-1)!.body.fallbacks, 'default');
  assert.match(String(seen.at(-1)!.headers['anthropic-beta']), /server-side-fallback-2026-07-01/);
});

test('if a model is down, the next in the chain answers and it is flagged', async () => {
  failModels.add('claude-haiku-5-5');
  const r = await call('/v1/run', { key: HUB, body: { job: 'judge_email', prompt: 'Check this' } });
  failModels.delete('claude-haiku-5-5');
  assert.equal(r.status, 200);
  assert.equal(r.body.model, 'claude-sonnet-5-5');
  assert.equal(r.body.fallback, true);
});

test('if every model fails, the caller is told and every failure is logged', async () => {
  failModels.add('claude-opus-5-5');
  const r = await call('/v1/run', { key: HUB, body: { job: 'hard', prompt: 'Price this' } });
  failModels.delete('claude-opus-5-5');
  assert.equal(r.status, 502);
  assert.equal(r.body.errors.length, 1);
});

test('structured answers come back parsed; bad JSON falls through to the next model', async () => {
  const schema = { type: 'object', properties: { action: { type: 'string' }, summary: { type: 'string' } }, required: ['action', 'summary'], additionalProperties: false };
  const ok = await call('/v1/run', { key: HUB, body: { job: 'sort_inbound', prompt: 'x', schema } });
  assert.deepEqual(ok.body.json, { action: 'fyi', summary: 'ok' });
  badJsonModels.add('claude-haiku-5-5');
  const fb = await call('/v1/run', { key: HUB, body: { job: 'sort_inbound', prompt: 'x', schema } });
  badJsonModels.delete('claude-haiku-5-5');
  assert.equal(fb.body.model, 'claude-sonnet-5-5');
});

test('an unnamed job uses the default route', async () => {
  const r = await call('/v1/run', { key: HUB, body: { job: 'something_new', prompt: 'x' } });
  assert.equal(r.body.model, 'claude-sonnet-5-5');
});

test('only James changes routes; Grok can be added and is called through the gateway', async () => {
  const route = { job: 'grok_test', chain: [{ provider: 'grok', model: 'grok-4' }], daily_cap_usd: null, note: 'try Grok' };
  assert.equal((await call('/v1/routes', { method: 'PUT', key: HUB, body: route })).status, 403);
  assert.equal((await call('/v1/routes', { method: 'PUT', key: ADMIN, body: route })).status, 200);
  const r = await call('/v1/run', { key: HUB, body: { job: 'grok_test', prompt: 'x' } });
  assert.equal(r.body.provider, 'grok');
  assert.equal(r.body.usage.cost_usd, null, 'no price on file means no made-up cost');
  const hit = seen.at(-1)!;
  assert.equal(hit.path, '/v1/acct/clementine/grok/v1/chat/completions');
  assert.equal(hit.headers.authorization, 'Bearer xai-test');
});

test('daily cap: warn keeps going, stop refuses', async () => {
  await call('/v1/routes', { method: 'PUT', key: ADMIN, body: { job: 'capped', chain: [{ provider: 'anthropic', model: 'claude-opus-5-5' }], daily_cap_usd: 0.000001, on_cap: 'warn' } });
  await call('/v1/run', { key: HUB, body: { job: 'capped', prompt: 'x' } });
  const warned = await call('/v1/run', { key: HUB, body: { job: 'capped', prompt: 'x' } });
  assert.equal(warned.status, 200);
  assert.match(warned.body.capWarning, /Over the/);
  await call('/v1/routes', { method: 'PUT', key: ADMIN, body: { job: 'capped', chain: [{ provider: 'anthropic', model: 'claude-opus-5-5' }], daily_cap_usd: 0.000001, on_cap: 'stop' } });
  const stopped = await call('/v1/run', { key: HUB, body: { job: 'capped', prompt: 'x' } });
  assert.equal(stopped.status, 429);
});

test('spend shows cost by job and model, with fallbacks counted', async () => {
  const s = await call('/v1/spend', { key: ADMIN });
  assert.ok(s.body.today.today > 0);
  const judge = s.body.rows.find((r: any) => r.job === 'judge_email' && r.model === 'claude-haiku-5-5');
  assert.equal(judge.ok, 0);
  const sonnet = s.body.rows.find((r: any) => r.job === 'judge_email' && r.model === 'claude-sonnet-5-5');
  assert.equal(sonnet.fallbacks, 1);
});

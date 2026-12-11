// Clementine intelligence router, on Cloudflare.
// Callers name a job; the router picks the model from D1, goes through AI Gateway,
// falls back down the chain on failure, enforces the daily cap, and logs every call.

import Anthropic from '@anthropic-ai/sdk';

export interface Env {
  DB: D1Database;
  GATEWAY_BASE: string;          // https://gateway.ai.cloudflare.com/v1/<account>/<gateway>
  ROUTER_KEYS: string;           // secret: "hub:<key>,grokbot:<key>"
  ADMIN_KEY: string;             // secret: James's key for changing routes
  CF_AIG_TOKEN?: string;         // secret: if the gateway is authenticated
  ANTHROPIC_API_KEY?: string;    // secret, unless the key is stored in the gateway (BYOK)
  OPENAI_API_KEY?: string;
  XAI_API_KEY?: string;
}

export interface Link { provider: 'anthropic' | 'openai' | 'grok'; model: string; effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max' }
export interface RunRequest { job: string; system?: string; prompt: string; schema?: Record<string, unknown>; max_tokens?: number }
interface Answer { text: string; input: number; output: number }

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

function same(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

function callerFor(env: Env, key: string): string | null {
  for (const pair of (env.ROUTER_KEYS ?? '').split(',')) {
    const i = pair.indexOf(':');
    if (i > 0 && same(pair.slice(i + 1), key)) return pair.slice(0, i);
  }
  return null;
}

// Server-side fallback on refusal, for the models that support it.
const SERVER_FALLBACK = new Set(['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-fable-5-2', 'claude-opus-5']);

async function askAnthropic(env: Env, l: Link, r: RunRequest): Promise<Answer> {
  const client = new Anthropic({
    apiKey: env.ANTHROPIC_API_KEY ?? 'stored-in-gateway',
    baseURL: `${env.GATEWAY_BASE}/anthropic`,
    defaultHeaders: env.CF_AIG_TOKEN ? { 'cf-aig-authorization': `Bearer ${env.CF_AIG_TOKEN}` } : undefined,
    maxRetries: 1,
  });
  const output_config: Record<string, unknown> = {};
  if (l.effort) output_config.effort = l.effort;
  if (r.schema) output_config.format = { type: 'json_schema', schema: r.schema };
  const res = await client.beta.messages.create({
    model: l.model,
    max_tokens: r.max_tokens ?? 16000,
    ...(SERVER_FALLBACK.has(l.model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
    ...(r.system ? { system: r.system } : {}),
    messages: [{ role: 'user', content: r.prompt }],
    ...(Object.keys(output_config).length ? { output_config } : {}),
  } as any);
  if (res.stop_reason === 'refusal') throw new Error(`refused: ${res.stop_details?.category ?? 'unknown'}`);
  if (res.stop_reason === 'max_tokens') throw new Error('ran out of room');
  const text = res.content.filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
  return { text, input: res.usage.input_tokens, output: res.usage.output_tokens };
}

async function askOpenAiShape(env: Env, l: Link, r: RunRequest): Promise<Answer> {
  const key = l.provider === 'openai' ? env.OPENAI_API_KEY : env.XAI_API_KEY;
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (key) headers.authorization = `Bearer ${key}`;
  if (env.CF_AIG_TOKEN) headers['cf-aig-authorization'] = `Bearer ${env.CF_AIG_TOKEN}`;
  const res = await fetch(`${env.GATEWAY_BASE}/${l.provider}/v1/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: l.model,
      messages: [...(r.system ? [{ role: 'system', content: r.system }] : []), { role: 'user', content: r.prompt }],
      ...(r.schema ? { response_format: { type: 'json_schema', json_schema: { name: 'answer', schema: r.schema, strict: true } } } : {}),
    }),
  });
  if (!res.ok) throw new Error(`${l.provider} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as any;
  return { text: body.choices?.[0]?.message?.content ?? '', input: body.usage?.prompt_tokens ?? 0, output: body.usage?.completion_tokens ?? 0 };
}

export async function run(env: Env, caller: string, r: RunRequest) {
  const route = await env.DB.prepare('SELECT * FROM routes WHERE job=?1').bind(r.job).first<any>()
    ?? await env.DB.prepare("SELECT * FROM routes WHERE job='default'").first<any>();
  if (!route) return json({ error: 'No route for this job and no default.' }, 500);

  let capWarning: string | undefined;
  if (route.daily_cap_usd != null) {
    const spent = (await env.DB.prepare("SELECT COALESCE(SUM(cost_usd),0) AS s FROM calls WHERE day=date('now') AND job=?1").bind(r.job).first<{ s: number }>())!.s;
    if (spent >= route.daily_cap_usd) {
      if (route.on_cap === 'stop') return json({ error: `Daily cap of $${route.daily_cap_usd} reached for ${r.job}.`, spent }, 429);
      capWarning = `Over the $${route.daily_cap_usd} daily cap for ${r.job} ($${spent.toFixed(2)} spent).`;
    }
  }

  const chain: Link[] = JSON.parse(route.chain);
  const errors: string[] = [];
  for (let i = 0; i < chain.length; i++) {
    const l = chain[i];
    const t0 = Date.now();
    try {
      const a = l.provider === 'anthropic' ? await askAnthropic(env, l, r) : await askOpenAiShape(env, l, r);
      let parsed: unknown;
      if (r.schema) {
        try { parsed = JSON.parse(a.text); } catch { throw new Error('reply was not valid JSON'); }
      }
      const price = await env.DB.prepare('SELECT input_usd, output_usd FROM prices WHERE model=?1').bind(l.model).first<any>();
      const cost = price ? (a.input * price.input_usd + a.output * price.output_usd) / 1e6 : null;
      await env.DB.prepare('INSERT INTO calls(caller,job,provider,model,ok,fallback,input_tokens,output_tokens,cost_usd,ms) VALUES (?1,?2,?3,?4,1,?5,?6,?7,?8,?9)')
        .bind(caller, r.job, l.provider, l.model, i > 0 ? 1 : 0, a.input, a.output, cost, Date.now() - t0).run();
      return json({ job: r.job, model: l.model, provider: l.provider, fallback: i > 0, text: a.text, ...(r.schema ? { json: parsed } : {}), usage: { input: a.input, output: a.output, cost_usd: cost }, ...(capWarning ? { capWarning } : {}) });
    } catch (err) {
      const msg = (err as Error).message.slice(0, 300);
      errors.push(`${l.model}: ${msg}`);
      await env.DB.prepare('INSERT INTO calls(caller,job,provider,model,ok,fallback,ms,error) VALUES (?1,?2,?3,?4,0,?5,?6,?7)')
        .bind(caller, r.job, l.provider, l.model, i > 0 ? 1 : 0, Date.now() - t0, msg).run();
    }
  }
  return json({ error: 'Every model in the chain failed.', errors }, 502);
}

async function spend(env: Env, days: number) {
  const byJob = await env.DB.prepare(`SELECT day, job, model, COUNT(*) AS calls, SUM(ok) AS ok, SUM(fallback) AS fallbacks,
      SUM(input_tokens) AS input_tokens, SUM(output_tokens) AS output_tokens, ROUND(SUM(cost_usd),4) AS cost_usd,
      CAST(AVG(ms) AS INTEGER) AS avg_ms
    FROM calls WHERE day >= date('now', ?1) GROUP BY day, job, model ORDER BY day DESC, cost_usd DESC`).bind(`-${days} days`).all();
  const total = await env.DB.prepare("SELECT ROUND(COALESCE(SUM(cost_usd),0),4) AS today FROM calls WHERE day=date('now')").first();
  return { today: total, rows: byJob.results };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/health') return json({ ok: true });
    const key = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const admin = !!env.ADMIN_KEY && same(key, env.ADMIN_KEY);
    const caller = admin ? 'james' : callerFor(env, key);
    if (!caller) return json({ error: 'Key needed.' }, 401);

    if (url.pathname === '/v1/run' && req.method === 'POST') {
      const r = (await req.json()) as RunRequest;
      if (!r?.job || !r?.prompt) return json({ error: 'Need a job and a prompt.' }, 400);
      return run(env, caller, r);
    }
    if (url.pathname === '/v1/spend') return json(await spend(env, Math.min(Number(url.searchParams.get('days') ?? 7), 90)));
    if (url.pathname === '/v1/routes' && req.method === 'GET') return json((await env.DB.prepare('SELECT * FROM routes ORDER BY job').all()).results);
    if (url.pathname === '/v1/routes' && req.method === 'PUT') {
      if (!admin) return json({ error: 'Only James changes routes.' }, 403);
      const b = (await req.json()) as { job: string; chain: Link[]; daily_cap_usd?: number | null; on_cap?: 'warn' | 'stop'; note?: string };
      if (!b.job || !Array.isArray(b.chain) || !b.chain.length) return json({ error: 'Need a job and a chain.' }, 400);
      await env.DB.prepare(`INSERT INTO routes(job,chain,daily_cap_usd,on_cap,note) VALUES (?1,?2,?3,?4,?5)
          ON CONFLICT(job) DO UPDATE SET chain=?2, daily_cap_usd=?3, on_cap=?4, note=?5`)
        .bind(b.job, JSON.stringify(b.chain), b.daily_cap_usd ?? null, b.on_cap ?? 'warn', b.note ?? '').run();
      return json({ ok: true });
    }
    return json({ error: 'Not found.' }, 404);
  },
};

import type { Env } from './env';
import { all, one, run, setting, setSetting, journal, nowIso } from './db';
import { saveSecret, sha256, randomToken, hashPassword, checkPassword, KEY_NAMES } from './secrets';
import { bare, esc } from './ui';
import * as P from './pages';
import { TOOLS, mcp } from './tools';
import { decideMessage, newLead, queueMessage, addInvoice, proposeIdea, ideaVerdict, setTrust, buildHunt, tick } from './core';

const COOKIE = 'cl_s';
const redirect = (to: string, flash?: string) => new Response(null, { status: 303, headers: { location: flash ? `${to}${to.includes('?') ? '&' : '?'}m=${encodeURIComponent(flash)}` : to } });

async function sessionOk(env: Env, req: Request) {
  const c = req.headers.get('cookie') ?? '';
  const tok = c.split(/;\s*/).find((x) => x.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (!tok) return false;
  const s = await one<any>(env, "SELECT expires_at FROM sessions WHERE token_hash=? AND expires_at > datetime('now')", await sha256(tok));
  return !!s;
}
async function newSession(env: Env) {
  const tok = randomToken();
  await run(env, "INSERT INTO sessions(token_hash, expires_at) VALUES (?, datetime('now','+30 days'))", await sha256(tok));
  return `${COOKIE}=${tok}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * 86400}`;
}
async function botName(env: Env, req: Request) {
  const h = req.headers.get('authorization') ?? '';
  const key = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!key) return null;
  return (await one<{ name: string }>(env, 'SELECT name FROM bots WHERE key_hash=?', await sha256(key)))?.name ?? null;
}

const loginForm = (msg = '') => bare('Sign in', `${msg ? `<div class="card err">${esc(msg)}</div>` : ''}<form method="post" action="/login" class="card"><label>Password</label><input name="password" type="password" autofocus required><p><button class="pri">Sign in</button></p></form>`);
const setupForm = (msg = '') => bare('Set up', `<p>First visit. Enter the one-time setup code, then choose your password.</p>${msg ? `<div class="card err">${esc(msg)}</div>` : ''}<form method="post" action="/setup" class="card"><label>Setup code</label><input name="code" required><label>New password (12+ characters)</label><input name="password" type="password" minlength="12" required><p><button class="pri">Set password</button></p></form>`);

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url); const path = url.pathname; const method = req.method;
    try {
      if (path === '/health') return Response.json({ ok: true, at: nowIso() });

      // Bots: MCP and plain JSON tools, by key.
      if (path === '/mcp' || path.startsWith('/api/tool/')) {
        const bot = await botName(env, req);
        if (!bot) return Response.json({ error: 'Bot key required: Authorization: Bearer <key>' }, { status: 401 });
        if (path === '/mcp') return method === 'POST' ? mcp(env, req, bot) : new Response('Use POST', { status: 405, headers: { allow: 'POST' } });
        const t = TOOLS[path.slice('/api/tool/'.length)];
        if (!t || method !== 'POST') return Response.json({ error: 'Unknown tool' }, { status: 404 });
        try { return Response.json(await t.run(env, await req.json().catch(() => ({})), bot)); }
        catch (e) { return Response.json({ error: String((e as Error).message ?? e) }, { status: 400 }); }
      }

      // James: setup, sign-in.
      const adminHash = await setting(env, 'admin_hash');
      if (!adminHash) {
        if (path === '/setup' && method === 'POST') {
          const f = await req.formData(); const code = String(f.get('code') ?? ''); const pw = String(f.get('password') ?? '');
          if (!env.SETUP_CODE || code.trim() !== env.SETUP_CODE) return setupForm('That setup code is wrong.');
          if (pw.length < 12) return setupForm('Use at least 12 characters.');
          await setSetting(env, 'admin_hash', await hashPassword(pw));
          await setSetting(env, 'app_url', url.origin);
          await journal(env, 'james', null, 'setup', 'Password set. Setup code retired.');
          return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': await newSession(env) } });
        }
        return setupForm();
      }
      if (path === '/login' && method === 'POST') {
        const f = await req.formData();
        if (!(await checkPassword(String(f.get('password') ?? ''), adminHash))) return loginForm('Wrong password.');
        return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': await newSession(env) } });
      }
      if (!(await sessionOk(env, req))) return loginForm();
      if (path === '/logout' && method === 'POST') return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax` } });

      // Same-origin check for every state change.
      if (method === 'POST') {
        const origin = req.headers.get('origin');
        if (origin && origin !== url.origin) return new Response('Cross-site request refused.', { status: 403 });
        if ((await setting(env, 'app_url')) !== url.origin) await setSetting(env, 'app_url', url.origin);
        return await act(env, path, await req.formData());
      }

      const m = url.searchParams.get('m') ?? undefined;
      if (path === '/') return P.today(env, m);
      if (path === '/record') return P.recordList(env, m);
      if (path.startsWith('/r/')) return P.recordOne(env, decodeURIComponent(path.slice(3)), m);
      if (path === '/money') return P.money(env, m);
      if (path === '/ideas') return P.ideas(env, m);
      if (path === '/agents') return P.agents(env, m);
      if (path === '/trust') return P.trust(env, m);
      if (path === '/journal') return P.journalPage(env);
      if (path === '/keys') return P.keys(env, m);
      if (path === '/bots') return P.bots(env, m);
      if (path === '/api/state') return Response.json({ records: await all(env, 'SELECT * FROM records'), waiting: await all(env, "SELECT * FROM messages WHERE status='waiting'") });
      return new Response('Not found', { status: 404 });
    } catch (e) {
      console.error(e);
      return bare('Error', `<div class="card err">${esc((e as Error).message ?? e)}</div><p><a href="/">Back</a></p>`, 500);
    }
  },

  async scheduled(_ev: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(tick(env, typeof env.TEST_NOW === 'string' ? new Date(env.TEST_NOW) : new Date()).then((d) => console.log('tick', d)).catch((e) => console.error('tick failed', e)));
  },
} satisfies ExportedHandler<Env>;

async function act(env: Env, path: string, f: FormData): Promise<Response> {
  const g = (k: string) => String(f.get(k) ?? '').trim();
  const back = (to: string, msg: string) => redirect(to, msg);
  try {
    switch (path) {
      case '/act/decide': {
        const r = await decideMessage(env, g('id'), g('answer') === 'go' ? 'go' : 'no', f.has('body') ? String(f.get('body')) : undefined);
        return back('/', r === 'sent' ? 'Sent.' : r === 'sent_dry' ? 'Approved. Mail is in dry run, so it was logged, not sent.' : r === 'declined' ? 'Stopped. Nothing sent.' : `Status: ${r}`);
      }
      case '/act/ask':
        await run(env, "UPDATE asks SET status='answered', answer=?, answered_at=? WHERE id=?", g('answer') || null, nowIso(), Number(g('id')));
        return back('/', 'Done.');
      case '/act/hunt-done': await run(env, 'UPDATE hunts SET done=1 WHERE id=?', Number(g('id'))); return back('/', 'Ticked off.');
      case '/act/hunt-build': return back('/', `${await buildHunt(env)} people on today's list.`);
      case '/act/lead': { const r = await newLead(env, { company: g('company'), name: g('name') || undefined, email: g('email') || undefined, message: g('message'), source: 'james' }, 'james'); return back(`/r/${r.id}`, r.spam ? 'Jev thinks that one is spam.' : 'Lead added.'); }
      case '/act/record': {
        const before = await one<any>(env, 'SELECT stage FROM records WHERE id=?', g('id'));
        await run(env, 'UPDATE records SET stage=?, monthly_gbp=?, est_value_gbp=?, summary=?, updated_at=? WHERE id=?', g('stage'), Number(g('monthly_gbp') || 0), Number(g('est_value_gbp') || 0), g('summary'), nowIso(), g('id'));
        if (before && before.stage !== g('stage')) await journal(env, 'james', g('id'), 'stage', `Stage moved from ${before.stage} to ${g('stage')}.`);
        return back(`/r/${g('id')}`, 'Saved.');
      }
      case '/act/person': await run(env, 'INSERT OR IGNORE INTO people(record_id,name,email,role) VALUES (?,?,?,?)', g('record_id'), g('name') || null, g('email').toLowerCase(), g('role') || null); await journal(env, 'james', g('record_id'), 'person', `Added ${g('name') || g('email')}.`); return back(`/r/${g('record_id')}`, 'Person added.');
      case '/act/invoice': { const id = await addInvoice(env, { recordId: g('record_id'), amount: Number(g('amount')), dueOn: g('due_on') }); return back(`/r/${g('record_id')}`, `Invoice ${id} added.`); }
      case '/act/paid': await run(env, "UPDATE invoices SET status='paid', paid_on=date('now') WHERE id=?", g('id')); await journal(env, 'james', g('record_id'), 'paid', `Invoice ${g('id')} paid.`); return back(`/r/${g('record_id')}`, 'Marked paid.');
      case '/act/email': { const r = await queueMessage(env, { recordId: g('record_id'), kind: g('kind'), fromDesk: g('desk'), to: [g('to')], subject: g('subject'), body: String(f.get('body') ?? ''), createdBy: 'james' }); return back(r.route === 'block' ? `/r/${g('record_id')}` : '/', r.route === 'block' ? `!Blocked: ${r.why}` : r.route === 'send' ? `Sent on autopilot. ${r.why}` : `Checked. ${r.why}`); }
      case '/act/target': await setSetting(env, 'target_gbp', String(Number(g('target')) || 5000)); return back('/money', 'Target saved.');
      case '/act/idea': await proposeIdea(env, { title: g('title'), test: g('test'), measure: g('measure'), bar: g('bar'), endsOn: g('ends_on') }, 'james'); return back('/ideas', 'Trial started.');
      case '/act/idea-evidence': await run(env, 'UPDATE ideas SET evidence=? WHERE id=?', String(f.get('evidence') ?? ''), Number(g('id'))); return back('/ideas', 'Evidence saved.');
      case '/act/idea-verdict': await ideaVerdict(env, Number(g('id')), g('verdict') === 'kept' ? 'kept' : 'killed'); return back('/ideas', 'Decided.');
      case '/act/trust': await setTrust(env, g('kind'), g('level') === 'auto' ? 'auto' : 'ask', g('level') === 'auto'); return back('/trust', 'Updated.');
      case '/act/key': {
        if (!KEY_NAMES.some(([n]) => n === g('name'))) return back('/keys', '!Unknown key.');
        if (!g('value')) return back('/keys', '!Paste a value first.');
        await saveSecret(env, g('name'), g('value')); await journal(env, 'james', null, 'key', `${g('name')} saved.`);
        return back('/keys', `${g('name')} saved.`);
      }
      case '/act/mail': await setSetting(env, 'mail_live', g('live') === '1' ? '1' : '0'); await journal(env, 'james', null, 'mail', g('live') === '1' ? 'Mail turned ON.' : 'Mail back to dry run.'); return back('/keys', g('live') === '1' ? 'Mail is live.' : 'Dry run.');
      case '/act/bot': {
        const name = g('name').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30);
        if (!name) return back('/bots', '!Name needed.');
        const key = `cl_${randomToken(24)}`;
        await run(env, 'INSERT INTO bots(name,key_hash) VALUES (?,?) ON CONFLICT(name) DO UPDATE SET key_hash=excluded.key_hash', name, await sha256(key));
        await journal(env, 'james', null, 'bot', `Key issued for ${name}.`);
        return P.bots(env, undefined, { name, key });
      }
      case '/act/bot-delete': await run(env, 'DELETE FROM bots WHERE name=?', g('name')); return back('/bots', 'Removed.');
    }
    return new Response('Unknown action', { status: 404 });
  } catch (e) {
    return redirect('/', `!${(e as Error).message ?? e}`);
  }
}

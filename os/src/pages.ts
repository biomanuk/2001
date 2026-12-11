import type { Env } from './env';
import { all, one, setting } from './db';
import { page, esc, gbp, form, hidden } from './ui';
import { queue, cashThisMonth, silentRecords } from './core';
import { KEY_NAMES } from './secrets';
import { london } from './rules';

const STAGES = ['lead', 'good_to_test', 'tester', 'live', 'finished', 'our_project', 'closed'];
const stageName = (s: string) => ({ lead: 'Leads', good_to_test: 'Good to test', tester: 'Testers', live: 'Live', finished: 'Finished', our_project: 'Our projects', closed: 'Closed' }[s] ?? s);

function goCard(m: any) {
  const why: string[] = JSON.parse(m.oneway || '[]');
  const blocked: string[] = JSON.parse(m.blocked || '[]');
  const to = JSON.parse(m.to_addrs).join(', ');
  return `<div class="card" id="${m.id}"><div class="row"><b>${esc(m.name)}</b><span class="mut">${esc(m.kind)} · from ${esc(m.from_desk)} · to ${esc(to)}</span><span class="sp"></span>
${m.confidence != null ? `<span class="pill">Jev ${Number(m.confidence).toFixed(2)}</span>` : '<span class="pill p-rd">no Jev</span>'}${m.status === 'failed' ? `<span class="pill p-rd">send failed</span>` : ''}</div>
<div>${why.map((w) => `<span class="pill p-or">${esc(w)}</span>`).join('')}${blocked.map((w) => `<span class="pill p-rd">${esc(w)}</span>`).join('')}</div>
<div style="margin-top:6px"><b>${esc(m.subject)}</b></div>
${form('/act/decide', `${hidden('id', m.id)}<textarea name="body">${esc(m.body)}</textarea>
<div class="row" style="margin-top:8px"><button class="go" name="answer" value="go">GO</button><button class="no" name="answer" value="no">No</button>
<span class="mut">Edit the words, then GO, to send your version. ${m.reminders ? `Reminded ${m.reminders}×.` : ''}</span></div>`)}</div>`;
}

export async function today(env: Env, flash?: string) {
  const c = await cashThisMonth(env);
  const pct = Math.min(100, Math.round((c.paid / (c.target || 1)) * 100));
  const q = await queue(env);
  const next = q[0];
  const waiting = await all<any>(env, "SELECT m.*, r.name FROM messages m JOIN records r ON r.id=m.record_id WHERE m.status IN ('waiting','failed') ORDER BY m.value_gbp DESC, m.created_at");
  const asks = await all<any>(env, "SELECT a.*, r.name FROM asks a LEFT JOIN records r ON r.id=a.record_id WHERE a.status='open' ORDER BY a.value_gbp DESC, a.id DESC LIMIT 30");
  const hunts = await all<any>(env, 'SELECT h.*, r.name FROM hunts h JOIN records r ON r.id=h.record_id WHERE h.day=? ORDER BY h.done, h.value_gbp DESC', london().day);
  const auto = await all<any>(env, "SELECT kind FROM trust WHERE level='auto'");
  const sentToday = (await one<any>(env, "SELECT COUNT(*) n FROM messages WHERE status IN ('sent','sent_dry') AND date(sent_at)=date('now')"))?.n ?? 0;
  const live = (await setting(env, 'mail_live')) === '1';
  const jevOn = !!(await one(env, "SELECT name FROM secrets WHERE name='TYPESAFE_API_KEY'")) || !!env.TYPESAFE_API_KEY;

  const body = `
<div class="card"><div class="row"><b>${gbp(c.paid)}</b><span class="mut">paid in this month, of ${gbp(c.target)}</span><span class="sp"></span><span class="mut">${gbp(c.open)} open · ${gbp(c.recurring)}/mo live</span></div>
<div class="bar"><i style="width:${pct}%"></i></div>
<div class="row mut">Sent today ${sentToday} · Waiting on you ${waiting.length} · On autopilot: ${auto.length ? auto.map((a) => esc(a.kind)).join(', ') : 'nothing yet'}
<span class="sp"></span>${live ? '<span class="pill p-ok">mail live</span>' : '<span class="pill p-or">mail dry run</span>'}${jevOn ? '<span class="pill p-ok">Jev on</span>' : '<a class="pill p-rd" href="/keys">Jev key missing</a>'}</div></div>

${next ? `<div class="card next"><div class="k">NEXT · ${gbp(next.value)} AT STAKE</div><h1>${esc(next.title)}</h1><div class="mut">${esc(next.detail)}</div>
<p><a class="btn pri" href="${esc(next.href)}">Do it</a></p></div>` : `<div class="card next"><div class="k">NEXT</div><h1>Nothing waiting. Go and sell.</h1></div>`}

<h2>Needs your GO (${waiting.length})</h2>
${waiting.length ? waiting.map(goCard).join('') : '<p class="mut">Nothing to approve.</p>'}

<h2>Hunt list: today's 5</h2>
${hunts.length ? hunts.map((h) => `<div class="card row"><div class="sp"><a href="/r/${esc(h.record_id)}"><b>${esc(h.name)}</b></a> <span class="mut">${esc(h.reason)} · ${gbp(h.value_gbp)}</span></div>
${h.done ? '<span class="pill p-ok">done</span>' : form('/act/hunt-done', `${hidden('id', h.id)}<button>Done</button>`)}</div>`).join('') : `<p class="mut">Built at 08:30 on weekdays. ${form('/act/hunt-build', '<button>Build it now</button>')}</p>`}

<h2>Questions for you (${asks.length})</h2>
${asks.map((a) => `<div class="card" id="ask${a.id}"><div class="row"><span class="pill">${esc(a.kind)}</span>${a.name ? `<a href="/r/${esc(a.record_id)}" class="mut">${esc(a.name)}</a>` : ''}<span class="sp"></span>${a.value_gbp ? `<span class="mut">${gbp(a.value_gbp)}</span>` : ''}</div>
<div style="margin:6px 0">${esc(a.question)}</div>${form('/act/ask', `${hidden('id', a.id)}<div class="row"><input name="answer" placeholder="Answer (optional)" style="flex:1"><button class="go">Done</button></div>`)}</div>`).join('') || '<p class="mut">None.</p>'}

<h2>Everything, ranked by cash</h2>
<table>${q.slice(0, 15).map((i) => `<tr><td><a href="${esc(i.href)}">${esc(i.title)}</a><div class="mut">${esc(i.detail)}</div></td><td>${gbp(i.value)}</td></tr>`).join('')}</table>`;
  return page('Today', '/', body, flash);
}

export async function recordList(env: Env, flash?: string) {
  const recs = await all<any>(env, 'SELECT * FROM records ORDER BY name');
  const silent = new Set((await silentRecords(env)).map((s) => s.rec.id));
  const body = `<h1>The record</h1><p class="mut">Every customer, tester, lead and project. One place.</p>
${STAGES.map((s) => { const rs = recs.filter((r) => r.stage === s); return rs.length ? `<h2>${stageName(s)} (${rs.length})</h2>${rs.map((r) => `<div class="card row"><div class="sp"><a href="/r/${esc(r.id)}"><b>${esc(r.name)}</b></a> ${silent.has(r.id) ? '<span class="pill p-or">quiet</span>' : ''}${r.lead_score != null ? `<span class="pill">score ${r.lead_score}</span>` : ''}<div class="mut">${esc(r.summary)}</div></div>${r.monthly_gbp ? `<b>${gbp(r.monthly_gbp)}/mo</b>` : ''}</div>`).join('')}` : ''; }).join('')}
<h2>Add a lead</h2>${form('/act/lead', `<label>Company</label><input name="company" required><label>Person</label><input name="name"><label>Email</label><input name="email" type="email"><label>What they said</label><textarea name="message"></textarea><p><button class="pri">Add lead</button></p>`, 'card')}`;
  return page('Record', '/record', body, flash);
}

export async function recordOne(env: Env, id: string, flash?: string) {
  const r = await one<any>(env, 'SELECT * FROM records WHERE id=?', id);
  if (!r) return page('Not found', '/record', '<h1>No such record</h1>');
  const people = await all<any>(env, 'SELECT * FROM people WHERE record_id=?', id);
  const inv = await all<any>(env, 'SELECT * FROM invoices WHERE record_id=? ORDER BY due_on DESC', id);
  const msgs = await all<any>(env, 'SELECT * FROM messages WHERE record_id=? ORDER BY created_at DESC LIMIT 20', id);
  const j = await all<any>(env, 'SELECT * FROM journal WHERE record_id=? ORDER BY id DESC LIMIT 50', id);
  const body = `<h1>${esc(r.name)}</h1><p class="mut">${esc(r.summary)}</p>
${form('/act/record', `${hidden('id', id)}<div class="grid"><div><label>Stage</label><select name="stage">${STAGES.map((s) => `<option value="${s}" ${s === r.stage ? 'selected' : ''}>${stageName(s)}</option>`).join('')}</select></div>
<div><label>£ per month</label><input name="monthly_gbp" type="number" step="1" value="${r.monthly_gbp ?? 0}"></div><div><label>Deal value £</label><input name="est_value_gbp" type="number" step="1" value="${r.est_value_gbp ?? 0}"></div></div>
<label>Summary</label><input name="summary" value="${esc(r.summary)}"><p><button>Save</button> <span class="mut">Only you move stages.</span></p>`, 'card')}
<h2>People</h2>${people.map((p) => `<div class="card">${esc(p.name ?? '')} <span class="mut">${esc(p.email ?? '')} ${esc(p.role ?? '')}</span></div>`).join('')}
${form('/act/person', `${hidden('record_id', id)}<div class="grid"><div><label>Name</label><input name="name"></div><div><label>Email</label><input name="email" type="email" required></div><div><label>Role</label><input name="role"></div></div><p><button>Add person</button></p>`, 'card')}
<h2>Invoices</h2>${inv.map((i) => `<div class="card row"><div class="sp"><b>${gbp(i.amount_gbp)}</b> <span class="mut">${esc(i.id)} · due ${esc(i.due_on)}</span></div><span class="pill ${i.status === 'paid' ? 'p-ok' : 'p-or'}">${esc(i.status)}</span>${i.status === 'open' ? form('/act/paid', `${hidden('id', i.id)}${hidden('record_id', id)}<button class="go">Paid</button>`) : ''}</div>`).join('')}
${form('/act/invoice', `${hidden('record_id', id)}<div class="grid"><div><label>Amount £</label><input name="amount" type="number" step="0.01" required></div><div><label>Due</label><input name="due_on" type="date" required></div></div><p><button>Add invoice</button> <span class="mut">Adds the amount to the agreed list, so Penny can chase it.</span></p>`, 'card')}
<h2>Write to them</h2>${form('/act/email', `${hidden('record_id', id)}<div class="grid"><div><label>From desk</label><select name="desk"><option>mo</option><option>maddie</option><option>penny</option><option>james</option></select></div><div><label>Kind</label><select name="kind">${['reply', 'weekly', 'milestone', 'other'].map((k) => `<option>${k}</option>`).join('')}</select></div><div><label>To</label><select name="to">${people.filter((p) => p.email).map((p) => `<option>${esc(p.email)}</option>`).join('')}</select></div></div>
<label>Subject</label><input name="subject" required><label>Body</label><textarea name="body" required></textarea><p><button class="pri">Check and queue</button> <span class="mut">Rules and Jev check it. Earned kinds send on their own; the rest come back to you.</span></p>`, 'card')}
<h2>Messages</h2>${msgs.map((m) => `<div class="card"><div class="row"><b>${esc(m.subject)}</b><span class="sp"></span><span class="pill ${m.status === 'sent' ? 'p-ok' : m.status === 'blocked' || m.status === 'failed' ? 'p-rd' : 'p-or'}">${esc(m.status)}</span></div><div class="mut">${esc(m.kind)} · ${esc(m.created_at)} · ${esc(m.decided_by ?? '')}</div></div>`).join('') || '<p class="mut">None yet.</p>'}
<h2>Journal</h2>${j.map((e) => `<div class="mut">${esc(e.at)} · <b>${esc(e.actor)}</b> · ${esc(e.text)}</div>`).join('')}`;
  return page(r.name, '/record', body, flash);
}

export async function money(env: Env, flash?: string) {
  const c = await cashThisMonth(env);
  const inv = await all<any>(env, "SELECT i.*, r.name FROM invoices i JOIN records r ON r.id=i.record_id ORDER BY CASE i.status WHEN 'open' THEN 0 ELSE 1 END, i.due_on");
  const live = await all<any>(env, "SELECT * FROM records WHERE stage='live' ORDER BY monthly_gbp DESC");
  const today = london().day;
  const body = `<h1>Money</h1><div class="grid"><div class="card stat"><b>${gbp(c.paid)}</b><span class="mut">paid this month</span></div><div class="card stat"><b>${gbp(c.target)}</b><span class="mut">target</span></div>
<div class="card stat"><b>${gbp(c.open)}</b><span class="mut">invoiced, not paid</span></div><div class="card stat"><b>${gbp(c.recurring)}</b><span class="mut">monthly, live customers</span></div></div>
<p class="mut">Penny reminds 3 days before due and chases weekly after, at agreed amounts only. Weekdays 08:30.</p>
${form('/act/target', `<div class="row"><label style="margin:0">Monthly target £</label><input name="target" type="number" value="${c.target}" style="width:120px"><button>Save</button></div>`, 'card')}
<h2>Invoices</h2><table>${inv.map((i) => `<tr><td><a href="/r/${esc(i.record_id)}">${esc(i.name)}</a><div class="mut">${esc(i.id)}</div></td><td>${gbp(i.amount_gbp)}</td><td>${esc(i.due_on)}${i.status === 'open' && i.due_on < today ? ' <span class="pill p-rd">overdue</span>' : ''}</td><td><span class="pill ${i.status === 'paid' ? 'p-ok' : 'p-or'}">${esc(i.status)}</span></td></tr>`).join('')}</table>
<h2>Live customers</h2><table>${live.map((r) => `<tr><td><a href="/r/${esc(r.id)}">${esc(r.name)}</a></td><td>${r.monthly_gbp ? gbp(r.monthly_gbp) + '/mo' : '<span class="mut">set £/mo</span>'}</td></tr>`).join('')}</table>`;
  return page('Money', '/money', body, flash);
}

export async function ideas(env: Env, flash?: string) {
  const list = await all<any>(env, "SELECT * FROM ideas ORDER BY CASE status WHEN 'due' THEN 0 WHEN 'running' THEN 1 ELSE 2 END, ends_on");
  const body = `<h1>Ideas on trial</h1><p class="mut">Every idea gets a test, a number, a bar and an end date. On the end date Jev reads the evidence and you keep or kill it.</p>
${list.map((i) => { const j = i.jev ? JSON.parse(i.jev) : null; return `<div class="card"><div class="row"><b>${esc(i.title)}</b><span class="sp"></span><span class="pill ${i.status === 'kept' ? 'p-ok' : i.status === 'killed' ? 'p-rd' : 'p-or'}">${esc(i.status)}</span></div>
<div class="mut">Test: ${esc(i.test)} · Measure: ${esc(i.measure)} · Bar: ${esc(i.bar)} · Ends ${esc(i.ends_on)}</div>
${form('/act/idea-evidence', `${hidden('id', i.id)}<label>Evidence so far</label><textarea name="evidence" style="min-height:60px">${esc(i.evidence)}</textarea><button>Save evidence</button>`)}
${i.status === 'due' ? `<p>Jev recommends: <b>${esc(j?.recommendation ?? 'unclear')}</b></p>${form('/act/idea-verdict', `${hidden('id', i.id)}<button class="go" name="verdict" value="kept">Keep</button> <button class="no" name="verdict" value="killed">Kill</button>`)}` : ''}</div>`; }).join('') || '<p class="mut">No trials yet.</p>'}
<h2>Start a trial</h2>${form('/act/idea', `<label>Idea</label><input name="title" required><label>The test</label><input name="test" required><label>The number to watch</label><input name="measure" required><label>The bar to clear</label><input name="bar" required><label>End date</label><input name="ends_on" type="date" required><p><button class="pri">Start</button></p>`, 'card')}`;
  return page('Ideas', '/ideas', body, flash);
}

export async function agents(env: Env, flash?: string) {
  const runs = await all<any>(env, 'SELECT * FROM agent_runs ORDER BY updated_at DESC LIMIT 60');
  const body = `<h1>Agents at work</h1><p class="mut">Agents report in with Orchard's states: QUEUED, RUNNING, EXITED_0, FAILED, STOPPED. When one says it's done, Jev reads the evidence. "Done" without proof comes to you.</p>
${runs.map((r) => `<div class="card"><div class="row"><b>${esc(r.agent)}</b><span class="mut">${esc(r.task)}</span><span class="sp"></span><span class="pill ${r.status === 'EXITED_0' ? 'p-ok' : r.status === 'FAILED' ? 'p-rd' : ''}">${esc(r.status)}</span>${r.verified ? `<span class="pill ${r.verified === 'verified' ? 'p-ok' : 'p-rd'}">${esc(r.verified)}</span>` : ''}</div>${r.evidence ? `<div class="mut">${esc(r.evidence).slice(0, 300)}</div>` : ''}</div>`).join('') || '<p class="mut">No runs reported yet. Agents report through /mcp or /api/tool/report_agent_run.</p>'}`;
  return page('Agents', '/agents', body, flash);
}

export async function trust(env: Env, flash?: string) {
  const t = await all<any>(env, "SELECT * FROM trust ORDER BY door DESC, kind");
  const body = `<h1>Earned autonomy</h1><p class="mut">Two-way kinds can be undone, so they earn autopilot: a run of clean GOs (no edits) with Jev confident. One No or edit puts them back to asking. One-way kinds always come to you.</p>
<table><tr><th>Kind</th><th>Door</th><th>Now</th><th>Progress</th><th></th></tr>${t.map((k) => `<tr><td><b>${esc(k.kind)}</b></td><td>${k.door === 'one_way' ? '<span class="pill p-or">one-way</span>' : '<span class="pill p-ok">two-way</span>'}</td>
<td>${k.level === 'auto' ? '<span class="pill p-ok">autopilot</span>' : 'asks you'}${k.pinned ? ' 📌' : ''}</td><td>${k.door === 'two_way' ? `${k.streak}/${k.needed} at Jev ≥ ${k.min_conf}` : '—'}</td>
<td>${k.door === 'two_way' ? form('/act/trust', `${hidden('kind', k.kind)}${k.level === 'auto' ? '<button name="level" value="ask">Back to asking</button>' : '<button name="level" value="auto">Trust now</button>'}`) : ''}</td></tr>`).join('')}</table>`;
  return page('Trust', '/trust', body, flash);
}

export async function journalPage(env: Env) {
  const j = await all<any>(env, 'SELECT j.*, r.name FROM journal j LEFT JOIN records r ON r.id=j.record_id ORDER BY j.id DESC LIMIT 200');
  return page('Journal', '/journal', `<h1>Journal</h1><p class="mut">What happened, in order. Never rewritten.</p>${j.map((e) => `<div style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="mut">${esc(e.at)}</span> · <b>${esc(e.actor)}</b>${e.name ? ` · <a href="/r/${esc(e.record_id)}">${esc(e.name)}</a>` : ''}<div>${esc(e.text)}</div></div>`).join('')}`);
}

export async function keys(env: Env, flash?: string) {
  const have = new Set((await all<any>(env, 'SELECT name FROM secrets')).map((s) => s.name));
  const live = (await setting(env, 'mail_live')) === '1';
  const body = `<h1>Keys</h1><p class="mut">Stored encrypted. Never shown again after saving.</p>
${KEY_NAMES.map(([n, d]) => form('/act/key', `${hidden('name', n)}<label>${esc(d)} ${have.has(n) ? '<span class="pill p-ok">set</span>' : '<span class="pill p-rd">not set</span>'}</label><div class="row"><input name="value" type="password" autocomplete="off" placeholder="${esc(n)}" style="flex:1"><button>Save</button></div>`, 'card')).join('')}
<h2>Real sending</h2>${form('/act/mail', `<p>${live ? 'Mail is <b>live</b>: approved emails go out.' : 'Mail is in <b>dry run</b>: everything is checked and logged, nothing leaves.'}</p><button class="${live ? 'no' : 'go'}" name="live" value="${live ? '0' : '1'}">${live ? 'Back to dry run' : 'Turn mail on'}</button>`, 'card')}`;
  return page('Keys', '/keys', body, flash);
}

export async function bots(env: Env, flash?: string, newKey?: { name: string; key: string }) {
  const list = await all<any>(env, 'SELECT name, created_at FROM bots ORDER BY name');
  const url = (await setting(env, 'app_url')) ?? '';
  const body = `<h1>Bots</h1><p class="mut">Grok Bot, Claude, ChatGPT and Orchard's agents plug in here. They can hand in work. They can't send, approve or move a stage.</p>
${newKey ? `<div class="card flash"><b>Key for ${esc(newKey.name)}</b> (shown once):<pre>${esc(newKey.key)}</pre>MCP: <code>${esc(url)}/mcp</code> with header <code>Authorization: Bearer &lt;key&gt;</code></div>` : ''}
${list.map((b) => `<div class="card row"><b class="sp">${esc(b.name)}</b><span class="mut">${esc(b.created_at)}</span>${form('/act/bot-delete', `${hidden('name', b.name)}<button class="no">Remove</button>`)}</div>`).join('')}
${form('/act/bot', '<label>New bot name</label><div class="row"><input name="name" required style="flex:1" placeholder="grok"><button class="pri">Create key</button></div>', 'card')}
<h2>Tools they get</h2><p class="mut">queue_email · new_lead · inbound_email · report_agent_run · propose_idea · add_note · whats_waiting · get_record · list_records</p>`;
  return page('Bots', '/bots', body, flash);
}

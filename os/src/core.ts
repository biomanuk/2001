// The machine. Every process reads and writes the one record and asks Jev for judgement.
import type { Env } from './env';
import { all, one, run, journal, setting, newId, nowIso, once } from './db';
import { secret } from './secrets';
import { check, silenceDays, MONEY_KINDS, london, type Stage } from './rules';
import { askJev, noul, choice, score, conf, yes, type JevResult } from './jev';
import { decide, learn, type Trust } from './autonomy';
import { rank, type Item } from './rank';

// ---------- the two brains ----------

/** Jev, or null when no key is set (the machine then asks James rather than guess). */
export async function jev(env: Env, state: unknown, questions: Parameters<typeof askJev>[3]): Promise<JevResult | null> {
  const key = await secret(env, 'TYPESAFE_API_KEY');
  if (!key) return null;
  try {
    return await askJev(key, env.JEV_BASE ?? 'https://api.typesafe.ai', state, questions);
  } catch (e) {
    await journal(env, 'jev', null, 'error', String(e).slice(0, 300));
    return null;
  }
}

/** Claude writes. Falls back to a plain template when no key is set. */
export async function write(env: Env, system: string, prompt: string, fallback: string): Promise<{ text: string; by: string }> {
  const key = await secret(env, 'ANTHROPIC_API_KEY');
  if (!key) return { text: fallback, by: 'template' };
  try {
    const r = await fetch(`${(env.ANTHROPIC_BASE ?? 'https://api.anthropic.com').replace(/\/+$/, '')}/v1/messages`, {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: env.WRITE_MODEL ?? 'claude-sonnet-5-5', max_tokens: 1200, system, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!r.ok) throw new Error(`Claude ${r.status}`);
    const j = (await r.json()) as { content: { type: string; text?: string }[] };
    const text = j.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
    return text ? { text, by: 'claude' } : { text: fallback, by: 'template' };
  } catch (e) {
    await journal(env, 'claude', null, 'error', String(e).slice(0, 300));
    return { text: fallback, by: 'template' };
  }
}

const VOICE = 'You write short, warm, plain UK-English emails for Clementine Labs, a small Devon AI company. No hype, no prices, no promises of dates, no apologies. Under 120 words. Sign off with the desk name given. Output only the email body.';

// ---------- alerts ----------

export async function alert(env: Env, text: string) {
  const token = await secret(env, 'TELEGRAM_BOT_TOKEN'), chat = await secret(env, 'TELEGRAM_CHAT_ID');
  if (!token || !chat) return;
  const url = (await setting(env, 'app_url')) ?? '';
  try {
    await fetch(`${env.TELEGRAM_BASE ?? 'https://api.telegram.org'}/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: url ? `${text}\n${url}` : text, disable_web_page_preview: true }),
    });
  } catch { /* alerts never break the machine */ }
}

// ---------- the record ----------

export async function facts(env: Env, recordId: string) {
  const rec = await one<any>(env, 'SELECT * FROM records WHERE id=?', recordId);
  if (!rec) return null;
  const emails = (await all<{ email: string }>(env, 'SELECT email FROM people WHERE record_id=? AND email IS NOT NULL', recordId)).map((p) => p.email);
  const agreed = (await all<{ amount_gbp: number }>(env, 'SELECT amount_gbp FROM agreed_amounts WHERE record_id=?', recordId)).map((a) => a.amount_gbp);
  return { rec, f: { stage: rec.stage as Stage, emails, sentBefore: !!rec.sent_before, agreed } };
}

// ---------- 1, 3, 6: one sender, Jev judges, trust is earned ----------

export interface NewMessage { recordId: string; kind: string; fromDesk: string; to: string[]; subject: string; body: string; createdBy: string; value?: number }

export async function queueMessage(env: Env, m: NewMessage) {
  const got = await facts(env, m.recordId);
  if (!got) throw new Error(`No record "${m.recordId}".`);
  const { rec, f } = got;
  const id = newId('M');
  const { blocked, oneway } = check({ recordId: m.recordId, fromDesk: m.fromDesk, to: m.to, subject: m.subject, body: m.body, kind: m.kind }, f);

  let j: JevResult | null = null; const flags: string[] = [];
  if (!blocked.length) {
    j = await jev(env, { customer: rec.name, about: rec.summary, stage: rec.stage, kind: m.kind, from: m.fromDesk, subject: m.subject, email: m.body }, {
      price: noul('Does this email state, offer or change a price, fee or discount?'),
      bad_news: noul('Does this email give bad news, admit a mistake, or announce a delay?'),
      scope: noul('Does this email agree to new work, change what is included, or touch contract terms?'),
      promise: noul('Does this email promise a specific date or deliverable that is not already agreed?'),
      right_customer: noul(`Is this email written to ${rec.name} about their own work?`),
      fit: score('How ready is this email to send as it stands?', ['Do not send', 'Needs real changes', 'Small fixes', 'Ready to send']),
    });
    if (j) {
      const a = j.answers;
      for (const k of ['price', 'bad_news', 'scope', 'promise']) if (yes(a[k])) flags.push(k.replace('_', ' '));
      if (a.right_customer && !yes(a.right_customer)) flags.push('may be for the wrong customer');
      if (a.fit && a.fit.type === 'score' && a.fit.score < 2) flags.push('not ready to send');
    }
  }
  const trust = await one<Trust>(env, 'SELECT * FROM trust WHERE kind=?', m.kind);
  const d = decide({ blocked, oneway, trust, jevConfidence: j ? j.minConfidence : null, jevFlags: flags });
  const status = d.route === 'block' ? 'blocked' : 'waiting';
  const value = m.value ?? rec.monthly_gbp ?? 0;
  await run(env, `INSERT INTO messages(id,record_id,kind,from_desk,to_addrs,subject,body,status,blocked,oneway,jev,confidence,value_gbp,created_by,decided_by)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, id, m.recordId, m.kind, m.fromDesk, JSON.stringify(m.to), m.subject, m.body, status,
    JSON.stringify(blocked), JSON.stringify([...oneway, ...flags]), j ? JSON.stringify(j.answers) : null, j ? j.minConfidence : null, value, m.createdBy, d.route === 'send' ? 'autopilot' : null);
  await journal(env, m.createdBy, m.recordId, 'message', `${m.kind} "${m.subject}": ${d.route === 'send' ? 'sent on autopilot' : d.route === 'block' ? 'blocked' : 'waiting for GO'}. ${d.why}`, { id });
  if (d.route === 'send') await sendMessage(env, id, 'autopilot');
  else if (d.route === 'ask') await alert(env, `GO needed: ${rec.name}, "${m.subject}". ${d.why}`);
  return { id, route: d.route, why: d.why };
}

async function gmailSend(env: Env, desk: string, to: string[], subject: string, body: string): Promise<string> {
  const from = await secret(env, `MAIL_${desk.toUpperCase()}`);
  const refresh = await secret(env, `GMAIL_REFRESH_${desk.toUpperCase()}`);
  const cid = await secret(env, 'GMAIL_CLIENT_ID'), cs = await secret(env, 'GMAIL_CLIENT_SECRET');
  if (!from || !refresh || !cid || !cs) throw new Error(`Mailbox for ${desk} is not connected on the Keys page.`);
  const tok = await fetch(`${env.OAUTH_BASE ?? 'https://oauth2.googleapis.com'}/token`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cid, client_secret: cs, refresh_token: refresh, grant_type: 'refresh_token' }),
  });
  if (!tok.ok) throw new Error(`Google sign-in failed (${tok.status}).`);
  const { access_token } = (await tok.json()) as { access_token: string };
  const enc = (s: string) => `=?UTF-8?B?${btoa(unescape(encodeURIComponent(s)))}?=`;
  const mime = [`From: ${from}`, `To: ${to.join(', ')}`, `Subject: ${enc(subject)}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', '', body].join('\r\n');
  const raw = btoa(unescape(encodeURIComponent(mime))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const r = await fetch(`${env.GMAIL_BASE ?? 'https://gmail.googleapis.com'}/gmail/v1/users/me/messages/send`, {
    method: 'POST', headers: { authorization: `Bearer ${access_token}`, 'content-type': 'application/json' }, body: JSON.stringify({ raw }),
  });
  if (!r.ok) throw new Error(`Gmail refused the send (${r.status}).`);
  return ((await r.json()) as { id: string }).id;
}

/** The only sender. Mail stays dry (logged, not sent) until James turns mail on. */
export async function sendMessage(env: Env, id: string, by: string) {
  const m = await one<any>(env, 'SELECT * FROM messages WHERE id=?', id);
  if (!m || ['sent', 'sent_dry'].includes(m.status)) return m?.status;
  const live = (await setting(env, 'mail_live')) === '1';
  if (!live) {
    await run(env, "UPDATE messages SET status='sent_dry', sent_at=?, decided_by=COALESCE(decided_by,?) WHERE id=?", nowIso(), by, id);
    await journal(env, 'sender', m.record_id, 'dry_run', `Mail is off: "${m.subject}" logged, not sent.`, { id });
    return 'sent_dry';
  }
  try {
    const gid = await gmailSend(env, m.from_desk, JSON.parse(m.to_addrs), m.subject, m.body);
    await run(env, "UPDATE messages SET status='sent', sent_at=?, decided_by=COALESCE(decided_by,?), error=NULL WHERE id=?", nowIso(), by, id);
    await run(env, 'UPDATE records SET last_contact_at=?, sent_before=1, updated_at=? WHERE id=?', nowIso(), nowIso(), m.record_id);
    if (m.kind === 'reminder' || m.kind === 'chase') await run(env, "UPDATE invoices SET last_chased_on=date('now') WHERE record_id=? AND status='open'", m.record_id);
    await journal(env, 'sender', m.record_id, 'sent', `Sent "${m.subject}" from ${m.from_desk}.`, { id, gmail: gid });
    return 'sent';
  } catch (e) {
    await run(env, "UPDATE messages SET status='failed', error=? WHERE id=?", String(e).slice(0, 300), id);
    await journal(env, 'sender', m.record_id, 'error', `Send failed: ${String(e).slice(0, 200)}`, { id });
    await alert(env, `Send failed: "${m.subject}". ${String(e).slice(0, 120)}`);
    return 'failed';
  }
}

/** James's GO or No. A clean GO grows trust; a No or an edit resets it. */
export async function decideMessage(env: Env, id: string, answer: 'go' | 'no', newBody?: string) {
  const m = await one<any>(env, 'SELECT * FROM messages WHERE id=?', id);
  if (!m) throw new Error('No such message.');
  if (!['waiting', 'failed'].includes(m.status)) return m.status;
  const edited = answer === 'go' && newBody !== undefined && newBody.trim() !== m.body.trim();
  if (edited) {
    const got = await facts(env, m.record_id);
    const { blocked } = check({ recordId: m.record_id, fromDesk: m.from_desk, to: JSON.parse(m.to_addrs), subject: m.subject, body: newBody!, kind: m.kind }, got!.f);
    if (blocked.length) throw new Error(`Still blocked: ${blocked.join(' ')}`);
    await run(env, 'UPDATE messages SET body=? WHERE id=?', newBody, id);
  }
  const oneway: string[] = JSON.parse(m.oneway || '[]');
  const t = await one<Trust>(env, 'SELECT * FROM trust WHERE kind=?', m.kind);
  if (t && oneway.length === 0) {
    const n = learn(t, answer, edited, m.confidence);
    await run(env, 'UPDATE trust SET level=?, streak=?, updated_at=? WHERE kind=?', n.level, n.streak, nowIso(), n.kind);
    if (n.level === 'auto' && t.level !== 'auto') await journal(env, 'trust', null, 'trust', `${m.kind} earned autopilot after ${n.streak} clean GOs.`);
    if (n.level === 'ask' && t.level === 'auto') await journal(env, 'trust', null, 'trust', `${m.kind} back to asking: you ${answer === 'no' ? 'said No' : 'edited it'}.`);
  }
  await run(env, "UPDATE messages SET status=?, decided_by='james', decided_at=? WHERE id=?", answer === 'go' ? 'approved' : 'declined', nowIso(), id);
  await journal(env, 'james', m.record_id, 'decision', `${answer === 'go' ? (edited ? 'GO (edited)' : 'GO') : 'No'}: "${m.subject}".`, { id });
  if (answer === 'go') return sendMessage(env, id, 'james');
  return 'declined';
}

export async function setTrust(env: Env, kind: string, level: 'ask' | 'auto', pinned: boolean) {
  const t = await one<Trust>(env, 'SELECT * FROM trust WHERE kind=?', kind);
  if (!t || t.door === 'one_way') throw new Error('One-way kinds always come to you.');
  await run(env, 'UPDATE trust SET level=?, pinned=?, streak=CASE WHEN ?=\'ask\' THEN 0 ELSE streak END, updated_at=? WHERE kind=?', level, pinned ? 1 : 0, level, nowIso(), kind);
  await journal(env, 'james', null, 'trust', `${kind} set to ${level}${pinned ? ' (pinned)' : ''}.`);
}

// ---------- 8: leads ----------

export async function newLead(env: Env, l: { company: string; name?: string; email?: string; message?: string; source?: string }, by: string) {
  const id = l.company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || newId('lead');
  const exists = await one(env, 'SELECT id FROM records WHERE id=?', id);
  if (!exists) await run(env, "INSERT INTO records(id,name,stage,summary,owner_desk) VALUES (?,?,'lead',?, 'maddie')", id, l.company, (l.message ?? '').slice(0, 300));
  if (l.email) await run(env, 'INSERT OR IGNORE INTO people(record_id,name,email) VALUES (?,?,?)', id, l.name ?? null, l.email);
  await journal(env, by, id, 'lead', `New enquiry from ${l.name ?? 'someone'} at ${l.company} via ${l.source ?? 'unknown'}.`, l);
  const j = await jev(env, { company: l.company, person: l.name, message: l.message, source: l.source }, {
    spam: noul('Is this spam, a sales pitch to us, or not a genuine enquiry?'),
    fit: noul('Is this a business that would benefit from AI staff or automating its admin and sales?'),
    budget: score('Could this business afford £1,000 to £5,000 a month?', ['Clearly not', 'Unlikely', 'Possibly', 'Likely', 'Clearly yes']),
    urgency: score('How soon do they want help?', ['No sign', 'Someday', 'This quarter', 'This month', 'Now']),
  });
  let leadScore: number | null = null;
  if (j) {
    const a = j.answers as any;
    const isSpam = yes(a.spam);
    leadScore = isSpam ? 0 : Math.round(((a.fit?.noul ?? 0.5) * 0.4 + (a.budget?.score ?? 2) / 4 * 0.4 + (a.urgency?.score ?? 1) / 4 * 0.2) * 100);
    const est = isSpam ? 0 : Math.round(1000 + ((a.budget?.score ?? 2) / 4) * 4000);
    await run(env, 'UPDATE records SET lead_score=?, est_value_gbp=?, updated_at=? WHERE id=?', leadScore, est, nowIso(), id);
    await journal(env, 'jev', id, 'score', `Lead score ${leadScore}/100${isSpam ? ' (looks like spam)' : ''}. Confidence ${j.minConfidence.toFixed(2)}.`, j.answers);
    if (isSpam) return { id, leadScore, spam: true };
  }
  if (l.email && !exists) {
    const body = `Thanks for getting in touch about ${l.company}. I've passed your note to James, who'll come back to you personally within a working day.\n\nMaddie\nClementine Labs`;
    await queueMessage(env, { recordId: id, kind: 'ack', fromDesk: 'maddie', to: [l.email], subject: 'Thanks for getting in touch', body, createdBy: 'lead-intake', value: 0 });
  }
  await run(env, "INSERT INTO asks(record_id,kind,question,value_gbp) VALUES (?,'lead',?,?)", id,
    `New lead: ${l.company}${leadScore !== null ? ` (score ${leadScore})` : ''}. ${(l.message ?? '').slice(0, 140)} Worth a call?`, (await one<any>(env, 'SELECT est_value_gbp FROM records WHERE id=?', id))?.est_value_gbp ?? 0);
  await alert(env, `New lead: ${l.company}${leadScore !== null ? `, score ${leadScore}` : ''}.`);
  return { id, leadScore, spam: false };
}

// ---------- the Listen door: inbound email is information, never a command ----------

export async function inbound(env: Env, e: { from: string; subject: string; body: string; name?: string }, by: string) {
  const person = await one<any>(env, 'SELECT record_id FROM people WHERE lower(email)=lower(?)', e.from);
  const j = await jev(env, { from: e.from, known_customer: !!person, subject: e.subject, body: e.body.slice(0, 4000) }, {
    kind: choice('What is this email?', { customer_reply: 'A customer or tester writing about their work', new_enquiry: 'Someone new asking about our services', money: 'About an invoice or payment', supplier: 'A supplier or partner', noise: 'Newsletter, marketing, notification or spam' }),
    needs_reply: noul('Does the sender expect a reply from us?'),
    upset: noul('Is the sender unhappy or complaining?'),
  });
  const kind = j && j.answers.kind?.type === 'choice' ? j.answers.kind.choice : (person ? 'customer_reply' : 'new_enquiry');
  const recordId = person?.record_id ?? null;
  await journal(env, 'listen', recordId, 'inbound', `Email from ${e.from}: "${e.subject}" (${kind}).`, { from: e.from, subject: e.subject, jev: j?.answers });
  if (kind === 'noise') return { kind, recordId };
  if (kind === 'new_enquiry' && !person) {
    const company = e.from.split('@')[1]?.split('.')[0] ?? e.from;
    return { kind, ...(await newLead(env, { company, name: e.name, email: e.from, message: `${e.subject}\n${e.body}`.slice(0, 1000), source: 'email' }, by)) };
  }
  if (recordId) await run(env, 'UPDATE records SET last_contact_at=?, updated_at=? WHERE id=?', nowIso(), nowIso(), recordId);
  const needs = !j || yes(j.answers.needs_reply) || yes(j.answers.upset);
  if (needs) {
    const rec = recordId ? await one<any>(env, 'SELECT name, monthly_gbp FROM records WHERE id=?', recordId) : null;
    await run(env, "INSERT INTO asks(record_id,kind,question,value_gbp) VALUES (?,?,?,?)", recordId, j && yes(j.answers.upset) ? 'upset' : 'reply',
      `${rec?.name ?? e.from}${j && yes(j.answers.upset) ? ' is unhappy' : ' needs a reply'}: "${e.subject}"`, rec?.monthly_gbp ?? 0);
    if (j && yes(j.answers.upset)) await alert(env, `${rec?.name ?? e.from} is unhappy: "${e.subject}"`);
  }
  return { kind, recordId };
}

// ---------- 5: nobody goes silent ----------

export async function silentRecords(env: Env) {
  const recs = await all<any>(env, "SELECT * FROM records WHERE stage IN ('live','tester','lead','good_to_test')");
  const out: { rec: any; days: number | null }[] = [];
  for (const r of recs) {
    const limit = silenceDays(r.stage); if (!limit) continue;
    const last = r.last_contact_at ? Date.parse(r.last_contact_at.replace(' ', 'T') + 'Z') : null;
    const days = last ? Math.floor((Date.now() - last) / 86400000) : null;
    if (days === null || days >= limit) out.push({ rec: r, days });
  }
  return out;
}

export async function contactSweep(env: Env) {
  let drafted = 0;
  for (const { rec, days } of await silentRecords(env)) {
    if (rec.stage === 'lead' || rec.stage === 'good_to_test') continue; // leads go on the hunt list, not autopilot
    const recent = await one(env, "SELECT id FROM messages WHERE record_id=? AND status IN ('waiting','approved','sent','sent_dry','blocked') AND created_at > datetime('now','-7 days')", rec.id);
    if (recent) continue;
    const people = await all<any>(env, 'SELECT name, email FROM people WHERE record_id=? AND email IS NOT NULL', rec.id);
    if (!people.length) {
      const open = await one(env, "SELECT id FROM asks WHERE record_id=? AND kind='missing_contact' AND status='open'", rec.id);
      if (!open) await run(env, "INSERT INTO asks(record_id,kind,question,value_gbp) VALUES (?,'missing_contact',?,?)", rec.id, `${rec.name} has gone ${days ?? 'a long time'} days without contact and has no email on the record. Add a contact?`, rec.monthly_gbp);
      continue;
    }
    const notes = (await all<any>(env, 'SELECT at, text FROM journal WHERE record_id=? ORDER BY id DESC LIMIT 12', rec.id)).map((n) => `${n.at}: ${n.text}`).join('\n');
    const first = (people[0].name ?? '').split(' ')[0] || 'there';
    const fallback = `Hi ${first},\n\nA quick note from us on ${rec.summary || 'your project'}: we're keeping things moving this week and I'll send a fuller update as soon as there's something worth showing you.\n\nAny questions in the meantime, just reply here.\n\nMo Ellis\nClementine Labs`;
    const w = await write(env, VOICE, `Desk: Mo Ellis. Customer: ${rec.name}. Contact first name: ${first}. What we do for them: ${rec.summary}. Recent record:\n${notes || '(nothing recent)'}\nWrite this week's short update.`, fallback);
    await queueMessage(env, { recordId: rec.id, kind: 'weekly', fromDesk: 'mo', to: [people[0].email], subject: `${rec.name}: this week`, body: w.text, createdBy: `sweep (${w.by})` });
    drafted++;
  }
  return drafted;
}

// ---------- 2: money ----------

export async function addInvoice(env: Env, i: { recordId: string; amount: number; dueOn: string; issuedOn?: string }) {
  const id = newId('INV');
  await run(env, "INSERT INTO invoices(id,record_id,amount_gbp,issued_on,due_on,status) VALUES (?,?,?,?,?,'open')", id, i.recordId, i.amount, i.issuedOn ?? london().day, i.dueOn);
  await run(env, 'INSERT INTO agreed_amounts(record_id,amount_gbp,note) VALUES (?,?,?)', i.recordId, i.amount, `Invoice ${id}`);
  await journal(env, 'james', i.recordId, 'invoice', `Invoice ${id} for £${i.amount.toFixed(2)} due ${i.dueOn}.`);
  return id;
}

export async function moneyCycle(env: Env) {
  const today = london().day; let queued = 0;
  const due = await all<any>(env, "SELECT i.*, r.name FROM invoices i JOIN records r ON r.id=i.record_id WHERE i.status='open' AND i.due_on <= date(?, '+3 days') AND (i.last_chased_on IS NULL OR i.last_chased_on <= date(?, '-7 days'))", today, today);
  for (const inv of due) {
    const pending = await one(env, "SELECT id FROM messages WHERE record_id=? AND kind IN ('reminder','chase') AND status='waiting'", inv.record_id);
    if (pending) continue;
    const people = await all<any>(env, 'SELECT name, email FROM people WHERE record_id=? AND email IS NOT NULL', inv.record_id);
    if (!people.length) continue;
    const overdue = inv.due_on < today;
    const kind = overdue ? 'chase' : 'reminder';
    const first = (people[0].name ?? '').split(' ')[0] || 'there';
    const amt = `£${Number(inv.amount_gbp).toFixed(2)}`;
    const body = overdue
      ? `Hi ${first},\n\nA gentle nudge on invoice ${inv.id} for ${amt}, which was due on ${inv.due_on}. If it's already on its way, thank you and please ignore this.\n\nPenny\nClementine Labs`
      : `Hi ${first},\n\nJust a reminder that invoice ${inv.id} for ${amt} is due on ${inv.due_on}.\n\nThank you,\nPenny\nClementine Labs`;
    await queueMessage(env, { recordId: inv.record_id, kind, fromDesk: 'penny', to: [people[0].email], subject: `Invoice ${inv.id}`, body, createdBy: 'money-cycle', value: inv.amount_gbp });
    await run(env, 'UPDATE invoices SET last_chased_on=? WHERE id=?', today, inv.id);
    queued++;
  }
  return queued;
}

export async function cashThisMonth(env: Env) {
  const month = london().day.slice(0, 7);
  const paid = (await one<any>(env, "SELECT COALESCE(SUM(amount_gbp),0) s FROM invoices WHERE status='paid' AND substr(paid_on,1,7)=?", month))?.s ?? 0;
  const open = (await one<any>(env, "SELECT COALESCE(SUM(amount_gbp),0) s FROM invoices WHERE status='open'"))?.s ?? 0;
  const recurring = (await one<any>(env, "SELECT COALESCE(SUM(monthly_gbp),0) s FROM records WHERE stage='live'"))?.s ?? 0;
  const target = Number((await setting(env, 'target_gbp')) ?? 5000);
  return { paid, open, recurring, target };
}

// ---------- 9: ideas with an end date ----------

export async function proposeIdea(env: Env, i: { title: string; test: string; measure: string; bar: string; endsOn: string }, by: string) {
  const r = await run(env, 'INSERT INTO ideas(title,test,measure,bar,ends_on,created_by) VALUES (?,?,?,?,?,?)', i.title, i.test, i.measure, i.bar, i.endsOn, by);
  await journal(env, by, null, 'idea', `Trial started: ${i.title}. Bar: ${i.bar}. Ends ${i.endsOn}.`);
  return r.meta.last_row_id;
}

export async function ideasDue(env: Env) {
  const today = london().day; let n = 0;
  for (const idea of await all<any>(env, "SELECT * FROM ideas WHERE status='running' AND ends_on <= ?", today)) {
    const j = await jev(env, { idea: idea.title, test: idea.test, measure: idea.measure, bar: idea.bar, evidence: idea.evidence || '(no evidence recorded)' }, {
      cleared: noul('Does the evidence show the bar was cleared?'),
      enough: noul('Is there enough evidence to judge?'),
    });
    const rec = j ? (yes(j.answers.cleared) ? 'keep' : yes(j.answers.enough) ? 'kill' : 'unclear') : 'unclear';
    await run(env, "UPDATE ideas SET status='due', jev=? WHERE id=?", j ? JSON.stringify({ ...j.answers, recommendation: rec }) : JSON.stringify({ recommendation: rec }), idea.id);
    await run(env, "INSERT INTO asks(kind,question) VALUES ('idea_verdict',?)", `Idea "${idea.title}" reached its end date. Jev says: ${rec}. Keep or kill?`);
    await journal(env, 'jev', null, 'idea', `"${idea.title}" is due. Recommendation: ${rec}.`);
    n++;
  }
  return n;
}

export async function ideaVerdict(env: Env, id: number, verdict: 'kept' | 'killed') {
  await run(env, "UPDATE ideas SET status=? WHERE id=?", verdict, id);
  await run(env, "UPDATE asks SET status='answered', answer=?, answered_at=? WHERE kind='idea_verdict' AND status='open' AND question LIKE ?", verdict, nowIso(), `%${(await one<any>(env, 'SELECT title FROM ideas WHERE id=?', id))?.title}%`);
  await journal(env, 'james', null, 'idea', `Idea ${id} ${verdict}.`);
}

// ---------- 6: agents report in (Orchard states), Jev checks the evidence ----------

export async function reportRun(env: Env, r: { id?: string; agent: string; task: string; status: string; evidence?: string; recordId?: string; parentId?: string }) {
  const id = r.id ?? newId('RUN');
  await run(env, `INSERT INTO agent_runs(id,agent,record_id,task,parent_id,status,evidence) VALUES (?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET status=excluded.status, evidence=COALESCE(NULLIF(excluded.evidence,''),agent_runs.evidence), updated_at=datetime('now')`,
    id, r.agent, r.recordId ?? null, r.task, r.parentId ?? null, r.status, r.evidence ?? '');
  let verified: string | null = null;
  if (r.status === 'EXITED_0') {
    const j = await jev(env, { agent: r.agent, task: r.task, evidence: r.evidence ?? '' }, {
      done: noul('Does the evidence show the task was actually completed, not just attempted?'),
      proof: choice('What kind of evidence is this?', { test_results: 'Test or check output', link: 'A link to the finished thing', description: 'Only a description', none: 'No evidence' }),
    });
    verified = j ? (yes(j.answers.done) && conf(j.answers.done) >= 0.6 ? 'verified' : conf(j.answers.done) >= 0.6 ? 'not_verified' : 'unclear') : 'unclear';
    await run(env, 'UPDATE agent_runs SET verified=?, jev=? WHERE id=?', verified, j ? JSON.stringify(j.answers) : null, id);
    if (verified !== 'verified') await run(env, "INSERT INTO asks(record_id,kind,question) VALUES (?,'agent',?)", r.recordId ?? null, `${r.agent} says "${r.task}" is done, but the evidence is ${verified === 'unclear' ? 'unclear' : 'not convincing'}. Check it?`);
  }
  if (r.status === 'FAILED') await run(env, "INSERT INTO asks(record_id,kind,question) VALUES (?,'agent',?)", r.recordId ?? null, `${r.agent} failed on "${r.task}".`);
  await journal(env, r.agent, r.recordId ?? null, 'agent', `${r.task}: ${r.status}${verified ? ` (${verified})` : ''}.`, { id });
  return { id, verified };
}

// ---------- 10: the hunt list ----------

export async function buildHunt(env: Env, day = london().day) {
  const cands: { id: string; reason: string; value: number }[] = [];
  for (const r of await all<any>(env, "SELECT * FROM records WHERE stage IN ('lead','good_to_test','tester','finished')")) {
    if (r.stage === 'lead') cands.push({ id: r.id, reason: `Lead${r.lead_score != null ? `, score ${r.lead_score}` : ''}: call and qualify.`, value: (r.est_value_gbp || 1500) * ((r.lead_score ?? 50) / 100) });
    if (r.stage === 'good_to_test') cands.push({ id: r.id, reason: 'Ready to test: book the free test.', value: (r.est_value_gbp || 1500) * 0.6 });
    if (r.stage === 'tester') cands.push({ id: r.id, reason: 'Tester: ask for the paid start.', value: (r.est_value_gbp || 1500) * 0.5 });
    if (r.stage === 'finished') cands.push({ id: r.id, reason: 'Finished: ask for a referral or the next job.', value: (r.est_value_gbp || 1000) * 0.3 });
  }
  cands.sort((a, b) => b.value - a.value);
  for (const c of cands.slice(0, 5)) await run(env, 'INSERT OR IGNORE INTO hunts(day,record_id,reason,value_gbp) VALUES (?,?,?,?)', day, c.id, c.reason, Math.round(c.value));
  return cands.slice(0, 5).length;
}

// ---------- 7: one Next, three briefs, reminders ----------

export async function queue(env: Env): Promise<Item[]> {
  const items: Item[] = [];
  for (const m of await all<any>(env, "SELECT m.*, r.name FROM messages m JOIN records r ON r.id=m.record_id WHERE m.status IN ('waiting','failed')")) {
    const hours = (Date.now() - Date.parse(m.created_at.replace(' ', 'T') + 'Z')) / 3600000;
    items.push({ kind: 'go', id: m.id, title: `GO? ${m.name}: ${m.subject}`, detail: JSON.parse(m.oneway || '[]').join(', ') || 'earning trust', value: m.value_gbp || 200, urgency: 2 + Math.min(3, Math.floor(hours / 4)), href: `/#${m.id}` });
  }
  const today = london().day;
  for (const i of await all<any>(env, "SELECT i.*, r.name FROM invoices i JOIN records r ON r.id=i.record_id WHERE i.status='open' AND i.due_on < ?", today))
    items.push({ kind: 'invoice', id: i.id, title: `${i.name} owes £${Number(i.amount_gbp).toFixed(0)}`, detail: `Overdue since ${i.due_on}. Call if chases aren't working.`, value: i.amount_gbp, urgency: 4, href: `/r/${i.record_id}` });
  for (const a of await all<any>(env, "SELECT a.*, r.name FROM asks a LEFT JOIN records r ON r.id=a.record_id WHERE a.status='open'"))
    items.push({ kind: 'ask', id: String(a.id), title: a.question, detail: a.kind, value: a.value_gbp || 100, urgency: a.kind === 'upset' ? 5 : a.kind === 'lead' ? 4 : 2, href: `/#ask${a.id}` });
  for (const h of await all<any>(env, 'SELECT h.*, r.name FROM hunts h JOIN records r ON r.id=h.record_id WHERE h.day=? AND h.done=0', today))
    items.push({ kind: 'lead', id: String(h.id), title: `Call ${h.name}`, detail: h.reason, value: h.value_gbp, urgency: 3, href: `/r/${h.record_id}` });
  for (const { rec, days } of await silentRecords(env))
    if (rec.stage === 'live' || rec.stage === 'tester') items.push({ kind: 'silent', id: rec.id, title: `${rec.name} hasn't heard from us${days === null ? ' yet' : ` in ${days} days`}`, detail: 'The sweep drafts a note when a contact is on the record.', value: rec.monthly_gbp || 300, urgency: days === null ? 2 : Math.min(5, 2 + Math.floor(days / 7)), href: `/r/${rec.id}` });
  return rank(items);
}

export async function brief(env: Env, slot: string) {
  const sent = (await one<any>(env, "SELECT COUNT(*) n FROM messages WHERE status IN ('sent','sent_dry') AND date(sent_at)=date('now')"))?.n ?? 0;
  const waiting = (await one<any>(env, "SELECT COUNT(*) n FROM messages WHERE status='waiting'"))?.n ?? 0;
  const stuck = (await one<any>(env, "SELECT COUNT(*) n FROM messages WHERE status IN ('blocked','failed') AND date(created_at)=date('now')"))?.n ?? 0;
  const q = await queue(env); const c = await cashThisMonth(env);
  const text = `${slot}: sent ${sent}, waiting on you ${waiting}, stuck ${stuck}. £${c.paid.toFixed(0)} of £${c.target} in this month.${q[0] ? ` Next: ${q[0].title}` : ''}`;
  await journal(env, 'brief', null, 'brief', text);
  await alert(env, text);
  return text;
}

export async function remind(env: Env) {
  const due = await all<any>(env, "SELECT m.*, r.name FROM messages m JOIN records r ON r.id=m.record_id WHERE m.status='waiting' AND COALESCE(m.last_reminded_at, m.created_at) <= datetime('now','-2 hours')");
  for (const m of due) {
    const n = m.reminders + 1;
    await run(env, 'UPDATE messages SET reminders=?, last_reminded_at=? WHERE id=?', n, nowIso(), m.id);
    await alert(env, `${n >= 3 ? 'URGENT: ' : 'Reminder: '}GO needed for ${m.name}, "${m.subject}".`);
  }
  return due.length;
}

/** Every 15 minutes. Weekday jobs run once each on London time. */
export async function tick(env: Env, now = new Date()) {
  const t = london(now); const weekday = !['Sat', 'Sun'].includes(t.weekday); const mins = t.hour * 60 + t.minute;
  const did: string[] = [];
  if (weekday && mins >= 8 * 60 + 30 && (await once(env, `money:${t.day}`))) { did.push(`money:${await moneyCycle(env)}`); did.push(`hunt:${await buildHunt(env, t.day)}`); }
  for (const [h, m, slot] of [[9, 0, 'Morning'], [13, 0, 'Midday'], [16, 30, 'End of day']] as const)
    if (weekday && mins >= h * 60 + m && mins < h * 60 + m + 60 && (await once(env, `brief:${slot}:${t.day}`))) did.push(await brief(env, slot));
  if (weekday && t.hour >= 9 && t.hour <= 17 && (await once(env, `sweep:${t.day}:${t.hour}`))) did.push(`sweep:${await contactSweep(env)}`);
  if (await once(env, `ideas:${t.day}`)) did.push(`ideas:${await ideasDue(env)}`);
  if (t.hour >= 7 && t.hour < 21) did.push(`remind:${await remind(env)}`);
  return did;
}

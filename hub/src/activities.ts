// Everything that touches the outside world. Temporal retries these on failure
// and records every result, so a crash never loses or doubles a send.

import { q, logEvent, newMessageId } from './db.js';
import { checkDraft, ownerDesk, readApproval, type Draft, type Stage } from './rules.js';
import type { Brain } from './brain.js';
import type { Mailer } from './gmail.js';
import type { Ledger, WalkAction } from './ledger.js';
import type { Notifier } from './notify.js';
import { ackTemplate } from './templates.js';

export interface Deps { brain: Brain; mailer: Mailer; ledger: Ledger; notifier: Notifier }

export type CheckOutcome = 'blocked' | 'waiting_for_james' | 'approved';

async function recordFacts(recordId: string): Promise<string> {
  const [r] = await q('SELECT * FROM records WHERE id=$1', [recordId]);
  if (!r) throw new Error(`No record ${recordId}`);
  const people = await q('SELECT name,email,role,address_as FROM people WHERE record_id=$1', [recordId]);
  const projects = await q("SELECT title,status,waiting_on,next_step,finished_at FROM projects WHERE record_id=$1 ORDER BY updated_at DESC", [recordId]);
  const promises = await q('SELECT what,due,done_at FROM promises WHERE record_id=$1 ORDER BY due NULLS LAST', [recordId]);
  const recent = await q("SELECT subject,kind,sent_at FROM messages WHERE record_id=$1 AND status='sent' ORDER BY sent_at DESC LIMIT 5", [recordId]);
  return JSON.stringify({ record: r, people, projects, promises, recent_messages: recent }, null, 1);
}

export function createActivities(d: Deps) {
  const acts = {
    async queueDraft(draft: Draft & { mustGoBy?: string; ledgerInvoiceId?: number; ledgerStep?: string }, createdBy: string): Promise<string> {
      const id = await newMessageId();
      await q(
        `INSERT INTO messages(id,record_id,from_desk,to_addrs,cc_addrs,subject,body,kind,must_go_by,status,created_by,ledger_invoice_id,ledger_step)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'drafted',$10,$11,$12)`,
        [id, draft.recordId, draft.fromDesk, draft.to, draft.cc ?? [], draft.subject, draft.body, draft.kind,
         draft.mustGoBy ?? null, createdBy, draft.ledgerInvoiceId ?? null, draft.ledgerStep ?? null],
      );
      await logEvent(createdBy, 'queued', draft.recordId, { id, subject: draft.subject });
      return id;
    },

    async checkMessage(id: string): Promise<{ outcome: CheckOutcome; reasons: string[] }> {
      const [m] = await q('SELECT * FROM messages WHERE id=$1', [id]);
      if (!m) throw new Error(`No message ${id}`);
      if (m.status === 'sent') return { outcome: 'approved', reasons: ['Already sent.'] };
      const [r] = await q('SELECT * FROM records WHERE id=$1', [m.record_id]);
      if (!r) throw new Error(`No record ${m.record_id}`);
      const people = await q<{ email: string }>('SELECT email FROM people WHERE record_id=$1', [m.record_id]);
      const [{ c }] = await q<{ c: string }>("SELECT count(*) AS c FROM messages WHERE record_id=$1 AND status='sent'", [m.record_id]);
      const agreed = (await q<{ amount: string }>('SELECT amount FROM agreed_amounts WHERE record_id=$1', [m.record_id])).map((x) => Number(x.amount));
      const draft: Draft = { recordId: m.record_id, fromDesk: m.from_desk, to: m.to_addrs, cc: m.cc_addrs, subject: m.subject, body: m.body, kind: m.kind };
      const res = checkDraft(draft, { id: r.id, stage: r.stage as Stage, peopleEmails: people.map((p) => p.email), sentBefore: Number(c) > 0, agreedAmounts: agreed });

      let outcome: CheckOutcome;
      let reasons: string[];
      if (res.blocked.length) { outcome = 'blocked'; reasons = res.blocked; }
      else if (res.signoff.length) { outcome = 'waiting_for_james'; reasons = res.signoff; }
      else if (res.unclear) {
        const j = await d.brain.judge({ draft: `${m.subject}\n\n${m.body}`, recordFacts: await recordFacts(m.record_id) });
        outcome = j.needs_james ? 'waiting_for_james' : 'approved';
        reasons = [j.needs_james ? `Checker: ${j.reason}` : 'Routine.'];
      } else { outcome = 'approved'; reasons = ['Routine.']; }

      const status = outcome === 'blocked' ? 'blocked' : outcome;
      await q('UPDATE messages SET status=$2, signoff=$3, reasons=$4 WHERE id=$1', [id, status, outcome === 'waiting_for_james', reasons]);
      await logEvent('checker', `checked:${outcome}`, m.record_id, { id, reasons });
      return { outcome, reasons };
    },

    async askJames(id: string, level: 'first' | 'reminder' | 'urgent'): Promise<void> {
      const [m] = await q('SELECT * FROM messages WHERE id=$1', [id]);
      const head = level === 'urgent' ? 'URGENT, must go today' : level === 'reminder' ? 'Still waiting' : 'Needs your yes';
      const text = `${head}: ${m.subject}\nTo: ${m.to_addrs.join(', ')} (${m.record_id})\nWhy: ${m.reasons.join(' ')}\n\n${m.body}\n\nReply yes or no. (${id})`;
      await d.notifier.tellJames(text, { messageId: id });
      await logEvent('hub', `asked_james:${level}`, m.record_id, { id });
    },

    async recordDecision(id: string, words: string, channel: string): Promise<'yes' | 'no' | 'unclear'> {
      const verdict = readApproval(words);
      if (verdict === 'unclear') {
        await logEvent('james', 'unclear_reply', null, { id, words, channel });
        return verdict;
      }
      await q(
        'UPDATE messages SET status=$2, approved_words=$3, approved_channel=$4, approved_at=now() WHERE id=$1',
        [id, verdict === 'yes' ? 'approved' : 'cancelled', words, channel],
      );
      await logEvent('james', verdict === 'yes' ? 'approved' : 'declined', null, { id, words, channel });
      return verdict;
    },

    async sendMessage(id: string): Promise<{ gmailId: string; dryRun: boolean }> {
      const [m] = await q('SELECT * FROM messages WHERE id=$1', [id]);
      if (m.gmail_id) return { gmailId: m.gmail_id, dryRun: m.gmail_id.startsWith('dry-') }; // never send twice
      if (m.status === 'dry_run') return { gmailId: m.gmail_id, dryRun: true };
      if (m.status !== 'approved') throw new Error(`${id} is ${m.status}, not approved.`);
      let attachment;
      if (m.ledger_invoice_id && m.ledger_step === 'issue') {
        const pack = await d.ledger.sendPackage(m.ledger_invoice_id);
        if (pack.pdfBase64 && pack.filename) attachment = { filename: pack.filename, base64: pack.pdfBase64, mime: 'application/pdf' };
      }
      const r = await d.mailer.send({ desk: m.from_desk, to: m.to_addrs, cc: m.cc_addrs, subject: m.subject, body: m.body, attachment });
      if (r.dryRun) {
        // Dry run: nothing left the building, so nothing may look sent.
        await q("UPDATE messages SET status='dry_run', gmail_id=$2 WHERE id=$1", [id, r.id]);
        await logEvent(m.from_desk, 'sent_dry_run', m.record_id, { id });
        return { gmailId: r.id, dryRun: true };
      }
      await q("UPDATE messages SET status='sent', gmail_id=$2, sent_at=now() WHERE id=$1", [id, r.id]);
      await q('UPDATE records SET last_sent_at=now(), updated_at=now() WHERE id=$1', [m.record_id]);
      await logEvent(m.from_desk, 'sent', m.record_id, { id, gmailId: r.id });
      if (m.ledger_invoice_id) {
        if (m.ledger_step === 'issue') await d.ledger.markSent(m.ledger_invoice_id, r.id);
        else await d.ledger.markChased(m.ledger_invoice_id, m.ledger_step, r.id);
      }
      return { gmailId: r.id, dryRun: r.dryRun };
    },

    async messageStatus(id: string): Promise<string> {
      const [m] = await q('SELECT status FROM messages WHERE id=$1', [id]);
      return m?.status ?? 'missing';
    },

    // ---- Weekly rhythm: nobody left in silence ----
    async recordsDueForContact(): Promise<string[]> {
      const rows = await q<{ id: string }>(
        `SELECT r.id FROM records r
          WHERE r.stage IN ('live','tester')
            AND (r.last_sent_at IS NULL OR r.last_sent_at < now() - make_interval(days => r.silence_days))
            AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.record_id=r.id
                            AND m.status IN ('drafted','waiting_for_james','approved','fix'))
            AND EXISTS (SELECT 1 FROM people p WHERE p.record_id=r.id)`,
      );
      return rows.map((r) => r.id);
    },

    async draftWeeklyNote(recordId: string): Promise<string | null> {
      const [r] = await q('SELECT stage FROM records WHERE id=$1', [recordId]);
      const people = await q<{ email: string }>('SELECT email FROM people WHERE record_id=$1 ORDER BY id LIMIT 1', [recordId]);
      const desk = ownerDesk(r.stage);
      const note = await d.brain.writeNote({ desk, kind: 'weekly update', recordFacts: await recordFacts(recordId) });
      if (note.gap.trim()) {
        await q('INSERT INTO asks(record_id, question, asked_by) VALUES ($1,$2,$3)',
          [recordId, `Weekly note for ${recordId} can't be written: ${note.gap}`, 'mo']);
        await logEvent('mo', 'weekly_note_gap', recordId, { gap: note.gap });
        return null;
      }
      return acts.queueDraft({ recordId, fromDesk: desk, to: [people[0].email], subject: note.subject, body: note.body, kind: 'weekly' }, 'mo');
    },

    // ---- Money: Ledger walk to emails ----
    async moneyWalk(): Promise<{ actions: WalkAction[]; totals: object; blocked: string[] }> {
      const w = await d.ledger.walk();
      return { actions: w.actions, totals: w.totals, blocked: w.blocked.map((b) => `${b.invoiceNumber} ${b.customerName}: ${b.reason}`) };
    },

    async queueMoneyAction(a: WalkAction): Promise<string | null> {
      if (a.step === 'call' || a.forOwner) {
        await q('INSERT INTO asks(question, asked_by) VALUES ($1,$2)', [`Call: ${a.line}`, 'penny']);
        await d.ledger.markChased(a.invoiceId, 'call');
        return null;
      }
      if (a.needsPaymentCheck) {
        await q('INSERT INTO asks(question, asked_by) VALUES ($1,$2)', [`Check the bank before Penny sends: ${a.line}`, 'penny']);
        return null;
      }
      const [p] = await q<{ record_id: string }>('SELECT record_id FROM people WHERE lower(email)=lower($1) LIMIT 1', [a.customerEmail ?? '']);
      if (!p) {
        await q('INSERT INTO asks(question, asked_by) VALUES ($1,$2)', [`${a.invoiceNumber} (${a.customerName}) has no matching contact on any record.`, 'penny']);
        return null;
      }
      let subject: string, body: string;
      if (a.step === 'issue') {
        const pack = await d.ledger.sendPackage(a.invoiceId);
        subject = pack.subject; body = pack.body;
      } else {
        const n = await d.brain.writeNote({ desk: 'penny', kind: a.step.replace('_', ' '), recordFacts: await recordFacts(p.record_id),
          extra: `Invoice ${a.invoiceNumber}, £${a.amount.toFixed(2)}, due ${a.dueDate}. ${a.daysOverdue > 0 ? `${a.daysOverdue} days overdue.` : 'Not yet due.'} Use exactly this amount.` });
        if (n.gap.trim()) return null;
        subject = n.subject; body = n.body;
      }
      return acts.queueDraft({ recordId: p.record_id, fromDesk: 'penny', to: [a.customerEmail!], subject, body,
        kind: a.step === 'issue' ? 'invoice' : a.step === 'reminder' ? 'reminder' : 'chase',
        ledgerInvoiceId: a.invoiceId, ledgerStep: a.step }, 'penny');
    },

    // ---- Leads ----
    async createLead(i: { name: string; company: string; email: string; source: string; note: string }): Promise<string> {
      const id = i.company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || `lead-${Date.now()}`;
      await q(`INSERT INTO records(id,name,stage,summary,silence_days) VALUES ($1,$2,'lead',$3,14) ON CONFLICT (id) DO NOTHING`,
        [id, i.company, `${i.source}: ${i.note}`]);
      await q('INSERT INTO people(record_id,name,email) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [id, i.name, i.email]);
      await logEvent('maddie', 'lead_created', id, i);
      return id;
    },

    async queueAck(recordId: string): Promise<string> {
      const [p] = await q('SELECT name,email FROM people WHERE record_id=$1 ORDER BY id LIMIT 1', [recordId]);
      const t = ackTemplate(p.name.split(' ')[0]);
      return acts.queueDraft({ recordId, fromDesk: 'mo', to: [p.email], subject: t.subject, body: t.body, kind: 'ack', firstContact: true }, 'mo');
    },

    async briefLead(recordId: string): Promise<void> {
      const b = await d.brain.leadBrief({ lead: await recordFacts(recordId) });
      await q('INSERT INTO asks(record_id, question, asked_by) VALUES ($1,$2,$3)', [recordId, `New lead brief:\n${b.brief}`, 'maddie']);
    },

    // ---- Ideas we try ----
    async ideaReview(ideaId: number): Promise<void> {
      const [i] = await q('SELECT * FROM ideas WHERE id=$1', [ideaId]);
      await q('INSERT INTO asks(question, options, asked_by) VALUES ($1,$2,$3)',
        [`Idea "${i.title}" ended. Bar was: ${i.success_bar}. Result: ${i.result || 'not recorded'}. Keep or kill?`, ['keep', 'kill'], i.owner]);
      await d.notifier.tellJames(`Idea "${i.title}" has ended. Keep or kill?`);
    },

    async setIdeaStatus(ideaId: number, status: 'running' | 'kept' | 'killed'): Promise<void> {
      await q('UPDATE ideas SET status=$2 WHERE id=$1', [ideaId, status]);
      await logEvent('hub', `idea_${status}`, null, { ideaId });
    },

    // ---- Inbound mail ----
    async routeInbound(e: { from: string; subject: string; body: string }): Promise<{ action: string; recordId: string }> {
      const [known] = await q<{ record_id: string }>('SELECT record_id FROM people WHERE lower(email)=lower($1) LIMIT 1', [e.from]);
      const records = await q('SELECT id,name,stage FROM records WHERE stage<>\'closed\'');
      const r = await d.brain.routeInbound({ ...e, records: JSON.stringify(records) });
      const recordId = known?.record_id ?? r.record_id;
      if (r.action === 'needs_james' || r.action === 'paid' || r.action === 'routine_reply') {
        // Paid needs proof: James or the bank confirms; a customer's word is not enough.
        await q('INSERT INTO asks(record_id, question, asked_by) VALUES ($1,$2,$3)',
          [recordId === 'unknown' ? null : recordId, `${r.action === 'paid' ? 'Says paid, check the bank' : r.action === 'routine_reply' ? 'Mo to reply' : 'Reply needs you'}: ${r.summary}`, 'mo']);
      }
      await logEvent('hub', `inbound:${r.action}`, recordId === 'unknown' ? null : recordId, { from: e.from, subject: e.subject });
      return { action: known ? r.action : r.action === 'fyi' ? 'fyi' : 'new_lead', recordId };
    },

    // ---- James's update ----
    async buildUpdate(slot: string): Promise<string> {
      const waiting = await q("SELECT id,record_id,subject FROM messages WHERE status='waiting_for_james' ORDER BY created_at");
      const asks = await q('SELECT id,question FROM asks WHERE answer IS NULL ORDER BY asked_at');
      const [{ sent }] = await q<{ sent: string }>("SELECT count(*) AS sent FROM messages WHERE status='sent' AND sent_at >= current_date");
      const [{ stuck }] = await q<{ stuck: string }>(
        "SELECT count(*) AS stuck FROM messages WHERE status IN ('drafted','approved','fix') AND created_at < now() - interval '2 hours'");
      const silent = await q<{ id: string }>(
        "SELECT id FROM records WHERE stage IN ('live','tester') AND (last_sent_at IS NULL OR last_sent_at < now() - make_interval(days => silence_days))");
      const lines = [
        `${slot} update. Sent today: ${sent}. Waiting on you: ${waiting.length + asks.length}. Stuck: ${stuck}.`,
        ...waiting.map((w) => `- Send? ${w.subject} (${w.record_id}) [${w.id}]`),
        ...asks.map((a) => `- ${a.question.split('\n')[0]} [ask ${a.id}]`),
        ...(silent.length ? [`Not heard from us in a week: ${silent.map((s) => s.id).join(', ')}`] : []),
      ];
      return lines.join('\n');
    },

    async tellJames(text: string): Promise<void> {
      await d.notifier.tellJames(text);
    },
  };
  return acts;
}

export type Activities = ReturnType<typeof createActivities>;

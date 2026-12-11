// The Hub's front door. Every bot, app and person talks to the business through
// these few calls, whether over HTTP, MCP or a Telegram button.

import { Client, Connection, ScheduleOverlapPolicy } from '@temporalio/client';
import { q, newMessageId } from './db.js';
import { TASK_QUEUE } from './worker.js';
import type { Draft } from './rules.js';

export class Hub {
  constructor(private client: Client) {}

  static async connect(address = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233') {
    const connection = await Connection.connect({ address });
    return new Hub(new Client({ connection, namespace: process.env.TEMPORAL_NAMESPACE ?? 'default' }));
  }

  /** A bot hands over an email. It is checked, approved if needed, then sent. */
  async queueEmail(draft: Draft & { mustGoBy?: string }, by: string): Promise<string> {
    const id = await newMessageId();
    await q(
      `INSERT INTO messages(id,record_id,from_desk,to_addrs,cc_addrs,subject,body,kind,must_go_by,status,created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'drafted',$10)`,
      [id, draft.recordId, draft.fromDesk, draft.to, draft.cc ?? [], draft.subject, draft.body, draft.kind, draft.mustGoBy ?? null, by],
    );
    await this.client.workflow.start('customerEmail', { taskQueue: TASK_QUEUE, workflowId: `email-${id}`, args: [id] });
    return id;
  }

  /** James's words, from any channel. Yes counts wherever he says it. */
  async decide(messageId: string, words: string, channel: string): Promise<void> {
    await this.client.workflow.getHandle(`email-${messageId}`).signal('decide', { words, channel });
  }

  async answerAsk(askId: number, answer: string, channel: string): Promise<void> {
    await q('UPDATE asks SET answer=$2, answer_channel=$3, answered_at=now() WHERE id=$1', [askId, answer, channel]);
  }

  async newLead(i: { name: string; company: string; email: string; source: string; note: string }): Promise<string> {
    const h = await this.client.workflow.start('leadIntake', { taskQueue: TASK_QUEUE, workflowId: `lead-${i.email}-${Date.now()}`, args: [i] });
    return h.workflowId;
  }

  async inbound(e: { from: string; name: string; subject: string; body: string }): Promise<string> {
    const h = await this.client.workflow.start('inboundEmail', { taskQueue: TASK_QUEUE, workflowId: `in-${Date.now()}-${e.from}`, args: [e] });
    return h.workflowId;
  }

  async startIdea(i: { title: string; hypothesis: string; test: string; metric: string; success_bar: string; days: number; owner?: string }): Promise<number> {
    const [{ id }] = await q<{ id: number }>(
      `INSERT INTO ideas(title,hypothesis,test,metric,success_bar,owner,ends_on,status)
       VALUES ($1,$2,$3,$4,$5,$6,current_date + $7::int,'proposed') RETURNING id`,
      [i.title, i.hypothesis, i.test, i.metric, i.success_bar, i.owner ?? 'cos', i.days],
    );
    await this.client.workflow.start('ideaTrial', { taskQueue: TASK_QUEUE, workflowId: `idea-${id}`, args: [id, `${i.days} days`] });
    return id;
  }

  async ideaVerdict(ideaId: number, verdict: 'keep' | 'kill'): Promise<void> {
    await this.client.workflow.getHandle(`idea-${ideaId}`).signal('ideaVerdict', verdict);
  }

  /** What's waiting on James, in one list. */
  async waiting() {
    const emails = await q("SELECT id,record_id,subject,reasons,created_at FROM messages WHERE status='waiting_for_james' ORDER BY created_at");
    const asks = await q('SELECT id,record_id,question,options,asked_at FROM asks WHERE answer IS NULL ORDER BY asked_at');
    return { emails, asks };
  }

  /** The live picture of the business. */
  async live() {
    const records = await q(`SELECT r.id,r.name,r.stage,r.summary,r.last_sent_at,
        (SELECT count(*) FROM projects p WHERE p.record_id=r.id AND p.status<>'done') AS open_projects,
        (SELECT count(*) FROM projects p WHERE p.record_id=r.id AND p.status='done') AS finished_projects
      FROM records r WHERE r.stage<>'closed' ORDER BY r.stage, r.name`);
    const ideas = await q("SELECT id,title,status,ends_on FROM ideas WHERE status IN ('proposed','running') ORDER BY ends_on");
    const [today] = await q(`SELECT
        count(*) FILTER (WHERE status='sent' AND sent_at>=current_date) AS sent_today,
        count(*) FILTER (WHERE status='waiting_for_james') AS waiting,
        count(*) FILTER (WHERE status='blocked' AND created_at>=current_date) AS blocked_today
      FROM messages`);
    const recent = await q('SELECT at,actor,what,record_id FROM events ORDER BY id DESC LIMIT 30');
    return { today, records, ideas, recent, ...(await this.waiting()) };
  }

  /** What one customer sees on clementineland.app. Only client-visible facts. */
  async clientFeed(recordId: string) {
    const [r] = await q('SELECT id,name,stage,summary FROM records WHERE id=$1 AND client_view', [recordId]);
    if (!r) return null;
    const projects = await q('SELECT title,status,next_step,finished_at,updated_at FROM projects WHERE record_id=$1 AND client_visible ORDER BY status, updated_at DESC', [recordId]);
    const updates = await q("SELECT subject,sent_at FROM messages WHERE record_id=$1 AND status='sent' AND kind IN ('weekly','milestone') ORDER BY sent_at DESC LIMIT 10", [recordId]);
    return { customer: r, projects, updates };
  }

  async upsertRecord(r: { id: string; name: string; stage: string; summary?: string; client_view?: boolean }) {
    await q(`INSERT INTO records(id,name,stage,summary,client_view,silence_days) VALUES ($1,$2,$3,$4,$5, CASE WHEN $3 IN ('lead','good_to_test') THEN 14 ELSE 7 END)
      ON CONFLICT (id) DO UPDATE SET name=$2, stage=$3, summary=COALESCE(NULLIF($4,''), records.summary), client_view=$5, updated_at=now()`,
      [r.id, r.name, r.stage, r.summary ?? '', r.client_view ?? false]);
  }

  async updateProject(p: { recordId: string; title: string; status: string; next_step?: string; waiting_on?: string }) {
    const done = p.status === 'done';
    const rows = await q('UPDATE projects SET status=$3, next_step=COALESCE($4,next_step), waiting_on=COALESCE($5,waiting_on), finished_at=CASE WHEN $6 THEN now() ELSE finished_at END, updated_at=now() WHERE record_id=$1 AND title=$2 RETURNING id',
      [p.recordId, p.title, p.status, p.next_step ?? null, p.waiting_on ?? null, done]);
    if (!rows.length) {
      await q('INSERT INTO projects(record_id,title,status,next_step,waiting_on,finished_at) VALUES ($1,$2,$3,$4,$5,CASE WHEN $6 THEN now() END)',
        [p.recordId, p.title, p.status, p.next_step ?? '', p.waiting_on ?? '', done]);
    }
  }

  /** Install the clock: money, the weekly-rhythm sweep, and James's three updates. */
  async installSchedules(tz = 'Europe/London') {
    const plans = [
      { id: 'money-cycle', workflow: 'moneyCycle', args: [], cron: '30 8 * * 1-5' },
      { id: 'contact-sweep', workflow: 'contactSweep', args: [], cron: '15 9-17 * * 1-5' },
      { id: 'update-0900', workflow: 'jamesUpdate', args: ['Morning'], cron: '0 9 * * 1-5' },
      { id: 'update-1300', workflow: 'jamesUpdate', args: ['Midday'], cron: '0 13 * * 1-5' },
      { id: 'update-1630', workflow: 'jamesUpdate', args: ['End of day'], cron: '30 16 * * 1-5' },
    ];
    for (const p of plans) {
      try { await this.client.schedule.getHandle(p.id).delete(); } catch { /* not there yet */ }
      await this.client.schedule.create({
        scheduleId: p.id,
        spec: { cronExpressions: [p.cron], timezone: tz },
        action: { type: 'startWorkflow', workflowType: p.workflow, args: p.args, taskQueue: TASK_QUEUE },
        policies: { overlap: ScheduleOverlapPolicy.SKIP },
      });
    }
    return plans.map((p) => `${p.id}: ${p.cron} ${tz}`);
  }
}

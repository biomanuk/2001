// End to end against a real Temporal server and real Postgres.
// Only Gmail, Claude, Ledger and Telegram are fakes, so nothing leaves the box.

process.env.HUB_DATABASE_URL ??= 'postgres://hub:hub@localhost:5432/hub_test';

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client, Connection } from '@temporalio/client';
import type { Brain } from '../src/brain.js';
import type { Mailer, OutgoingMail } from '../src/gmail.js';
import type { Ledger, WalkResult, WalkStep } from '../src/ledger.js';
import type { Notifier } from '../src/notify.js';

const { pool, q, migrate } = await import('../src/db.js');
const { runWorker, TASK_QUEUE } = await import('../src/worker.js');
const { Hub } = await import('../src/hub.js');
const { makeServer } = await import('../src/server.js');

const sent: OutgoingMail[] = [];
const toJames: string[] = [];
const ledgerCalls: string[] = [];
let walk: WalkResult;

const brain: Brain = {
  async writeNote(i) {
    return { subject: `Update from Clementine (${i.kind})`, body: `Hello,\n\nThis week the quote flow ran every day.\n\nMo Ellis`, gap: '' };
  },
  async judge() { return { needs_james: false, reason: 'fine' }; },
  async routeInbound(i) { return { record_id: 'unknown', action: i.subject.includes('work') ? 'new_lead' : 'fyi', summary: i.subject }; },
  async leadBrief() { return { brief: 'Small firm, wants quoting help. Ask about volumes.', suggested_stage: 'lead' }; },
};
const mailer: Mailer = { async send(m) { sent.push(m); return { id: `g-${sent.length}`, dryRun: false }; } };
const ledger: Ledger = {
  async walk() { return walk; },
  async sendPackage(id) { return { to: 'accounts@its.example', subject: `Invoice INV-${id} from Clementine Labs`, body: 'Invoice attached. The total is £1,500.00.', pdfBase64: 'JVBERi0=', filename: `invoice-${id}.pdf` }; },
  async markSent(id, mid) { ledgerCalls.push(`sent:${id}:${mid}`); },
  async markChased(id, step: WalkStep, mid) { ledgerCalls.push(`chased:${id}:${step}:${mid ?? ''}`); },
};
const notifier: Notifier = { async tellJames(t) { toJames.push(t); } };

let hub: InstanceType<typeof Hub>;
let client: Client;
let stopWorker: () => Promise<void>;
let server: ReturnType<typeof makeServer>;
let base: string;

async function waitFor<T>(fn: () => Promise<T | undefined | null | false>, ms = 20000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('Timed out waiting.');
    await new Promise((r) => setTimeout(r, 200));
  }
}
const status = async (id: string) => (await q('SELECT status FROM messages WHERE id=$1', [id]))[0]?.status;

before(async () => {
  const admin = new (await import('pg')).default.Client({ connectionString: 'postgres://hub:hub@localhost:5432/hub' });
  await admin.connect();
  await admin.query('DROP DATABASE IF EXISTS hub_test WITH (FORCE)');
  await admin.query('CREATE DATABASE hub_test');
  await admin.end();
  await migrate();

  const connection = await Connection.connect({ address: 'localhost:7233' });
  client = new Client({ connection });
  try {
    await connection.workflowService.registerNamespace({ namespace: 'default', workflowExecutionRetentionPeriod: { seconds: 86400 as any } });
  } catch { /* already there */ }
  await waitFor(async () => { try { await connection.workflowService.describeNamespace({ namespace: 'default' }); return true; } catch { return false; } });

  const { worker } = await runWorker({ brain, mailer, ledger, notifier });
  const running = worker.run();
  stopWorker = async () => { worker.shutdown(); await running; };
  hub = new Hub(client);

  await hub.upsertRecord({ id: 'its', name: 'ITS Fire & Security', stage: 'live', summary: 'Quotes and chases', client_view: true });
  await q("INSERT INTO people(record_id,name,email) VALUES ('its','Rob Day','rob@its.example'),('its','Accounts','accounts@its.example')");
  await q("INSERT INTO agreed_amounts(record_id,amount,what) VALUES ('its',1500,'monthly retainer')");
  await q("UPDATE records SET last_sent_at=now() WHERE id='its'");
  await q("INSERT INTO messages(id,record_id,from_desk,to_addrs,subject,body,kind,status,created_by,sent_at,gmail_id) VALUES ('M-HIST01','its','mo','{rob@its.example}','Earlier','x','weekly','sent','test',now(),'g-0')");
  await hub.updateProject({ recordId: 'its', title: 'Sales engine', status: 'in_progress', next_step: 'Feed the engine again' });
  await hub.updateProject({ recordId: 'its', title: 'Castlebar quote', status: 'done' });

  server = makeServer(hub);
  await new Promise<void>((r) => server.listen(0, r));
  base = `http://localhost:${(server.address() as any).port}`;
});

after(async () => {
  server?.close();
  await stopWorker?.();
  await pool.end();
});

test('a routine email goes straight out, with proof', async () => {
  const id = await hub.queueEmail({ recordId: 'its', fromDesk: 'mo', to: ['rob@its.example'], subject: 'Quotes this week', body: 'Hi Rob,\n\nJenny ran every day this week.\n\nMo', kind: 'weekly' }, 'grokbot');
  await waitFor(async () => (await status(id)) === 'sent');
  const [m] = await q('SELECT gmail_id, sent_at FROM messages WHERE id=$1', [id]);
  assert.ok(m.gmail_id && m.sent_at);
  assert.equal(sent.filter((s) => s.subject === 'Quotes this week').length, 1);
});

test('a price waits for James; his yes in any chat sends it and is kept word for word', async () => {
  const id = await hub.queueEmail({ recordId: 'its', fromDesk: 'mo', to: ['rob@its.example'], subject: 'New module', body: 'Hi Rob,\n\nThe estimating module would be £2,400.\n\nMo', kind: 'reply' }, 'grokbot');
  await waitFor(async () => (await status(id)) === 'waiting_for_james');
  assert.ok(toJames.some((t) => t.includes(id) && t.includes('Needs your yes')));
  assert.equal(sent.filter((s) => s.subject === 'New module').length, 0);
  await hub.decide(id, 'Yes send it', 'Grok Bot, Maddie chat');
  await waitFor(async () => (await status(id)) === 'sent');
  const [m] = await q('SELECT approved_words, approved_channel FROM messages WHERE id=$1', [id]);
  assert.equal(m.approved_words, 'Yes send it');
  assert.equal(m.approved_channel, 'Grok Bot, Maddie chat');
});

test('a "no" cancels it and nothing is sent', async () => {
  const id = await hub.queueEmail({ recordId: 'its', fromDesk: 'mo', to: ['rob@its.example'], subject: 'Apology', body: 'Hi Rob, sorry for the delay.', kind: 'reply' }, 'grokbot');
  await waitFor(async () => (await status(id)) === 'waiting_for_james');
  await hub.decide(id, 'no, hold it', 'Telegram message');
  await waitFor(async () => (await status(id)) === 'cancelled');
  assert.equal(sent.filter((s) => s.subject === 'Apology').length, 0);
});

test('an unclear reply does not count as yes', async () => {
  const id = await hub.queueEmail({ recordId: 'its', fromDesk: 'mo', to: ['rob@its.example'], subject: 'Quote v2', body: 'Hi Rob, quote attached at £900.', kind: 'reply' }, 'grokbot');
  await waitFor(async () => (await status(id)) === 'waiting_for_james');
  await hub.decide(id, 'what is this about?', 'Telegram message');
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(await status(id), 'waiting_for_james');
  await hub.decide(id, 'ok', 'Telegram button');
  await waitFor(async () => (await status(id)) === 'sent');
});

test('wrong recipient is blocked and James is told', async () => {
  const id = await hub.queueEmail({ recordId: 'its', fromDesk: 'mo', to: ['izzy@other.example'], subject: 'Client view', body: 'Hi, your sign-in link.', kind: 'reply' }, 'grokbot');
  await waitFor(async () => (await status(id)) === 'blocked');
  assert.ok(toJames.some((t) => t.includes(id) && t.includes('not on its')));
  assert.equal(sent.filter((s) => s.subject === 'Client view').length, 0);
});

test('nobody is left in silence: a quiet customer gets a weekly note written and sent', async () => {
  await q("UPDATE records SET last_sent_at = now() - interval '8 days' WHERE id='its'");
  const n = await client.workflow.execute('contactSweep', { taskQueue: TASK_QUEUE, workflowId: `sweep-${Date.now()}` });
  assert.equal(n, 1);
  await waitFor(async () => sent.some((s) => s.subject === 'Update from Clementine (weekly update)'));
  const [r] = await q("SELECT last_sent_at > now() - interval '1 minute' AS fresh FROM records WHERE id='its'");
  assert.ok(r.fresh);
});

test('money cycle: invoice goes with its PDF and Ledger is marked; a call goes to James', async () => {
  walk = {
    today: '2026-12-11', workingDay: true, blocked: [],
    totals: { owed: 3000, overdue: 1500, dueThisWeek: 0, openInvoices: 2 },
    actions: [
      { invoiceId: 7, invoiceNumber: 'INV-7', customerName: 'ITS', customerEmail: 'accounts@its.example', amount: 1500, dueDate: '2026-12-19', step: 'issue', scheduledFor: '2026-12-11', daysOverdue: 0, needsPaymentCheck: false, forOwner: false, line: 'Issue INV-7' },
      { invoiceId: 5, invoiceNumber: 'INV-5', customerName: 'ITS', customerEmail: 'accounts@its.example', amount: 1500, dueDate: '2026-11-27', step: 'call', scheduledFor: '2026-12-11', daysOverdue: 14, needsPaymentCheck: false, forOwner: true, line: 'Call ITS about INV-5, 14 days late' },
    ],
  };
  const n = await client.workflow.execute('moneyCycle', { taskQueue: TASK_QUEUE, workflowId: `money-${Date.now()}` });
  assert.equal(n, 1);
  const inv = await waitFor(async () => sent.find((s) => s.subject === 'Invoice INV-7 from Clementine Labs'));
  assert.equal(inv.desk, 'penny');
  assert.equal(inv.attachment?.filename, 'invoice-7.pdf');
  await waitFor(async () => ledgerCalls.some((c) => c.startsWith('sent:7:')));
  assert.ok(ledgerCalls.includes('chased:5:call:'));
  const asks = await q("SELECT question FROM asks WHERE question LIKE 'Call:%'");
  assert.equal(asks.length, 1);
});

test('a new enquiry: record made, thanked straight away, James briefed', async () => {
  const wf = await hub.inbound({ from: 'jo@newfirm.example', name: 'Jo Bloggs', subject: 'Looking for help with work quotes', body: 'Can you help?' });
  await client.workflow.getHandle(wf).result();
  const [r] = await q("SELECT stage FROM records WHERE id='newfirm'");
  assert.equal(r.stage, 'lead');
  await waitFor(async () => sent.find((s) => s.to.includes('jo@newfirm.example') && s.subject === 'Thanks for getting in touch'));
  const [b] = await q("SELECT question FROM asks WHERE record_id='newfirm'");
  assert.match(b.question, /New lead brief/);
});

test('ideas run to an end date and James keeps or kills them', async () => {
  const id = await hub.startIdea({ title: 'LinkedIn DM test', hypothesis: 'DMs book calls', test: '20 DMs', metric: 'calls booked', success_bar: '2 calls', days: 7 });
  await waitFor(async () => (await q('SELECT status FROM ideas WHERE id=$1', [id]))[0]?.status === 'running');
  await hub.ideaVerdict(id, 'kill');
  await client.workflow.getHandle(`idea-${id}`).result();
  assert.equal((await q('SELECT status FROM ideas WHERE id=$1', [id]))[0].status, 'killed');
});

test('James gets one short update with the three numbers', async () => {
  const text = await client.workflow.execute('jamesUpdate', { taskQueue: TASK_QUEUE, workflowId: `upd-${Date.now()}`, args: ['Morning'] });
  assert.match(text, /^Morning update\. Sent today: \d+\. Waiting on you: \d+\. Stuck: \d+\./);
  assert.ok(toJames.includes(text));
});

test('the client feed shows only what the customer should see', async () => {
  const no = await fetch(`${base}/api/client/its`);
  assert.equal(no.status, 401);
  process.env.HUB_CLIENT_FEED_KEY = 'feed-key-for-tests-0123456789';
  const res = await fetch(`${base}/api/client/its`, { headers: { authorization: 'Bearer feed-key-for-tests-0123456789' } });
  const f = await res.json();
  assert.equal(f.customer.name, 'ITS Fire & Security');
  assert.deepEqual(f.projects.map((p: any) => p.status).sort(), ['done', 'in_progress']);
  assert.equal(f.updates.length >= 1, true);
  assert.equal(JSON.stringify(f).includes('£2,400'), false);
  const hidden = await fetch(`${base}/api/client/newfirm`, { headers: { authorization: 'Bearer feed-key-for-tests-0123456789' } });
  assert.equal(hidden.status, 404);
});

test('the Live page and bot keys', async () => {
  process.env.HUB_ADMIN_TOKEN = 'admin-token-for-tests-0123456789';
  process.env.HUB_BOT_KEYS = 'grokbot:bot-key-for-tests-0123456789';
  assert.equal((await fetch(`${base}/live`)).status, 401);
  const page = await (await fetch(`${base}/live?k=admin-token-for-tests-0123456789`)).text();
  assert.match(page, /Clementine <b>Live<\/b>/);
  assert.match(page, /ITS Fire &amp; Security/);
  // A bot can read and queue, but cannot approve or move a stage.
  const botDecide = await fetch(`${base}/api/decide`, { method: 'POST', headers: { authorization: 'Bearer bot-key-for-tests-0123456789' }, body: JSON.stringify({ id: 'M-000001', words: 'yes' }) });
  assert.equal(botDecide.status, 404);
  const botLive = await fetch(`${base}/api/live`, { headers: { authorization: 'Bearer bot-key-for-tests-0123456789' } });
  assert.equal(botLive.status, 200);
});

test('a send is never doubled, even if the step runs twice', async () => {
  const before = sent.length;
  const id = await hub.queueEmail({ recordId: 'its', fromDesk: 'mo', to: ['rob@its.example'], subject: 'Once only', body: 'Hi Rob, all on track.', kind: 'weekly' }, 'grokbot');
  await waitFor(async () => (await status(id)) === 'sent');
  const { createActivities } = await import('../src/activities.js');
  const acts = createActivities({ brain, mailer, ledger, notifier });
  await acts.sendMessage(id);
  assert.equal(sent.length - before, 1);
});

test('a bot plugs in over MCP and sees only Hub tools', async () => {
  const { Client: McpClient } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
  process.env.HUB_BOT_KEYS = 'grokbot:bot-key-for-tests-0123456789';
  const c = new McpClient({ name: 'grokbot', version: '1' });
  await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { authorization: 'Bearer bot-key-for-tests-0123456789' } } }));
  const { tools } = await c.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ['live', 'new_lead', 'propose_idea', 'queue_email', 'relay_james', 'update_project', 'whats_waiting']);
  const r: any = await c.callTool({ name: 'queue_email', arguments: { record_id: 'its', from_desk: 'mo', to: ['rob@its.example'], subject: 'Via MCP', body: 'Hi Rob, all on track this week.', kind: 'weekly' } });
  const id = JSON.parse(r.content[0].text).id;
  await waitFor(async () => (await status(id)) === 'sent');
  const [m] = await q('SELECT created_by FROM messages WHERE id=$1', [id]);
  assert.equal(m.created_by, 'grokbot');
  await c.close();
});

test('dry run sends nothing and never shows as sent', async () => {
  const { createActivities } = await import('../src/activities.js');
  const { GmailMailer } = await import('../src/gmail.js');
  delete process.env.HUB_MAIL;
  const acts = createActivities({ brain, mailer: new GmailMailer(), ledger, notifier });
  const id = await acts.queueDraft({ recordId: 'its', fromDesk: 'mo', to: ['rob@its.example'], subject: 'Dry', body: 'Hi Rob, all fine.', kind: 'weekly' }, 'test');
  assert.equal((await acts.checkMessage(id)).outcome, 'approved');
  const r = await acts.sendMessage(id);
  assert.equal(r.dryRun, true);
  assert.equal(await status(id), 'dry_run');
});

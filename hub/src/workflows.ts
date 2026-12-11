// The fixed processes. Durable: they survive restarts, never forget where they
// were, and every step is in Temporal's history. No model decides the flow.

import {
  proxyActivities, defineSignal, defineQuery, setHandler, condition,
  startChild, ParentClosePolicy, workflowInfo, executeChild,
} from '@temporalio/workflow';
import type { Activities } from './activities.js';
import type { Duration } from '@temporalio/common';

const a = proxyActivities<Activities>({
  startToCloseTimeout: '2 minutes',
  retry: { initialInterval: '10s', backoffCoefficient: 2, maximumInterval: '10m', maximumAttempts: 20 },
});

export const decideSignal = defineSignal<[{ words: string; channel: string }]>('decide');
export const stateQuery = defineQuery<string>('state');

export interface EmailTiming { remindEvery: Duration; maxReminders: number }
const DEFAULT_TIMING: EmailTiming = { remindEvery: '2 hours', maxReminders: 6 };

/**
 * One customer email, start to finish.
 * Check -> (James's yes if on the sign-off list) -> send -> proof logged.
 */
export async function customerEmail(messageId: string, timing: EmailTiming = DEFAULT_TIMING): Promise<string> {
  let state = 'checking';
  setHandler(stateQuery, () => state);

  // Replies are queued and read only once the check has finished,
  // so a fast "yes" can never be overwritten by the checker.
  const inbox: { words: string; channel: string }[] = [];
  setHandler(decideSignal, (d) => { inbox.push(d); });
  let decision: 'yes' | 'no' | null = null;
  const readInbox = async () => {
    while (inbox.length && decision === null) {
      const d = inbox.shift()!;
      const v = await a.recordDecision(messageId, d.words, d.channel);
      if (v !== 'unclear') decision = v;
    }
  };

  const check = await a.checkMessage(messageId);
  if (check.outcome === 'blocked') {
    state = 'blocked';
    await a.tellJames(`Blocked, not sent (${messageId}): ${check.reasons.join(' ')}`);
    return state;
  }

  if (check.outcome === 'waiting_for_james') {
    state = 'waiting_for_james';
    await a.askJames(messageId, 'first');
    let reminders = 0;
    for (;;) {
      await readInbox();
      if (decision !== null) break;
      const got = await condition(() => inbox.length > 0, timing.remindEvery);
      if (got) continue;
      reminders += 1;
      if (reminders > timing.maxReminders) { state = 'expired'; return state; }
      await a.askJames(messageId, reminders >= 3 ? 'urgent' : 'reminder');
    }
    if (decision === 'no') { state = 'cancelled'; return state; }
  }

  state = 'sending';
  const sent = await a.sendMessage(messageId);
  state = sent.dryRun ? 'sent_dry_run' : 'sent';
  return state;
}

/** Hourly: anyone live or testing who hasn't heard from us in a week gets a note. */
export async function contactSweep(): Promise<number> {
  const due = await a.recordsDueForContact();
  let n = 0;
  for (const recordId of due) {
    const id = await a.draftWeeklyNote(recordId);
    if (!id) continue;
    await startChild(customerEmail, { args: [id], workflowId: `email-${id}`, parentClosePolicy: ParentClosePolicy.ABANDON });
    n += 1;
  }
  return n;
}

/** Weekdays 08:30: Ledger's money walk becomes invoices, reminders and chases. */
export async function moneyCycle(): Promise<number> {
  const walk = await a.moneyWalk();
  let n = 0;
  for (const action of walk.actions) {
    const id = await a.queueMoneyAction(action);
    if (!id) continue;
    await startChild(customerEmail, { args: [id], workflowId: `email-${id}`, parentClosePolicy: ParentClosePolicy.ABANDON });
    n += 1;
  }
  if (walk.blocked.length) await a.tellJames(`Penny can't move: ${walk.blocked.join('; ')}`);
  return n;
}

/** 09:00, 13:00, 16:30: one short message to James. */
export async function jamesUpdate(slot: string): Promise<string> {
  const text = await a.buildUpdate(slot);
  await a.tellJames(text);
  return text;
}

/** A new enquiry: record it, acknowledge it, brief James. */
export async function leadIntake(i: { name: string; company: string; email: string; source: string; note: string }): Promise<string> {
  const recordId = await a.createLead(i);
  const ackId = await a.queueAck(recordId);
  await startChild(customerEmail, { args: [ackId], workflowId: `email-${ackId}`, parentClosePolicy: ParentClosePolicy.ABANDON });
  await a.briefLead(recordId);
  return recordId;
}

export const ideaVerdictSignal = defineSignal<['keep' | 'kill']>('ideaVerdict');

/** An idea we try: runs to its end date, then James keeps or kills it. */
export async function ideaTrial(ideaId: number, runFor: Duration): Promise<string> {
  let verdict: 'keep' | 'kill' | null = null;
  setHandler(ideaVerdictSignal, (v) => { verdict = v; });
  await a.setIdeaStatus(ideaId, 'running');
  await condition(() => verdict !== null, runFor); // James can end it early
  if (verdict === null) {
    await a.ideaReview(ideaId);
    await condition(() => verdict !== null);
  }
  await a.setIdeaStatus(ideaId, verdict === 'keep' ? 'kept' : 'killed');
  return verdict!;
}

/** An email arrives: sort it, and start a lead if it's someone new asking about work. */
export async function inboundEmail(e: { from: string; name: string; subject: string; body: string }): Promise<string> {
  const r = await a.routeInbound(e);
  if (r.action === 'new_lead') {
    const domain = e.from.split('@')[1] ?? 'unknown';
    await executeChild(leadIntake, {
      args: [{ name: e.name, company: domain.split('.')[0], email: e.from, source: 'email', note: e.subject }],
      workflowId: `lead-${workflowInfo().workflowId}`,
    });
  }
  return r.action;
}


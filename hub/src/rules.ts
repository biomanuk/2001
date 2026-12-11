// Fixed rules. Code, not prompts: these never drift and cost no tokens.
// Workflow code imports this file, so it must stay pure (no I/O, no clock).

export type Desk = 'mo' | 'maddie' | 'penny' | 'james';
export type Stage = 'lead' | 'good_to_test' | 'tester' | 'live' | 'finished' | 'our_project' | 'closed';

export interface Draft {
  recordId: string;
  fromDesk: Desk;
  to: string[];
  cc?: string[];
  subject: string;
  body: string;
  kind: string; // weekly, milestone, reply, invoice, reminder, chase, ack, other
  firstContact?: boolean;
  attachments?: string[];
}

export interface RecordFacts {
  id: string;
  stage: Stage;
  peopleEmails: string[];
  sentBefore: boolean;
  /** Amounts James has signed off for this record, e.g. invoice schedule figures. */
  agreedAmounts: number[];
}

export interface CheckResult {
  blocked: string[];   // hard stops: never sent
  signoff: string[];   // needs James's yes
  unclear: boolean;    // rules can't tell: ask the brain
}

const ROUTINE_KINDS = new Set(['weekly', 'reply', 'ack', 'reminder', 'chase', 'invoice', 'milestone']);

const PRICE = /£\s?\d|\b\d[\d,]*(\.\d\d)?\s?(gbp|pounds)\b|\b\d+(\.\d)?k\b|\bpric(e|es|ing)\b|\bdiscount\b|\brate card\b|\b(our|your|the|a|new|revised|updated) quot(e|ation) (is|for|of|attached|comes)\b|\bcosts? (is|will be|would be)\b/i;
const SCOPE = /\bscope\b|\bcontract\b|\bterms\b|\bstatement of work\b|\bsow\b|\bchange request\b|\bout of scope\b/i;
const BAD_NEWS = /\bsorry\b|\bapolog|\bdelay(ed)?\b|\bslipp?(ed|ing)?\b|\bunfortunately\b|\bmistake\b|\bmissed\b|\bcan'?t (make|deliver)\b|\bbehind schedule\b/i;
const MEETING = /\bsite visit\b|\bnew meeting\b|\bbook (a|in) (call|meeting)\b|\bdemo\b/i;
const MONEY_ACTION = /\bhmrc\b|\bcompanies house\b|\bfiling\b|\brefund\b|\bpay(ment)? (to|out)\b|\btransfer\b/i;

function amountsIn(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/£\s?([\d,]+(?:\.\d{1,2})?)/g)) {
    out.push(Number(m[1].replace(/,/g, '')));
  }
  return out;
}

export function checkDraft(d: Draft, rec: RecordFacts): CheckResult {
  const blocked: string[] = [];
  const signoff: string[] = [];
  const text = `${d.subject}\n${d.body}`;
  const known = new Set(rec.peopleEmails.map((e) => e.toLowerCase()));

  // Hard stops.
  if (d.to.length === 0) blocked.push('No recipient.');
  for (const addr of [...d.to, ...(d.cc ?? [])]) {
    if (!known.has(addr.toLowerCase())) blocked.push(`${addr} is not on ${rec.id}'s record.`);
  }
  if (/^\s*(hi|hello|dear)\s+james\b/im.test(d.body)) blocked.push('Addressed to James, not the customer.');
  if (/\{\{|\[(name|todo|insert)[^\]]*\]|lorem ipsum/i.test(text)) blocked.push('Unfilled placeholder in the text.');
  if (rec.stage === 'closed') blocked.push('Record is closed.');
  if (d.fromDesk === 'penny' && !['invoice', 'reminder', 'chase'].includes(d.kind)) {
    blocked.push('Penny only sends invoices, reminders and chases.');
  }

  // Money figures must match what James signed off.
  if (['invoice', 'reminder', 'chase'].includes(d.kind)) {
    for (const a of amountsIn(text)) {
      if (!rec.agreedAmounts.some((x) => Math.abs(x - a) < 0.005)) {
        blocked.push(`£${a} is not an agreed amount on the record.`);
      }
    }
  }

  // Sign-off list.
  const moneyRoutine = ['invoice', 'reminder', 'chase'].includes(d.kind);
  if (!moneyRoutine && PRICE.test(text)) signoff.push('Mentions a price or quote.');
  if (SCOPE.test(text)) signoff.push('Touches scope, terms or contract.');
  if (BAD_NEWS.test(text)) signoff.push('Bad news, a delay or an apology.');
  if (d.firstContact || !rec.sentBefore) {
    if (d.kind !== 'ack') signoff.push('First contact with this customer.');
  }
  if (MEETING.test(text)) signoff.push('New meeting, demo or site visit.');
  if (MONEY_ACTION.test(text)) signoff.push('Money movement or a filing.');
  if (d.fromDesk === 'james') signoff.push('Sent in James\'s name.');
  if (!ROUTINE_KINDS.has(d.kind)) signoff.push(`Kind "${d.kind}" is not routine.`);

  const unclear = signoff.length === 0 && blocked.length === 0 && d.kind === 'milestone';
  return { blocked, signoff, unclear };
}

/** Plain-English approval. Yes counts wherever James says it. */
export function readApproval(words: string): 'yes' | 'no' | 'unclear' {
  const w = words.trim().toLowerCase();
  if (/^(no|nope|don'?t|do not|stop|hold|wait|not yet|cancel)\b/.test(w)) return 'no';
  if (/^(yes|yep|yeah|yup|ok|okay|go|send|send it|approved?|fine|do it|👍|✅)\b/.test(w) || w === '👍' || w === '✅') return 'yes';
  if (/\b(go ahead|send (it|them|now)|happy with (it|that)|looks good)\b/.test(w)) return 'yes';
  return 'unclear';
}

/** Days of silence before the record wakes its desk. */
export function silenceDays(stage: Stage): number | null {
  if (stage === 'live' || stage === 'tester') return 7;
  if (stage === 'lead' || stage === 'good_to_test') return 14;
  return null;
}

/** Desk that owns a record's routine contact. Leads go to Maddie, who nudges James. */
export function ownerDesk(stage: Stage): Desk {
  return stage === 'lead' || stage === 'good_to_test' ? 'maddie' : 'mo';
}

/** UK working-day shift: weekends move to the Friday before. Bank holidays passed in. */
export function previousWorkingDay(iso: string, bankHolidays: string[] = []): string {
  const d = new Date(`${iso}T12:00:00Z`);
  for (;;) {
    const day = d.getUTCDay();
    const s = d.toISOString().slice(0, 10);
    if (day !== 0 && day !== 6 && !bankHolidays.includes(s)) return s;
    d.setUTCDate(d.getUTCDate() - 1);
  }
}

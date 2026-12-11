// Fixed rules. Code, not prompts. Hard stops never ask a model.
export type Stage = 'lead' | 'good_to_test' | 'tester' | 'live' | 'finished' | 'our_project' | 'closed';
export interface Draft { recordId: string; fromDesk: string; to: string[]; subject: string; body: string; kind: string }
export interface Facts { stage: Stage; emails: string[]; sentBefore: boolean; agreed: number[] }

const PRICE = /£\s?\d|\b\d[\d,]*(\.\d\d)?\s?(gbp|pounds)\b|\b\d+(\.\d)?k\b|\bpric(e|es|ing)\b|\bdiscount\b|\brate card\b|\b(our|your|the|a|new|revised|updated) quot(e|ation) (is|for|of|attached|comes)\b|\bcosts? (is|will be|would be)\b/i;
const SCOPE = /\bscope\b|\bcontract\b|\bterms\b|\bstatement of work\b|\bsow\b|\bchange request\b/i;
const BAD = /\bsorry\b|\bapolog|\bdelay(ed)?\b|\bslipp?(ed|ing)?\b|\bunfortunately\b|\bmistake\b|\bmissed\b|\bbehind schedule\b/i;
const MEET = /\bsite visit\b|\bnew meeting\b|\bbook (a|in) (call|meeting)\b|\bdemo\b/i;
const MONEY = /\bhmrc\b|\bcompanies house\b|\bfiling\b|\brefund\b|\bpay(ment)? (to|out)\b|\btransfer\b/i;
export const MONEY_KINDS = ['invoice', 'reminder', 'chase'];
export const TWO_WAY = ['weekly', 'reply', 'ack', 'milestone', ...MONEY_KINDS];

export function amountsIn(t: string): number[] {
  return [...t.matchAll(/£\s?([\d,]+(?:\.\d{1,2})?)/g)].map((m) => Number(m[1].replace(/,/g, '')));
}

/** blocked: never sent. oneway: reasons this can't be undone, so James decides. */
export function check(d: Draft, f: Facts): { blocked: string[]; oneway: string[] } {
  const blocked: string[] = [], oneway: string[] = [];
  const text = `${d.subject}\n${d.body}`;
  const known = new Set(f.emails.map((e) => e.toLowerCase()));
  if (!d.to.length) blocked.push('No recipient.');
  for (const a of d.to) if (!known.has(a.toLowerCase())) blocked.push(`${a} is not on this record.`);
  if (/^\s*(hi|hello|dear)\s+james\b/im.test(d.body)) blocked.push('Addressed to James, not the customer.');
  if (/\{\{|\[(name|todo|insert)[^\]]*\]|lorem ipsum/i.test(text)) blocked.push('Unfilled placeholder.');
  if (f.stage === 'closed') blocked.push('Record is closed.');
  if (d.fromDesk === 'penny' && !MONEY_KINDS.includes(d.kind)) blocked.push('Penny only sends invoices, reminders and chases.');
  const money = MONEY_KINDS.includes(d.kind);
  if (money) for (const a of amountsIn(text)) if (!f.agreed.some((x) => Math.abs(x - a) < 0.005)) blocked.push(`£${a} is not an agreed amount.`);
  if (!money && PRICE.test(text)) oneway.push('price');
  if (SCOPE.test(text)) oneway.push('scope');
  if (BAD.test(text)) oneway.push('bad_news');
  if (!f.sentBefore && d.kind !== 'ack') oneway.push('first_contact');
  if (MEET.test(text)) oneway.push('meeting');
  if (MONEY.test(text)) oneway.push('money_move');
  if (d.fromDesk === 'james') oneway.push('first_contact');
  if (!TWO_WAY.includes(d.kind)) oneway.push(d.kind);
  return { blocked, oneway: [...new Set(oneway)] };
}

export function silenceDays(stage: Stage): number | null {
  if (stage === 'live' || stage === 'tester') return 7;
  if (stage === 'lead' || stage === 'good_to_test') return 14;
  return null;
}

/** London wall clock for schedules, whatever the server's zone. */
export function london(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false })
    .formatToParts(now).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24, minute: Number(p.minute), weekday: p.weekday as string };
}

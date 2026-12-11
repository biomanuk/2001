import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDraft, readApproval, previousWorkingDay, silenceDays, type Draft, type RecordFacts } from '../src/rules.js';

const rec: RecordFacts = { id: 'its', stage: 'live', peopleEmails: ['rob@its.example'], sentBefore: true, agreedAmounts: [1500] };
const base: Draft = { recordId: 'its', fromDesk: 'mo', to: ['rob@its.example'], subject: 'This week', body: 'Hi Rob,\n\nThe quote flow ran every day this week.\n\nMo', kind: 'weekly' };

test('routine weekly note goes without James', () => {
  const r = checkDraft({ ...base, body: 'Hi Rob,\n\nJenny is back on your inbox and ran every day.\n\nMo' }, rec);
  assert.deepEqual(r.blocked, []);
  assert.deepEqual(r.signoff, []);
});

test('a price needs James', () => {
  const r = checkDraft({ ...base, body: 'Hi Rob, the new module would be £2,400.' }, rec);
  assert.ok(r.signoff.some((s) => s.includes('price')));
});

test('talking about quotes is not a price; giving one is', () => {
  assert.deepEqual(checkDraft({ ...base, body: 'Hi Rob, the quote flow ran every day and Jenny sent 14 quotes.' }, rec).signoff, []);
  assert.ok(checkDraft({ ...base, body: 'Hi Rob, our revised quote is attached.' }, rec).signoff.length > 0);
  assert.ok(checkDraft({ ...base, body: 'Hi Rob, it would be 2.5k.' }, rec).signoff.length > 0);
});

test('bad news needs James', () => {
  assert.ok(checkDraft({ ...base, body: 'Hi Rob, sorry, the demo has slipped.' }, rec).signoff.length > 0);
});

test('first contact needs James, except the approved acknowledgement', () => {
  assert.ok(checkDraft(base, { ...rec, sentBefore: false }).signoff.some((s) => s.includes('First contact')));
  assert.deepEqual(checkDraft({ ...base, kind: 'ack', body: 'Thanks for getting in touch.' }, { ...rec, sentBefore: false }).signoff, []);
});

test('unknown recipient is blocked', () => {
  assert.ok(checkDraft({ ...base, to: ['stranger@else.example'] }, rec).blocked.length > 0);
});

test('an email to James is blocked', () => {
  assert.ok(checkDraft({ ...base, body: 'Hi James, here is the draft' }, rec).blocked.length > 0);
});

test('placeholders are blocked', () => {
  assert.ok(checkDraft({ ...base, body: 'Hi [NAME], all good.' }, rec).blocked.length > 0);
});

test('invoice amount must match what James agreed', () => {
  const inv: Draft = { ...base, fromDesk: 'penny', kind: 'invoice', body: 'Invoice attached. The total is £1,500.00.' };
  assert.deepEqual(checkDraft(inv, rec).blocked, []);
  assert.deepEqual(checkDraft(inv, rec).signoff, []);
  assert.ok(checkDraft({ ...inv, body: 'The total is £1,750.00.' }, rec).blocked.length > 0);
});

test('Penny cannot send anything but money emails', () => {
  assert.ok(checkDraft({ ...base, fromDesk: 'penny' }, rec).blocked.length > 0);
});

test('plain-English approvals', () => {
  for (const y of ['yes', 'Yes send it', 'ok', 'go', 'send them', 'Looks good, go ahead', '👍']) assert.equal(readApproval(y), 'yes', y);
  for (const n of ['no', 'hold it', 'not yet', "don't send"]) assert.equal(readApproval(n), 'no', n);
  assert.equal(readApproval('what is this?'), 'unclear');
});

test('weekend dates move to the Friday before; bank holidays too', () => {
  assert.equal(previousWorkingDay('2026-12-13'), '2026-12-11');
  assert.equal(previousWorkingDay('2026-12-28', ['2026-12-28', '2026-12-25']), '2026-12-24');
});

test('silence clocks', () => {
  assert.equal(silenceDays('live'), 7);
  assert.equal(silenceDays('lead'), 14);
  assert.equal(silenceDays('finished'), null);
});

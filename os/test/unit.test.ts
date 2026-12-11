import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, london, silenceDays } from '../src/rules.ts';
import { decide, learn, type Trust } from '../src/autonomy.ts';
import { rank } from '../src/rank.ts';
import { conf } from '../src/jev.ts';

const facts = { stage: 'live' as const, emails: ['rob@its.co.uk'], sentBefore: true, agreed: [1200] };
const draft = (o: Partial<Parameters<typeof check>[0]> = {}) => ({ recordId: 'its', fromDesk: 'mo', to: ['rob@its.co.uk'], subject: 'This week', body: 'Hi Rob, quick update on the quote chaser.', kind: 'weekly', ...o });

test('clean weekly note has no stops and no one-way reasons', () => {
  assert.deepEqual(check(draft(), facts), { blocked: [], oneway: [] });
});
test('hard stops: stranger, Hi James, placeholder, closed, Penny off-script, unagreed amount', () => {
  assert.ok(check(draft({ to: ['x@y.com'] }), facts).blocked.length);
  assert.ok(check(draft({ body: 'Hi James, here it is' }), facts).blocked.length);
  assert.ok(check(draft({ body: 'Hi {{name}}' }), facts).blocked.length);
  assert.ok(check(draft(), { ...facts, stage: 'closed' }).blocked.length);
  assert.ok(check(draft({ fromDesk: 'penny', kind: 'weekly' }), facts).blocked.length);
  assert.ok(check(draft({ fromDesk: 'penny', kind: 'chase', body: 'Invoice for £999 is due' }), facts).blocked.length);
  assert.equal(check(draft({ fromDesk: 'penny', kind: 'chase', body: 'Invoice for £1,200 is due' }), facts).blocked.length, 0);
});
test('one-way doors: price, bad news, first contact', () => {
  assert.ok(check(draft({ body: 'The price is £500' }), facts).oneway.includes('price'));
  assert.ok(check(draft({ body: 'Sorry, we are delayed' }), facts).oneway.includes('bad_news'));
  assert.ok(check(draft(), { ...facts, sentBefore: false }).oneway.includes('first_contact'));
  assert.ok(!check(draft({ kind: 'ack' }), { ...facts, sentBefore: false }).oneway.includes('first_contact'));
  assert.ok(!check(draft({ body: 'Our quote chaser is live' }), facts).oneway.includes('price'), '"quote" alone is not a price');
});

const t: Trust = { kind: 'weekly', door: 'two_way', level: 'ask', streak: 0, needed: 3, min_conf: 0.9, pinned: 0 };
test('autonomy: asks until earned, then sends; one-way never sends', () => {
  const base = { blocked: [], oneway: [], jevFlags: [] };
  assert.equal(decide({ ...base, trust: t, jevConfidence: 0.95 }).route, 'ask');
  assert.equal(decide({ ...base, trust: { ...t, level: 'auto' }, jevConfidence: 0.95 }).route, 'send');
  assert.equal(decide({ ...base, trust: { ...t, level: 'auto' }, jevConfidence: 0.5 }).route, 'ask');
  assert.equal(decide({ ...base, trust: { ...t, level: 'auto' }, jevConfidence: null }).route, 'ask');
  assert.equal(decide({ ...base, oneway: ['price'], trust: { ...t, level: 'auto' }, jevConfidence: 0.99 }).route, 'ask');
  assert.equal(decide({ ...base, jevFlags: ['bad news'], trust: { ...t, level: 'auto' }, jevConfidence: 0.99 }).route, 'ask');
  assert.equal(decide({ ...base, blocked: ['x'], trust: t, jevConfidence: 0.99 }).route, 'block');
});
test('autonomy: three clean GOs graduate; an edit or No resets', () => {
  let x = t;
  for (let i = 0; i < 3; i++) x = learn(x, 'go', false, 0.95);
  assert.equal(x.level, 'auto');
  assert.deepEqual([learn(x, 'go', true, 0.95).level, learn(x, 'go', true, 0.95).streak], ['ask', 0]);
  assert.equal(learn(x, 'no', false, 0.95).level, 'ask');
  assert.equal(learn(t, 'go', false, 0.5).streak, 0, 'low-confidence GO does not count');
  assert.equal(learn({ ...t, door: 'one_way' }, 'go', false, 0.99).level, 'ask');
});
test('rank puts the most cash at stake first', () => {
  const r = rank([
    { kind: 'ask', id: 'a', title: 'small', detail: '', value: 50, urgency: 2, href: '' },
    { kind: 'invoice', id: 'b', title: 'owed', detail: '', value: 1200, urgency: 4, href: '' },
    { kind: 'go', id: 'c', title: 'go', detail: '', value: 300, urgency: 3, href: '' },
  ]);
  assert.deepEqual(r.map((i) => i.id), ['b', 'c', 'a']);
});
test('Jev confidence: noul distance from 0.5; choice as reported', () => {
  assert.equal(conf({ type: 'noul', noul: 0.97 }).toFixed(2), '0.94');
  assert.equal(conf({ type: 'noul', noul: 0.5 }), 0);
  assert.equal(conf({ type: 'choice', choice: 'a', confidence: 0.8, probabilities: {} }), 0.8);
});
test('London clock and silence limits', () => {
  assert.deepEqual(london(new Date('2026-07-01T08:30:00Z')).hour, 9);
  assert.equal(london(new Date('2026-12-14T09:05:00Z')).weekday, 'Mon');
  assert.equal(silenceDays('live'), 7);
  assert.equal(silenceDays('our_project'), null);
});

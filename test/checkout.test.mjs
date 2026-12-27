// What comes back from Stripe's payment page (src/checkout.js). Run: npm test.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCheckout } from '../src/checkout.js';

const MINE = 'cs_test_mine';
const OTHER = 'cs_test_other';
const pending = (over = {}) => ({ front: { upper: 'a' }, size: 'M', credits: ['TEE-1'], at: Date.now(), opened: MINE, ...over });

// A visit to the game at `?query`, with this design waiting on the device.
function visit(query, waiting) {
  const kept = new Map(waiting ? [['tm.pending', JSON.stringify(waiting)]] : []);
  globalThis.location = new URL(`https://game.example.test/${query}`);
  globalThis.history = { state: null, replaceState() {} };
  const store = { get: (k) => kept.get(k) ?? null, set: (k, v) => kept.set(k, v) };
  const checkout = createCheckout({ store, server: 'https://shop.example.test/', open: true });
  return { checkout, waiting: () => JSON.parse(kept.get('tm.pending') || 'null') };
}

test('back from this design\'s own payment: the design, placed', () => {
  const v = visit(`?paid=${MINE}`, pending());
  const a = v.checkout.arrival();
  assert.deepEqual([a.kind, a.session, a.order.size], ['paid', MINE, 'M']);
  assert.equal(v.waiting().session, MINE);                // a reload asks again
  v.checkout.done(MINE);
  assert.equal(v.waiting(), null);
});

test('another payment\'s link: the design here isn\'t taken for it, and keeps waiting', () => {
  const v = visit(`?paid=${OTHER}`, pending());
  assert.deepEqual(v.checkout.arrival(), { kind: 'paid', order: null, session: OTHER });
  v.checkout.done(OTHER);
  assert.deepEqual([v.waiting().opened, v.waiting().session], [MINE, undefined]);
  // The next visit asks about its own payment.
  const next = visit('', v.waiting()).checkout.arrival();
  assert.deepEqual([next.kind, next.session], ['check', MINE]);
});

test('paid on a device that lost the design, and links that are no payment', () => {
  assert.deepEqual(visit(`?paid=${OTHER}`).checkout.arrival(), { kind: 'paid', order: null, session: OTHER });
  assert.equal(visit('?paid=nonsense').checkout.arrival(), null);
  assert.equal(visit('?unpaid=1', pending()).checkout.arrival().kind, 'unpaid');
});

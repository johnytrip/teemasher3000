// Checks the gift codes in src/gift.js. Run: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeCode, normalizeCode, giftLink, redeem, markSent, markUsed } from '../src/gift.js';

const memory = () => {
  const m = new Map();
  return { get: (k) => (m.has(k) ? m.get(k) : null), set: (k, v) => m.set(k, String(v)) };
};

test('new codes are valid and look like TEE-XXXXX', () => {
  for (let i = 0; i < 200; i++) {
    const c = makeCode();
    assert.match(c, /^TEE-[A-Z2-9]{5}$/);
    assert.equal(normalizeCode(c), c);
  }
});

test('typing is forgiving about case, spaces and dashes', () => {
  const c = makeCode();
  const body = c.slice(4);
  assert.equal(normalizeCode(body.toLowerCase()), c);
  assert.equal(normalizeCode(` tee ${body.slice(0, 2)}-${body.slice(2)} `), c);
});

test('a typo is caught', () => {
  const c = makeCode();
  const body = c.slice(4);
  const swapped = body[1] + body[0] + body.slice(2);
  if (swapped !== body) assert.equal(normalizeCode(swapped), null);
  const other = body.slice(0, 3) + (body[3] === 'A' ? 'B' : 'A') + body[4];
  assert.equal(normalizeCode(other), null);
  assert.equal(normalizeCode('TEE-0000O'), null);
});

test('the link carries the code and drops the rest of the address', () => {
  assert.equal(giftLink('TEE-ABCDE', 'https://x.test/app/?a=1#review'), 'https://x.test/app/?gift=TEE-ABCDE');
});

test('redeeming: any order, not your own, once', () => {
  const s = memory();
  const mine = makeCode();
  markSent(s, mine);
  assert.equal(redeem(mine, s), 'own');
  const gift = makeCode();
  assert.equal(redeem('nonsense', s), 'invalid');
  assert.equal(redeem(gift, s), 'ok');
  assert.equal(s.get('tm.gift'), gift);
  assert.equal(redeem(gift, s), 'ok');               // the same link opened again
  assert.equal(redeem(makeCode(), s), 'have');

  const used = memory();
  markUsed(used, gift);
  assert.equal(redeem(gift, used), 'used');

  const regular = memory();
  regular.set('tm.orders', '2');
  assert.equal(redeem(makeCode(), regular), 'ok');           // decision 83
});

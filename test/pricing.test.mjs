// Checks the order rules in src/pricing.js. Run: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quote, CREDIT_RULES } from '../src/pricing.js';

const bot = { id: 'robot', name: 'Bolt-Bot', artist: '@pixelhex' };
const fuzz = { id: 'monster', name: 'Fuzz', artist: '@ayame.draws' };
const set = { upper: bot, center: bot, bottom: bot };
const mixed = { upper: bot, center: fuzz, bottom: bot };

test('full three-part tee in the EU: €20 + 3×€5 + €5 shipping', () => {
  const q = quote({ parts: set, colour: 'Black', region: 'eu' });
  assert.equal(q.total, 4000);
  assert.equal(q.fullSet, true);
  assert.equal(q.creditsEarned, 2);
  assert.equal(q.artistTotal, 750);
});

test('outside the EU shipping is €10', () => {
  assert.equal(quote({ parts: mixed, colour: 'Olive', region: 'world' }).total, 4500);
});

test('mixed design earns one credit', () => {
  const q = quote({ parts: mixed, colour: 'Black' });
  assert.equal(q.fullSet, false);
  assert.equal(q.creditsEarned, 1);
});

test('at most 2 credits per order', () => {
  const q = quote({ parts: set, colour: 'Black', credits: 5 });
  assert.equal(q.creditsUsed, 2);
  assert.equal(q.total, 4000 - 1000);
  // free parts pay the artist half: 1 × €2.50 + 2 × €1.25
  assert.equal(q.artistTotal, 250 + 125 + 125);
});

test('at least one part is always paid', () => {
  assert.equal(quote({ parts: { upper: bot }, colour: 'Black', credits: 3 }).creditsUsed, 0);
  assert.equal(quote({ parts: { upper: bot, bottom: fuzz }, colour: 'Black', credits: 3 }).creditsUsed, 1);
});

test('empty slots cost nothing', () => {
  assert.equal(quote({ parts: {}, colour: 'Cream' }).total, 2500);
});

test('launch phase: a credit order still earns; later phase: it earns nothing', () => {
  assert.equal(quote({ parts: set, colour: 'Black', credits: 2 }).creditsEarned, 2);
  CREDIT_RULES.phase = 'later';
  try {
    assert.equal(quote({ parts: set, colour: 'Black', credits: 2 }).creditsEarned, 0);
    assert.equal(quote({ parts: set, colour: 'Black', credits: 0 }).creditsEarned, 2);
  } finally {
    CREDIT_RULES.phase = 'launch';
  }
});

test('outside the EU: one t-shirt per order', () => {
  assert.equal(quote({ parts: set, colour: 'Black', region: 'world', shirts: 2 }).ok, false);
  assert.equal(quote({ parts: set, colour: 'Black', region: 'eu', shirts: 2 }).ok, true);
});

test('a gift makes one part free, before credits', () => {
  const q = quote({ parts: set, colour: 'Black', gift: true, credits: 5 });
  assert.equal(q.giftUsed, true);
  assert.equal(q.creditsUsed, 1);                  // 2 free parts at most
  assert.equal(q.total, 4000 - 1000);
  assert.deepEqual(q.lines.filter((l) => l.free).map((l) => l.part), ['center', 'bottom']);
});

test('a gift waits when the order has only one part', () => {
  const q = quote({ parts: { center: fuzz }, colour: 'Black', gift: true });
  assert.equal(q.giftUsed, false);
  assert.equal(q.total, 2000 + 500 + 500);
});

test('later phase: an order with a gift earns nothing', () => {
  const was = CREDIT_RULES.phase;
  CREDIT_RULES.phase = 'later';
  try {
    assert.equal(quote({ parts: set, colour: 'Black', gift: true }).creditsEarned, 0);
  } finally {
    CREDIT_RULES.phase = was;
  }
});

test('a back adds €5 per piece: front + back set is €50 + shipping', () => {
  const q = quote({ parts: set, back: set, colour: 'Black' });
  assert.equal(q.total, 5500);
  assert.equal(q.hasBack, true);
  assert.equal(q.lines.filter((l) => l.kind === 'part' && l.side === 'back').length, 3);
  assert.equal(q.artistTotal, 1500);
});

test('one full-set bonus per order, even with two full sides', () => {
  assert.equal(quote({ parts: set, back: set, colour: 'Black' }).creditsEarned, 2);
  assert.deepEqual(quote({ parts: set, back: set, colour: 'Black' }).fullSides, ['front', 'back']);
});

test('a full back alone earns the bonus', () => {
  const q = quote({ parts: mixed, back: set, colour: 'Black' });
  assert.equal(q.fullSet, true);
  assert.equal(q.creditsEarned, 2);
});

test('credits cover back pieces first, still at most 2', () => {
  const q = quote({ parts: set, back: mixed, colour: 'Black', credits: 5 });
  const free = q.lines.filter((l) => l.free);
  assert.equal(free.length, 2);
  assert.ok(free.every((l) => l.side === 'back'));
  assert.equal(q.total, 5500 - 1000);
});

test('a gift and a credit together on a front + back tee', () => {
  const q = quote({ parts: set, back: set, colour: 'Black', credits: 3, gift: true });
  assert.equal(q.giftUsed, true);
  assert.equal(q.creditsUsed, 1);
  assert.equal(q.total, 4500);
});

// Designs from the list (step 17a) name their parts.
const duo = { id: 'duo', name: 'Duo', artist: null, parts: ['upper', 'bottom'] };
const solo = { id: 'solo', name: 'Solo', artist: null, parts: ['center'] };

test('a two-part design worn whole is a full set: the bonus credit', () => {
  const q = quote({ parts: { upper: duo, center: null, bottom: duo }, colour: 'Black' });
  assert.equal(q.fullSet, true);
  assert.equal(q.creditsEarned, 2);
  assert.equal(q.total, 2000 + 1000 + 500);
});

test('a one-part design alone is a full set; with another piece it is not', () => {
  assert.equal(quote({ parts: { center: solo }, colour: 'Black' }).fullSet, true);
  assert.equal(quote({ parts: { upper: duo, center: solo, bottom: duo }, colour: 'Black' }).fullSet, false);
});

test('a back costs €5 a piece: two pieces, €10', () => {
  const q = quote({ parts: set, back: { upper: duo, center: null, bottom: duo }, colour: 'Black' });
  assert.equal(q.total, 4000 + 1000);
});

test('a tee keeps at least one piece, and so does a back', () => {
  const none = { upper: null, center: null, bottom: null };
  const front = quote({ parts: none, colour: 'Black' });
  assert.equal(front.ok, false);
  assert.deepEqual(front.problems, ['Pick at least one piece for the front.']);
  const back = quote({ parts: set, back: none, colour: 'Black' });
  assert.equal(back.ok, false);
  assert.deepEqual(back.problems, ['Pick at least one piece for the back, or remove it.']);
  assert.equal(quote({ parts: { center: solo }, colour: 'Black' }).ok, true);
});

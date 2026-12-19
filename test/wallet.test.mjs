// Checks the buyer's wallet (src/wallet.js): in the real shop, against the
// shop's server's own logic (server/main.js, with a pretend Stripe and a
// database of its own, test/fake-shop.mjs); and the prototype's. Run: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWallet, dayOf } from '../src/wallet.js';
import { quote } from '../src/pricing.js';
import { makeCode } from '../src/codes.js';
import { handle } from '../server/main.js';
import { fakeEnv, order, SITE } from './fake-shop.mjs';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { get: (k) => (m.has(k) ? m.get(k) : null), set: (k, v) => m.set(k, String(v)), m };
};
// The page's side of the shop (checkout.js), straight to the server's logic.
function shopOf(f) {
  const call = async (req) => {
    const out = await handle(JSON.stringify(req), f.env);
    if (out.error) throw Object.assign(new Error(out.error), out.codes ? { codes: out.codes } : {});
    return out;
  };
  return { test: true, call, codes: (codes) => call({ do: 'codes', codes }), gift: (code) => call({ do: 'gift', code }) };
}
// An order paid with what the wallet offers for it: { order, codes, spent }.
async function buy(f, shop, w, over = {}) {
  const q = quote({ parts: { upper: { id: 'a' }, center: { id: 'b' }, bottom: { id: 'c' } }, colour: 'Black', credits: w.credits(), gift: w.hasGift() });
  const use = w.forOrder(q);
  const { id } = await shop.call({ do: 'checkout', order: order({ ...over, ...use }), back: SITE });
  f.stripe.pay(id);
  const r = await shop.call({ do: 'paid', session: id });
  const spent = [...use.credits, ...(use.gift ? [use.gift] : [])];
  w.placed({ earned: r.codes, spent });
  return { ...r, spent, q };
}

test('a credit, given and back: two phones and the shop', async () => {
  const f = fakeEnv();
  const shop = shopOf(f);
  const mine = memory();
  const me = createWallet({ store: mine, shop });
  assert.equal(me.real, true);
  await buy(f, shop, me);
  assert.deepEqual([me.credits(), me.lent(), me.hasGift()], [1, 0, false]);
  const [credit] = me.codes();

  // Given to a friend: lent, with a link that opens the test shop.
  const g = await me.give(credit);
  assert.deepEqual([me.credits(), me.lent()], [0, 1]);
  assert.equal(g.until, '2027-02-14T08:00:01Z');
  assert.equal(dayOf(g.until), '14 February');
  const link = me.giftLink(g.code, 'https://x.test/app/?a=1');
  assert.equal(link, `https://x.test/app/?code=${g.code}&shop=test`);
  assert.deepEqual(await me.take(g.code), { ok: false, text: 'That\'s your own gift. Send the link to a friend.' });

  // The friend opens it: a gift waiting, and it goes into their next order.
  const friend = createWallet({ store: memory(), shop });
  assert.deepEqual(await friend.take(new URL(link).searchParams.get('code')), {
    ok: true, text: 'A friend gave you a free piece. It comes off your next tee, if you order by 14 February.',
  });
  assert.equal(friend.hasGift(), true);
  const theirs = await buy(f, shop, friend);
  assert.deepEqual(theirs.spent, [g.code]);
  assert.equal(f.stripe.sessions.get(f.rows.at(-1).session).amount_total, 3500);
  assert.deepEqual([friend.hasGift(), friend.credits()], [false, 1]);

  // Back on the first phone: the credit is back, and it says so once.
  assert.deepEqual(await me.refresh(), ['Your friend used your gift: your credit is back.']);
  assert.deepEqual(await me.refresh(), []);
  assert.deepEqual([me.credits(), me.lent()], [1, 0]);
  // Kept on the phone, as it was.
  assert.deepEqual(createWallet({ store: mine, shop }).codes(), [credit]);

  // A gift not used: after 30 days, the credit is back too.
  const g2 = await me.give(credit);
  f.stripe.tick(31 * 86400);
  assert.deepEqual(await me.refresh(), ['Your gift wasn\'t used within 30 days: your credit is back.']);
  const late = createWallet({ store: memory(), shop });
  assert.deepEqual(await late.take(g2.code), { ok: false, text: 'This gift has expired. You can still order without it.' });
});

test('codes typed or linked: what the buyer is told', async () => {
  const f = fakeEnv();
  const shop = shopOf(f);
  const a = createWallet({ store: memory(), shop });
  await buy(f, shop, a, { front: { upper: 'find-out', center: 'find-out', bottom: 'find-out' } });   // two credits
  const two = a.codes();
  // Moved to another phone with the save link: both come along.
  const link = a.link('https://x.test/app/');
  assert.equal(link, `https://x.test/app/?code=${two.join(',')}&shop=test`);
  const b = createWallet({ store: memory(), shop });
  assert.deepEqual(await b.take(new URL(link).searchParams.get('code')), { ok: true, text: '2 credits added: up to 2 pieces of your next tee are free.' });
  assert.deepEqual(await b.take(two[0]), { ok: false, text: 'You have this credit already.' });
  // Used on that phone: the first one finds out when it orders, or asks.
  await buy(f, shop, b);
  assert.equal(b.credits(), 1);                                       // two used, one earned
  await assert.rejects(buy(f, shop, a), (err) => {
    assert.equal(err.message, 'This credit has already been used.');
    assert.deepEqual(Object.keys(err.codes), two);                    // both, at once
    assert.deepEqual(a.apply(err.codes), []);
    return true;
  });
  assert.equal(a.credits(), 0);
  assert.deepEqual(await a.refresh(), []);
  // The rest.
  const c = createWallet({ store: memory(), shop });
  assert.deepEqual(await c.take('TEE-12345'), { ok: false, text: 'That code doesn\'t look right. Check it and try again.' });
  assert.deepEqual(await c.take(two[0]), { ok: false, text: 'This code has already been used. Check it, or order without it.' });
  assert.deepEqual(await c.take(makeCode()), { ok: false, text: 'The shop doesn\'t know this code. Check it and try again.' });
  const [mine] = b.codes();
  const g1 = await b.give(mine);
  const { codes: [other] } = await buy(f, shop, createWallet({ store: memory(), shop }));
  const g2 = await shop.gift(other);
  assert.equal((await c.take(g1.code)).ok, true);
  assert.deepEqual(await c.take(g2.gift), { ok: false, text: 'You already have a gift waiting. It comes off your next tee.' });
  // The shop can't be reached: said, and nothing changes.
  const down = createWallet({ store: memory(), shop: { ...shop, codes: async () => { throw new Error('The shop couldn\'t be reached. Check the connection and try again.'); } } });
  assert.deepEqual(await down.take(g2.gift), { ok: false, text: 'The shop couldn\'t be reached. Check the connection and try again.' });
  assert.equal(down.hasGift(), false);
});

test('a wallet that won\'t read starts empty', () => {
  for (const bad of ['{', '"x"', '{"credits":[{"code":1},{"code":"TEE-A","state":"odd"}],"gift":{"x":1}}']) {
    const w = createWallet({ store: memory({ 'tm.wallet': bad }), shop: shopOf(fakeEnv()) });
    assert.deepEqual([w.credits(), w.lent(), w.hasGift(), w.codes()], [0, 0, false, []]);
  }
});

test('the prototype\'s pretend order: a count, and gifts by shape', async () => {
  const s = memory({ 'tm.credits': '1' });
  const w = createWallet({ store: s });
  assert.equal(w.real, false);
  const q = quote({ parts: { upper: { id: 'a' }, center: { id: 'b' }, bottom: { id: 'c' } }, colour: 'Black', credits: 1, gift: false });
  w.placed({ q });
  assert.equal(w.credits(), 1);                          // one used, one earned
  const g = await w.give();
  assert.equal(w.credits(), 0);
  assert.equal(w.giftLink(g.code, 'https://x.test/app/'), `https://x.test/app/?gift=${g.code}`);
  const friend = createWallet({ store: memory() });
  assert.deepEqual(await friend.take(g.code), { ok: true, text: 'A friend gave you a free piece. It comes off your next tee.' });
  assert.equal(friend.hasGift(), true);
  assert.deepEqual([w.codes(), w.link('https://x.test/'), await w.refresh()], [[], null, []]);
});

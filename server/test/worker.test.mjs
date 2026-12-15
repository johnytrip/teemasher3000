// The shop's server as Cloudflare would run it: the bundle a deploy uploads,
// in workerd (through Miniflare, server/test/local.mjs), with its own
// database and a pretend Stripe. Run: npm test (in server/), or
// npm run test:server at the top.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { startShop, bundle } from './local.mjs';
import { fakeStripe, order, SITE, TODAY } from '../../test/fake-shop.mjs';
import { sessionParams, checkOrder, COLUMNS, PER_RUN } from '../main.js';

const ORIGIN = new URL(SITE).origin;
const shops = [];
after(() => Promise.all(shops.map((s) => s.dispose())));
async function start(o = {}) {
  const stripe = o.stripe ?? fakeStripe();
  const shop = await startShop({ ...o, stripe });
  shops.push(shop);
  return { shop, stripe };
}

const post = (shop, req, origin = ORIGIN) => shop.fetch('/', {
  method: 'POST',
  headers: { 'Content-Type': 'text/plain;charset=UTF-8', ...(origin ? { Origin: origin } : {}) },
  body: typeof req === 'string' ? req : JSON.stringify(req),
});
const ask = async (shop, req) => (await post(shop, req)).json();
const checkoutReq = (over) => ({ do: 'checkout', order: order(over), back: SITE });
const rows = async (shop) => (await shop.db.prepare('SELECT * FROM orders ORDER BY number').all()).results;

test('what a deploy uploads, and its settings', () => {
  const b = bundle();
  assert.match(readFileSync(b.script, 'utf8'), /payment_intent_data/);
  assert.deepEqual([b.date, b.crons, b.sites, b.binding], ['2026-12-01', ['*/10 * * * *'], SITE, 'DB']);
});

test('no key yet: it says so, and an order gets a plain no', async () => {
  const { shop } = await start({ key: '' });
  const res = await shop.fetch('/');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { shop: 'TeeMasher 3000', stripe: 'no key yet' });
  assert.deepEqual(await ask(shop, checkoutReq()), { error: 'The shop had a problem. Nothing was charged. Try again in a minute.' });
  assert.equal((await shop.scheduled()).outcome, 'ok');
  assert.deepEqual(shop.out.filter((u) => u.includes('stripe.com')), []);
});

test('a key Stripe refuses: it says so', async () => {
  const { shop } = await start({ key: 'sk_test_wrong' });
  assert.equal((await (await shop.fetch('/')).json()).stripe, 'test key, but Stripe refused it (401)');
});

test('only the game\'s own pages get an answer', async () => {
  const { shop } = await start();
  const pre = await shop.fetch('/', { method: 'OPTIONS', headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'POST' } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), ORIGIN);
  const other = await shop.fetch('/', { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' } });
  assert.equal(other.status, 403);
  assert.equal(other.headers.get('access-control-allow-origin'), null);
  for (const origin of ['https://evil.example', 'https://johnytrip.github.io.evil.example', null]) {
    const r = await post(shop, checkoutReq(), origin);
    assert.equal(r.status, 403, String(origin));
    assert.equal(r.headers.get('access-control-allow-origin'), null);
    assert.deepEqual(await r.json(), { error: 'This page can\'t order from this shop.' });
  }
  assert.equal((await shop.fetch('/elsewhere')).status, 404);
  assert.equal((await shop.fetch('/', { method: 'PUT', body: 'x' })).status, 405);
  assert.equal((await post(shop, 'x'.repeat(30000))).status, 413);
  assert.deepEqual(shop.out, []);                         // none of it went further
});

test('an order, paid: numbered once, in the database and on Stripe\'s payment', async () => {
  const { shop, stripe } = await start();
  const res = await post(shop, checkoutReq({ credits: 2, gift: true }));
  assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN);
  const { url, id } = await res.json();
  assert.match(url, /^https:\/\/checkout\.stripe\.com\//);
  // The form Stripe got reads back as what sessionParams made.
  const want = JSON.parse(JSON.stringify(sessionParams(checkOrder(order({ credits: 2, gift: true }), TODAY), SITE),
    (k, v) => (v === null ? undefined : typeof v === 'number' ? String(v) : v)));
  assert.deepEqual(stripe.calls.at(-1).params, want);
  assert.equal(stripe.sessions.get(id).amount_total, 3000);

  assert.deepEqual(await ask(shop, { do: 'paid', session: id }), { paid: false, status: 'open' });
  stripe.pay(id);
  assert.deepEqual(await ask(shop, { do: 'paid', session: id }), { paid: true, order: 'TM-0001' });
  assert.deepEqual(await ask(shop, { do: 'paid', session: id }), { paid: true, order: 'TM-0001' });
  const [r, ...others] = await rows(shop);
  assert.equal(others.length, 0);
  assert.deepEqual(Object.keys(r), ['number', ...COLUMNS, 'marked']);
  assert.deepEqual(
    [r.number, r.session, r.status, r.size, r.colour, r.front_upper, r.front_bottom, r.back_upper, r.shipping, r.total, r.credits, r.mode, r.marked],
    [1, id, 'To print', 'M', 'Black', "Keep Trashin'", 'Play Stupid', '', 'EU', '€30', '1 credit, a gift', 'test', 1],
  );
  assert.match(r.paid, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  const pi = stripe.intentOf(id);
  assert.equal(pi.description, "TM-0001 · M · Black · Front: Keep Trashin' / Fuck Around / Play Stupid · Back: none");
  assert.equal(pi.metadata.order, 'TM-0001');
  assert.ok(shop.out.every((u) => !u.includes('sk_')), 'the key never travels in an address');
});

test('many at once: one number for each payment', async () => {
  const { shop, stripe } = await start();
  const ids = [];
  for (let i = 0; i < 6; i++) ids.push((await ask(shop, checkoutReq())).id);
  ids.forEach((id) => stripe.pay(id));
  const asks = ids.flatMap((id) => [0, 1, 2].map(() => ask(shop, { do: 'paid', session: id }).then((a) => [id, a])));
  const numbers = new Map();
  for (const [id, a] of await Promise.all(asks)) {
    assert.equal(a.paid, true);
    numbers.set(id, new Set([...(numbers.get(id) ?? []), a.order]));
  }
  assert.ok([...numbers.values()].every((s) => s.size === 1));
  assert.deepEqual([...numbers.values()].map((s) => [...s][0]).sort(), ['TM-0001', 'TM-0002', 'TM-0003', 'TM-0004', 'TM-0005', 'TM-0006']);
  assert.equal((await rows(shop)).length, 6);
});

test('the 10-minute check: missed orders, and numbers Stripe didn\'t take', async () => {
  const { shop, stripe } = await start();
  const a = (await ask(shop, checkoutReq())).id;
  const b = (await ask(shop, checkoutReq({ size: 'L' }))).id;
  stripe.pay(a);
  stripe.pay(b);
  stripe.refuse = (method, path) => path.startsWith('/v1/payment_intents');
  assert.equal((await shop.scheduled()).outcome, 'ok');
  assert.deepEqual((await rows(shop)).map((r) => [r.size, r.marked]), [['L', 0], ['M', 0]]);   // newest first
  stripe.refuse = null;
  await shop.scheduled();
  assert.deepEqual((await rows(shop)).map((r) => [r.size, r.marked]), [['L', 1], ['M', 1]]);
  assert.match(stripe.intentOf(b).description, /^TM-0001 · L · Black · /);
  assert.match(stripe.intentOf(a).description, /^TM-0002 · M · Black · /);
  // More than a run's worth: PER_RUN now, the rest next time.
  const more = [];
  for (let i = 0; i < PER_RUN + 2; i++) more.push((await ask(shop, checkoutReq())).id);
  more.forEach((id) => stripe.pay(id));
  await shop.scheduled();
  assert.equal((await rows(shop)).length, 2 + PER_RUN);
  await shop.scheduled();
  const all = await rows(shop);
  assert.equal(all.length, 4 + PER_RUN);
  assert.ok(all.every((r) => r.marked === 1));
  assert.ok(shop.out.every((u) => !u.includes('sk_')));
});

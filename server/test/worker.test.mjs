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
import { readCode } from '../../src/codes.js';

const ORIGIN = new URL(SITE).origin;
const shops = [];
after(() => Promise.all(shops.map((s) => s.dispose())));
// The server goes by the computer's clock here, and so does this Stripe.
async function start(o = {}) {
  const stripe = o.stripe ?? fakeStripe({ clock: Math.floor(Date.now() / 1000) });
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
const codeRows = async (shop) => (await shop.db.prepare('SELECT * FROM codes ORDER BY rowid').all()).results;
// An order, paid: its payment, number and the credits it earned.
async function buy(shop, stripe, over = {}) {
  const r = await ask(shop, checkoutReq(over));
  assert.ok(r.id, r.error);
  stripe.pay(r.id);
  return { id: r.id, ...(await ask(shop, { do: 'paid', session: r.id })) };
}

test('what a deploy uploads, and its settings', () => {
  const b = bundle();
  assert.match(readFileSync(b.script, 'utf8'), /payment_intent_data/);
  assert.deepEqual([b.date, b.crons, b.sites, b.binding], ['2026-12-01', ['*/10 * * * *'], SITE, 'DB']);
});

test('no key yet: it says so, and an order gets a plain no', async () => {
  const { shop } = await start({ key: '' });
  const res = await shop.fetch('/');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { shop: 'TeeMasher 3000', stripe: 'no key yet', seller: 'not set yet: name, address, business ID, email, phone, VAT note' });
  assert.deepEqual(await ask(shop, { do: 'seller' }), { seller: {} });
  assert.deepEqual(await ask(shop, checkoutReq()), { error: 'The shop had a problem. Nothing was charged. Try again in a minute.' });
  assert.equal((await shop.scheduled()).outcome, 'ok');
  assert.deepEqual(shop.out.filter((u) => u.includes('stripe.com')), []);
});

test('the seller\'s details: set like the key, read by the terms page', async () => {
  const settings = {
    SELLER_NAME: 'Example Prints', SELLER_ADDRESS: '1 Example Street, Example Town', SELLER_ID: 'Reg. no. 1',
    SELLER_EMAIL: 'shop@example.test', SELLER_PHONE: '+00 1', SELLER_VAT_NOTE: 'Not a VAT payer.',
  };
  const { shop } = await start({ settings });
  assert.deepEqual(await (await shop.fetch('/')).json(), { shop: 'TeeMasher 3000', stripe: 'test mode, the key works', seller: 'all set' });
  assert.deepEqual(await ask(shop, { do: 'seller' }), {
    seller: { name: 'Example Prints', address: '1 Example Street, Example Town', id: 'Reg. no. 1', email: 'shop@example.test', phone: '+00 1', note: 'Not a VAT payer.' },
  });
  // Another site's page gets no readable answer, as for an order.
  assert.equal((await post(shop, { do: 'seller' }, 'https://elsewhere.example.test')).status, 403);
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

test('a request that is too big is dropped, also when it doesn\'t say its size', async () => {
  const { shop } = await start();
  let sent = 0;
  const body = new ReadableStream({
    pull(c) {
      if (sent++ > 40) c.close();
      else c.enqueue(new TextEncoder().encode('x'.repeat(1000)));
    },
  });
  const r = await shop.fetch('/', { method: 'POST', headers: { Origin: ORIGIN }, body, duplex: 'half' });
  assert.equal(r.status, 413);
  // Letters split between two pieces still read right.
  const bytes = new TextEncoder().encode(JSON.stringify({ do: 'codes', codes: ['é'] }));
  const cut = bytes.indexOf(0xc3) + 1;
  const parts = [bytes.slice(0, cut), bytes.slice(cut)];
  const ok = await shop.fetch('/', {
    method: 'POST', headers: { Origin: ORIGIN }, duplex: 'half',
    body: new ReadableStream({ pull(c) { if (parts.length) c.enqueue(parts.shift()); else c.close(); } }),
  });
  assert.deepEqual(await ok.json(), { codes: {} });
});

test('too many requests from one address: told to wait, the others go on', async () => {
  const { shop, stripe } = await start();
  const { limits } = bundle();
  assert.deepEqual(limits.map((l) => l.name), ['LIMIT', 'LIMIT_PAY']);
  const from = (ip, req) => shop.fetch('/', { method: 'POST', headers: { Origin: ORIGIN, 'CF-Connecting-IP': ip }, body: JSON.stringify(req) });
  const most = limits[1].simple.limit;
  const tries = [];
  for (let i = 0; i < most * 2 + 1; i++) tries.push((await from('192.0.2.1', checkoutReq())).status);
  // (A minute may turn over on the way, which starts the count again.)
  assert.ok(tries.includes(429), tries.join());
  assert.ok(tries.slice(0, most).every((s) => s === 200), tries.join());
  assert.ok(stripe.sessions.size < tries.length);
  const no = await from('192.0.2.1', checkoutReq());
  if (no.status === 429) {
    assert.equal(no.headers.get('access-control-allow-origin'), ORIGIN);          // the page can read why
    assert.match((await no.json()).error, /Wait a minute/);
  }
  assert.equal((await from('192.0.2.1', { do: 'seller' })).status, 200);          // the rest still answers
  assert.equal((await from('192.0.2.2', checkoutReq())).status, 200);             // and other buyers order
});

test('the status page asks Stripe once a minute at most', async () => {
  const { shop } = await start();
  for (let i = 0; i < 5; i++) assert.equal((await (await shop.fetch('/')).json()).stripe, 'test mode, the key works');
  assert.equal(shop.out.filter((u) => u.includes('stripe.com')).length, 1);
});

test('an order, paid: numbered once, in the database and on Stripe\'s payment', async () => {
  const { shop, stripe } = await start();
  const res = await post(shop, checkoutReq());
  assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN);
  const { url, id } = await res.json();
  assert.match(url, /^https:\/\/checkout\.stripe\.com\//);
  // The form Stripe got reads back as what sessionParams made.
  const want = JSON.parse(JSON.stringify(sessionParams(checkOrder(order(), TODAY), SITE),
    (k, v) => (v === null ? undefined : typeof v === 'number' ? String(v) : v)));
  assert.deepEqual(stripe.calls.at(-1).params, want);
  assert.equal(stripe.sessions.get(id).amount_total, 4000);

  assert.deepEqual(await ask(shop, { do: 'paid', session: id }), { paid: false, status: 'open' });
  stripe.pay(id);
  const first = await ask(shop, { do: 'paid', session: id });
  assert.deepEqual([first.paid, first.order, first.codes.length], [true, 'TM-0001', 1]);
  assert.equal(readCode(first.codes[0]), first.codes[0]);
  assert.deepEqual(await ask(shop, { do: 'paid', session: id }), first);
  const [r, ...others] = await rows(shop);
  assert.equal(others.length, 0);
  assert.deepEqual(Object.keys(r), ['number', ...COLUMNS, 'marked']);
  assert.deepEqual(
    [r.number, r.session, r.status, r.size, r.colour, r.front_upper, r.front_bottom, r.back_upper, r.shipping, r.total, r.credits, r.mode, r.marked],
    [1, id, 'To print', 'M', 'Black', "Keep Trashin'", 'Play Stupid', '', 'EU', '€40', '', 'test', 1],
  );
  assert.deepEqual((await codeRows(shop)).map((c) => [c.code, c.kind, c.mode, c.earned_by, c.nth, c.used_by]), [[first.codes[0], 'credit', 'test', 1, 1, null]]);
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
  const codes = new Map();
  for (const [id, a] of await Promise.all(asks)) {
    assert.equal(a.paid, true);
    numbers.set(id, new Set([...(numbers.get(id) ?? []), a.order]));
    codes.set(id, new Set([...(codes.get(id) ?? []), a.codes.join()]));
  }
  assert.ok([...numbers.values()].every((s) => s.size === 1));
  assert.ok([...codes.values()].every((s) => s.size === 1));       // and the same credit each time
  assert.equal((await codeRows(shop)).length, 6);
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

test('codes: earned, given, used once, in one payment at a time', async () => {
  const { shop, stripe } = await start();
  const full = { front: { upper: 'find-out', center: 'find-out', bottom: 'find-out' } };
  const { codes: [c1, c2] } = await buy(shop, stripe, full);            // a full set: two credits
  // Two taps at once on "Gift to a friend": one gift.
  const [g, again] = await Promise.all([ask(shop, { do: 'gift', code: c1 }), ask(shop, { do: 'gift', code: c1 })]);
  assert.deepEqual(again, g);
  assert.equal(readCode(g.gift), g.gift);
  assert.equal(Date.parse(g.until) - Date.now() > 29.9 * 86400e3, true);
  // The friend uses it: a free piece; the payment page closes by the gift's end.
  const friend = await buy(shop, stripe, { gift: g.gift });
  assert.equal(stripe.sessions.get(friend.id).amount_total, 3500);
  assert.ok(stripe.sessions.get(friend.id).expires_at <= Date.parse(g.until) / 1000);
  const now = await ask(shop, { do: 'codes', codes: [c1, c2, g.gift, ...friend.codes] });
  assert.deepEqual(now.codes, {
    [c1]: { kind: 'credit', state: 'open', back: 'used' },
    [c2]: { kind: 'credit', state: 'open' },
    [g.gift]: { kind: 'gift', state: 'used' },
    [friend.codes[0]]: { kind: 'credit', state: 'open' },
  });
  // Two phones with the same credit hold to pay at once: one payment page stays open with it.
  const tries = await Promise.all([ask(shop, checkoutReq({ credits: [c2] })), ask(shop, checkoutReq({ credits: [c2], size: 'L' }))]);
  const open = tries.filter((t) => t.id && stripe.sessions.get(t.id).status === 'open');
  assert.equal(open.length, 1, JSON.stringify(tries));
  const held = (await codeRows(shop)).find((r) => r.code === c2);
  assert.equal(held.held_by, open[0].id);
  for (const t of tries) if (!t.id) assert.match(t.error, /another payment/);
  stripe.pay(open[0].id);
  // Paid: used up, and it says so.
  assert.deepEqual(await ask(shop, checkoutReq({ credits: [c2] })), { error: 'This credit has already been used.', codes: { [c2]: { kind: 'credit', state: 'used' } } });
  const rec = (await rows(shop)).at(-1);
  assert.deepEqual([rec.number, rec.credits, rec.total], [3, '1 credit', '€35']);
  // A gift's 30 days over (made earlier, as if): it's over for the friend, and an hour on the credit's back.
  const g2 = await ask(shop, { do: 'gift', code: c1 });
  const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString().replace(/\.\d+Z$/, 'Z');
  await shop.db.prepare('UPDATE codes SET until = ?1 WHERE code = ?2').bind(ago(0.5), g2.gift).run();
  assert.deepEqual((await ask(shop, { do: 'codes', codes: [g2.gift, c1] })).codes, {
    [g2.gift]: { kind: 'gift', state: 'expired' }, [c1]: { kind: 'credit', state: 'lent', gift: g2.gift, until: ago(0.5) },
  });
  await shop.db.prepare('UPDATE codes SET until = ?1 WHERE code = ?2').bind(ago(1), g2.gift).run();
  assert.deepEqual((await ask(shop, { do: 'codes', codes: [c1] })).codes[c1], { kind: 'credit', state: 'open', back: 'expired' });
  assert.equal((await ask(shop, checkoutReq({ gift: g2.gift }))).error, 'This gift has expired.');
  assert.ok((await ask(shop, checkoutReq({ credits: [c1] }))).id);
});

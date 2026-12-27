// Checks the shop's server's logic (server/main.js) against a pretend Stripe
// and a database of its own (test/fake-shop.mjs). Run: npm test. The server
// as Cloudflare runs it is checked in server/test/ (npm run test:server).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quote } from '../src/pricing.js';
import { readList } from '../src/catalog.js';
import { makeCode, readCode } from '../src/codes.js';
import {
  formOf, checkOrder, sessionParams, handle, checkRecent, printLine, rowOf, status, sellerOf, sitesOf, callerOf, OrderError, COLUMNS, PER_RUN,
} from '../server/main.js';
import { EU, WORLD } from '../server/countries.js';
import { fakeStripe, fakeEnv, parseForm, order, TODAY, SITE } from './fake-shop.mjs';

const ask = (env, req) => handle(JSON.stringify(req), env);
const checkoutReq = (over) => ({ do: 'checkout', order: order(over), back: SITE });
// A full set (all three pieces of one design) earns two credits.
const FULL = { front: { upper: 'find-out', center: 'find-out', bottom: 'find-out' } };
const DAY = 86400;
const iso = (sec) => new Date(sec * 1000).toISOString().replace(/\.\d+Z$/, 'Z');

// An order, paid: its payment, number and the credits it earned.
async function buy(f, over = {}) {
  const r = await ask(f.env, checkoutReq(over));
  assert.ok(r.id, r.error);
  f.stripe.pay(r.id);
  const a = await ask(f.env, { do: 'paid', session: r.id });
  assert.equal(a.paid, true, a.error);
  return { id: r.id, ...a };
}
const stateOf = async (f, code) => (await ask(f.env, { do: 'codes', codes: [code] })).codes[code];

test('Stripe\'s form encoding, and back', () => {
  const p = { a: 1, b: { c: 'x y', d: [{ e: 'é&' }, { e: null }] }, z: null, u: undefined };
  const text = formOf(p);
  assert.equal(text, 'a=1&b%5Bc%5D=x%20y&b%5Bd%5D%5B0%5D%5Be%5D=%C3%A9%26');
  assert.deepEqual(parseForm(text), { a: '1', b: { c: 'x y', d: [{ e: 'é&' }] } });
});

test('an order is checked against the live list', () => {
  const c = checkOrder(order(), TODAY);
  assert.deepEqual([c.colour.name, c.size.id, c.region, c.q.total], ['Black', 'M', 'eu', 4000]);
  const bad = (over, list = TODAY) => assert.throws(() => checkOrder(order(over), list), OrderError);
  bad({ colour: 'pink' });
  bad({ size: 'XXL' });
  bad({ size: undefined });
  bad({ region: 'mars' });
  bad({ region: 'constructor' });
  bad({ front: { upper: 'gone', center: 'find-out', bottom: 'stupid' } });          // not on offer
  bad({ front: { upper: null, center: 'find-out', bottom: 'stupid' } });            // this row may not be empty
  bad({ front: { upper: 'trashin', center: 'trashin', bottom: { id: 'x' } } });
  bad({ back: { upper: null, center: null, bottom: null } });
  assert.throws(() => checkOrder(order(), { broken: true }), /could not load/);
  // A row the list lets buyers leave empty.
  const blank = structuredClone(TODAY);
  blank.slots.upper.blank = true;
  assert.equal(checkOrder(order({ front: { upper: null, center: 'find-out', bottom: 'stupid' } }), blank).q.total, 3500);
  // A row the list doesn't offer at all must be empty.
  const two = structuredClone(TODAY);
  two.slots.bottom.pieces = [];
  bad({}, two);
  // …and a design's full set is then the rows it has.
  assert.equal(checkOrder(order({ front: { upper: 'trashin', center: 'trashin', bottom: null } }), two).q.fullSet, true);
});

test('the payment page\'s lines add up to the game\'s quote, every way', () => {
  const ids = ['find-out', 'trashin', 'stupid'];
  const cat = readList(TODAY);
  const byId = new Map(cat.designs.map((d) => [d.id, d]));
  let n = 0;
  for (const back of [null, { upper: 'stupid', center: 'stupid', bottom: 'stupid' }]) {
    for (const region of ['eu', 'world']) {
      for (const credits of [0, 1, 2, 3]) {
        for (const gift of [false, true]) {
          for (const up of ids) {
            const o = order({ front: { upper: up, center: 'trashin', bottom: 'trashin' }, back, region, credits, gift });
            const c = checkOrder(o, TODAY);
            const sides = (s) => (s ? Object.fromEntries(Object.entries(s).map(([k, v]) => [k, byId.get(v)])) : null);
            const want = quote({ parts: sides(o.front), back: sides(back), colour: 'Black', region, credits, gift });
            const p = sessionParams(c, SITE);
            const sum = p.line_items.reduce((t, l) => t + l.price_data.unit_amount, 0) + p.shipping_options[0].shipping_rate_data.fixed_amount.amount;
            assert.equal(sum, want.total);
            assert.equal(p.line_items.filter((l) => l.price_data.unit_amount === 0).length, want.creditsUsed + (want.giftUsed ? 1 : 0));
            n++;
          }
        }
      }
    }
  }
  assert.equal(n, 96);
});

test('the payment page: lines, shipping, countries, notes, the way back', () => {
  const c = checkOrder(order({ back: { upper: 'stupid', center: null, bottom: null }, credits: 1, region: 'world' }), (() => {
    const l = structuredClone(TODAY);
    l.slots.center.blank = true;
    l.slots.bottom.blank = true;
    return l;
  })());
  const p = sessionParams(c, SITE);
  assert.deepEqual(p.line_items.map((l) => [l.price_data.product_data.name, l.price_data.unit_amount]), [
    ['T-shirt · Black · M', 2000],
    ["Front upper · Keep Trashin'", 500], ['Front center · Fuck Around', 500], ['Front bottom · Play Stupid', 500],
    ['Back upper · Play Stupid (free)', 0],
  ]);
  assert.deepEqual(p.shipping_options[0].shipping_rate_data, { type: 'fixed_amount', display_name: 'Shipping · Outside EU', fixed_amount: { amount: 1000, currency: 'eur' } });
  assert.equal(p.shipping_address_collection.allowed_countries, WORLD);
  assert.equal(EU.length, 27);
  assert.ok(!WORLD.some((x) => EU.includes(x)) && WORLD.includes('US') && WORLD.includes('GB') && !WORLD.includes('ZZ'));
  assert.equal(p.success_url, `${SITE}?paid={CHECKOUT_SESSION_ID}`);
  assert.equal(p.cancel_url, `${SITE}?unpaid=1`);
  assert.deepEqual(p.metadata, {
    shop: 'teemasher', size: 'M', colour: 'black', region: 'world',
    front: 'trashin|find-out|stupid', front_names: "Keep Trashin'|Fuck Around|Play Stupid",
    back: 'stupid||', back_names: 'Play Stupid||', credits: '1', gift: '0', earned: '1', total: '4500',
  });
  assert.equal(p.expires_at, undefined);                  // Stripe's day
  // What the owner reads on the payment in Stripe, before it has a number.
  assert.equal(p.payment_intent_data.description, "TeeMasher 3000 · M · Black · Front: Keep Trashin' / Fuck Around / Play Stupid · Back: Play Stupid / – / –");
  assert.deepEqual(p.payment_intent_data.metadata, p.metadata);
  assert.equal(sessionParams(c, `${SITE}?x=1`).cancel_url, `${SITE}?x=1&unpaid=1`);
  // With codes: in the notes; with a gift, the page closes when the gift ends (or after a day).
  const now = Date.parse('2027-01-15T08:00:00Z');
  const g = sessionParams(c, SITE, { codes: ['TEE-AAAAA-AAAAA', 'TEE-BBBBB-BBBBB'], until: '2027-01-15T09:00:00Z', now });
  assert.equal(g.metadata.codes, 'TEE-AAAAA-AAAAA TEE-BBBBB-BBBBB');
  assert.equal(g.expires_at, Date.parse('2027-01-15T09:00:00Z') / 1000);
  assert.equal(sessionParams(c, SITE, { until: '2027-02-14T08:00:00Z', now }).expires_at, now / 1000 + 23.5 * 3600);
});

test('what to print, in a line', () => {
  assert.equal(printLine({ size: 'S', colour: 'olive', front: '|find-out|', front_names: '|Fuck Around|' }), 'S · Olive · Front: – / Fuck Around / – · Back: none');
  assert.equal(printLine({ size: 'XL', colour: 'mauve', front: 'a|b|c' }), 'XL · mauve · Front: a / b / c · Back: none');
  assert.equal(printLine({ size: 'L', colour: 'cream', front: 'a||', front_names: 'A||', back: '||c', back_names: '||C' }), 'L · Cream · Front: A / – / – · Back: – / – / C');
});

test('checkout: from the shop\'s site only', async () => {
  const f = fakeEnv();
  const ok = await ask(f.env, checkoutReq());
  assert.match(ok.url, /^https:\/\/checkout\.stripe\.com\//);
  assert.equal(f.stripe.sessions.get(ok.id).amount_total, 4000);
  assert.deepEqual(await ask(f.env, { ...checkoutReq(), back: 'https://evil.example/' }), { error: 'This page can\'t order from this shop.' });
  assert.deepEqual(await ask(f.env, { ...checkoutReq(), back: 'https://johnytrip.github.io/' }), { error: 'This page can\'t order from this shop.' });
  // Whatever else the address says, the buyer comes back to the site itself.
  const odd = await ask(f.env, { ...checkoutReq(), back: `${SITE}../elsewhere?x=1` });
  const sent = f.stripe.sessions.get(odd.id).params;
  assert.equal(sent.success_url, `${SITE}?paid={CHECKOUT_SESSION_ID}`);
  assert.equal(sent.cancel_url, `${SITE}?unpaid=1`);
  assert.deepEqual(sent.allowed_payment_method_types, ['card', 'link']);
  assert.match((await ask(f.env, checkoutReq({ size: 'XXS' }))).error, /size/);
  assert.match((await ask(f.env, { do: 'nothing' })).error, /didn't understand/);
  assert.match((await handle('not json', f.env)).error, /had a problem/);
  assert.match((await ask(f.env, { do: 'checkout', back: SITE })).error, /No order/);
  // The page's word for credits is no credit: only codes count.
  assert.equal(f.stripe.sessions.get((await ask(f.env, checkoutReq({ credits: 2, gift: true }))).id).amount_total, 4000);
  // Stripe said no, or the list didn't load: the buyer gets a plain word, the log the reason.
  const down = fakeEnv();
  down.stripe.refuse = () => true;
  assert.match((await ask(down.env, checkoutReq())).error, /Nothing was charged/);
  assert.match(down.logs[0], /Stripe 500: A pretend outage/);
  const lost = fakeEnv();
  lost.env.list = async () => { throw new Error('designs.json: 503'); };
  assert.match((await ask(lost.env, checkoutReq())).error, /Nothing was charged/);
  assert.match(lost.logs[0], /designs\.json: 503/);
});

test('paid: recorded once, numbered on Stripe\'s payment; unpaid and strangers are not', async () => {
  const f = fakeEnv();
  const { id } = await ask(f.env, checkoutReq({ back: { upper: 'find-out', center: 'find-out', bottom: 'find-out' } }));
  assert.deepEqual(await ask(f.env, { do: 'paid', session: id }), { paid: false, status: 'open' });
  f.stripe.pay(id, { paid: false });
  assert.deepEqual(await ask(f.env, { do: 'paid', session: id }), { paid: false, status: 'complete' });
  f.stripe.pay(id);
  const first = await ask(f.env, { do: 'paid', session: id });
  assert.deepEqual([first.paid, first.order, first.codes.length], [true, 'TM-0001', 2]);   // the back is a full set
  const updates = f.stripe.calls.filter((c) => c.path.startsWith('/v1/payment_intents')).length;
  assert.deepEqual(await ask(f.env, { do: 'paid', session: id }), first);
  assert.equal(f.rows.length, 1);
  assert.deepEqual(f.rows[0], {
    number: 1, session: id, paid: '2027-01-15T08:00:01Z', status: 'To print', size: 'M', colour: 'Black',
    front_upper: "Keep Trashin'", front_center: 'Fuck Around', front_bottom: 'Play Stupid',
    back_upper: 'Fuck Around', back_center: 'Fuck Around', back_bottom: 'Fuck Around',
    shipping: 'EU', total: '€55', credits: '', mode: 'test', marked: true,
  });
  // The owner finds it in Stripe by its number, with what to print.
  const pi = f.stripe.intentOf(id);
  assert.equal(pi.description, "TM-0001 · M · Black · Front: Keep Trashin' / Fuck Around / Play Stupid · Back: Fuck Around / Fuck Around / Fuck Around");
  assert.equal(pi.metadata.order, 'TM-0001');
  assert.equal(pi.metadata.shop, 'teemasher');
  // Written on Stripe once, not at every ask.
  assert.equal(f.stripe.calls.filter((c) => c.path.startsWith('/v1/payment_intents')).length, updates);
  // Not ours, not real.
  assert.match((await ask(f.env, { do: 'paid', session: 'cs_test_nope' })).error, /couldn't check/);
  assert.match((await ask(f.env, { do: 'paid', session: '../../v1/balance' })).error, /No such payment/);
  f.stripe.sessions.get(id).metadata.shop = 'another';
  assert.match((await ask(f.env, { do: 'paid', session: id })).error, /No such payment/);
});

test('the server keeps no name, address or email', () => {
  const f = fakeEnv();
  const s = {
    id: 'cs_test_1', livemode: true, amount_total: 3500,
    metadata: { size: 'XL', colour: 'cream', region: 'world', front: 'trashin||', front_names: "Keep Trashin'||", credits: '2', gift: '1' },
    customer_details: { email: 'c@example.test', name: 'C Person', address: { country: 'US' } },
    collected_information: { shipping_details: { name: 'C Ship', address: { line1: '1 Main St', city: 'Austin', state: 'TX', postal_code: '73301', country: 'US' } } },
  };
  const r = rowOf(s, f.env);
  assert.deepEqual(Object.keys(r), COLUMNS);
  assert.deepEqual([r.colour, r.front_upper, r.front_center, r.back_upper, r.shipping, r.total, r.credits, r.mode], [
    'Cream', "Keep Trashin'", '', '', 'Outside EU', '€35', '2 credits, a gift', 'live',
  ]);
  const all = JSON.stringify(r);
  for (const x of ['example.test', 'C Person', 'C Ship', 'Main St', 'Austin', '73301']) assert.ok(!all.includes(x), x);
});

test('a number Stripe didn\'t take is written by the next check', async () => {
  const f = fakeEnv();
  const { id } = await ask(f.env, checkoutReq());
  f.stripe.pay(id);
  f.stripe.refuse = (method, path) => path.startsWith('/v1/payment_intents');
  assert.equal((await ask(f.env, { do: 'paid', session: id })).order, 'TM-0001');
  assert.equal(f.rows[0].marked, false);
  assert.match(f.stripe.intentOf(id).description, /^TeeMasher 3000 · /);
  assert.match(f.logs.at(-1), /pretend outage/);
  f.stripe.refuse = null;
  assert.equal(await checkRecent(f.env), 0);              // nothing new…
  assert.equal(f.rows[0].marked, true);                   // …but the number is on it now
  assert.match(f.stripe.intentOf(id).description, /^TM-0001 · M · Black · /);
  const calls = f.stripe.calls.length;
  await checkRecent(f.env);
  assert.deepEqual(f.stripe.calls.slice(calls).map((c) => c.path), ['/v1/checkout/sessions']);   // just the look
});

test('every few minutes: paid orders the page never reported', async () => {
  const f = fakeEnv();
  const a = (await ask(f.env, checkoutReq())).id;
  const b = (await ask(f.env, checkoutReq({ size: 'L' }))).id;
  const c = (await ask(f.env, checkoutReq({ size: 'S' }))).id;
  f.stripe.pay(a);
  f.stripe.pay(b, { paid: false });
  f.stripe.pay(c);
  f.stripe.sessions.get(c).metadata.shop = 'another';    // another shop's, on the same account
  assert.equal(await checkRecent(f.env), 1);
  assert.deepEqual(f.rows.map((r) => [r.session, r.marked]), [[a, true]]);
  f.stripe.pay(b);                                        // the slow payment arrives
  assert.equal(await checkRecent(f.env), 1);
  assert.equal(await checkRecent(f.env), 0);
  const late = await ask(f.env, { do: 'paid', session: b });
  assert.deepEqual([late.order, late.codes.length], ['TM-0002', 1]);     // its credit, made by the check
  assert.deepEqual(f.codes.map((x) => x.earned_by), [1, 2]);
  // Older than three days: left alone.
  const d = (await ask(f.env, checkoutReq())).id;
  f.stripe.pay(d);
  f.stripe.tick(4 * 86400);
  assert.equal(await checkRecent(f.env), 0);
  // Many: PER_RUN a run, within the 50 calls out Cloudflare's free plan
  // allows (and one more to make the table).
  const g = fakeEnv();
  for (let i = 0; i < 230; i++) g.stripe.pay((await ask(g.env, checkoutReq())).id);
  let runs = 0;
  let total = 0;
  for (;;) {
    const before = g.use.stripe + g.use.db;
    const n = await checkRecent(g.env);
    assert.ok(n <= PER_RUN);
    assert.ok(g.use.stripe + g.use.db - before + 1 <= 50, `${g.use.stripe + g.use.db - before + 1} calls out in one run`);
    total += n;
    runs++;
    if (!n) break;
  }
  assert.equal(total, 230);
  assert.equal(runs, Math.ceil(230 / PER_RUN) + 1);
  assert.equal(new Set(g.rows.map((r) => r.number)).size, 230);
  assert.ok(g.rows.every((r) => r.marked));
  assert.equal(g.codes.length, 230);
});

test('opened in a browser: is the shop set up?', async () => {
  const shop = 'TeeMasher 3000';
  const seller = 'not set yet: name, address, business ID, email, phone, VAT note';
  assert.deepEqual(await status(fakeEnv({ key: '' }).env), { shop, stripe: 'no key yet', seller });
  assert.deepEqual(await status(fakeEnv().env), { shop, stripe: 'test mode, the key works', seller });
  assert.equal((await status(fakeEnv({ seller: { name: 'A', email: 'b@example.test' } }).env)).seller, 'not set yet: address, business ID, phone, VAT note');
  assert.equal((await status(fakeEnv({ seller: sellerOf(SELLER_SETTINGS) }).env)).seller, 'all set');
  assert.equal((await status(fakeEnv({ key: 'sk_live_fake', stripe: fakeStripe({ live: true }) }).env)).stripe, 'live mode, the key works');
  const refused = fakeEnv();
  refused.stripe.refuse = () => true;
  assert.equal((await status(refused.env)).stripe, 'test key, but Stripe refused it (500)');
  const lost = fakeEnv();
  lost.env.stripe = async () => { throw new TypeError('fetch failed'); };
  assert.equal((await status(lost.env)).stripe, 'test key, but Stripe didn\'t answer');
});

// The seller's details as the owner would set them in Cloudflare (made up).
const SELLER_SETTINGS = {
  SELLER_NAME: '  Example Prints  ',
  SELLER_ADDRESS: '1 Example Street, 10115 Example Town, Exampleland',
  SELLER_ID: 'Reg. no. 12 345 678',
  SELLER_EMAIL: 'shop@example.test',
  SELLER_PHONE: '+00 123 456 789',
  SELLER_VAT_NOTE: 'Not a VAT payer.',
};

test('the seller\'s details, from the server\'s settings, for the terms page', async () => {
  const seller = sellerOf(SELLER_SETTINGS);
  assert.deepEqual(seller, {
    name: 'Example Prints',
    address: '1 Example Street, 10115 Example Town, Exampleland',
    id: 'Reg. no. 12 345 678',
    email: 'shop@example.test',
    phone: '+00 123 456 789',
    note: 'Not a VAT payer.',
  });
  // Only what is set; nothing else from the settings (the key above all).
  assert.deepEqual(sellerOf({ SELLER_NAME: ' ', SELLER_EMAIL: 'x'.repeat(400), STRIPE_SECRET_KEY: 'sk_test_fake', SELLER_PHONE: 7 }), { email: 'x'.repeat(300) });
  assert.deepEqual(sellerOf(undefined), {});
  assert.deepEqual(await ask(fakeEnv({ seller }).env, { do: 'seller' }), { seller });
  // Not set yet: an empty answer, and no Stripe call either way.
  const f = fakeEnv({ key: '' });
  assert.deepEqual(await ask(f.env, { do: 'seller' }), { seller: {} });
  assert.equal(f.use.stripe, 0);
});

test('credits: earned with a paid order, used once', async () => {
  const f = fakeEnv();
  const one = await buy(f);                              // one credit
  const two = await buy(f, FULL);                        // a full set: two
  assert.deepEqual([one.codes.length, two.codes.length], [1, 2]);
  assert.ok([...one.codes, ...two.codes].every((c) => readCode(c) === c));
  assert.deepEqual((await ask(f.env, { do: 'paid', session: two.id })).codes, two.codes);     // asked again: the same
  assert.deepEqual(f.codes.map((c) => [c.kind, c.mode, c.earned_by, c.nth]), [['credit', 'test', 1, 1], ['credit', 'test', 2, 1], ['credit', 'test', 2, 2]]);

  // Two credits on the next tee: two pieces at €0, the codes in the payment's notes, held for it.
  const r = await ask(f.env, checkoutReq({ credits: two.codes }));
  const s = f.stripe.sessions.get(r.id);
  assert.equal(s.amount_total, 3000);
  assert.deepEqual([s.metadata.credits, s.metadata.codes], ['2', two.codes.join(' ')]);
  assert.deepEqual(f.codes.filter((c) => c.held_by === r.id).map((c) => c.code), two.codes);
  f.stripe.pay(r.id);
  assert.equal((await ask(f.env, { do: 'paid', session: r.id })).order, 'TM-0003');
  assert.deepEqual(two.codes.map((c) => f.codes.find((x) => x.code === c)).map((x) => [x.used_by, x.held_by]), [[3, null], [3, null]]);
  assert.equal(f.rows[2].credits, '2 credits');

  // Once only: the page is told, with what the code is worth now.
  assert.deepEqual(await ask(f.env, checkoutReq({ credits: [two.codes[0], one.codes[0]] })), {
    error: 'This credit has already been used.', codes: { [two.codes[0]]: { kind: 'credit', state: 'used' } },
  });
  // A code the shop didn't make, a credit as a gift, a typo.
  const made = makeCode();
  assert.deepEqual(await ask(f.env, checkoutReq({ credits: [made] })), { error: 'The shop doesn\'t know this code.', codes: { [made]: { state: 'unknown' } } });
  assert.deepEqual((await ask(f.env, checkoutReq({ gift: one.codes[0] }))).codes, { [one.codes[0]]: { state: 'unknown' } });
  assert.match((await ask(f.env, checkoutReq({ credits: ['TEE-ABCDE'] }))).error, /doesn't look right/);
  // Up to two a tee, and at least one piece paid: a third credit stays.
  const more = await buy(f, FULL);
  const three = await ask(f.env, checkoutReq({ credits: [...more.codes, one.codes[0]] }));
  assert.equal(f.stripe.sessions.get(three.id).metadata.codes, more.codes.join(' '));

  // What the page's codes are worth now (badly typed ones left out, 20 at most).
  assert.deepEqual(await ask(f.env, { do: 'codes', codes: [one.codes[0], two.codes[1], made, 'nonsense', 7] }), {
    codes: { [one.codes[0]]: { kind: 'credit', state: 'open' }, [two.codes[1]]: { kind: 'credit', state: 'used' }, [made]: { state: 'unknown' } },
  });
  assert.equal(Object.keys((await ask(f.env, { do: 'codes', codes: Array.from({ length: 25 }, () => makeCode()) })).codes).length, 20);
  // The test shop's codes are nothing to the live shop, and the other way round.
  const live = { ...f.env, key: 'sk_live_fake' };
  assert.deepEqual(await stateOf({ env: live }, one.codes[0]), { state: 'unknown' });
});

test('a code goes into one payment at a time', async () => {
  const f = fakeEnv();
  const { codes: [c] } = await buy(f);
  const a = await ask(f.env, checkoutReq({ credits: [c] }));
  // Back to the review and holding again (or another phone with the code):
  // the first payment page closes, so it can't be paid as well.
  const b = await ask(f.env, checkoutReq({ credits: [c], size: 'L' }));
  assert.equal(f.stripe.sessions.get(a.id).status, 'expired');
  assert.throws(() => f.stripe.pay(a.id), /expired/);
  assert.equal(f.codes.find((x) => x.code === c).held_by, b.id);
  // Paid on the second page: a third try finds the code used, and records that payment on the way.
  f.stripe.pay(b.id);
  assert.equal((await ask(f.env, checkoutReq({ credits: [c] }))).error, 'This credit has already been used.');
  assert.deepEqual(f.rows.map((r) => [r.size, r.credits]), [['M', ''], ['L', '1 credit']]);
  // A payment page left for a day closes by itself, and lets its codes go.
  const { codes: [d] } = await buy(f);
  await ask(f.env, checkoutReq({ credits: [d] }));
  f.stripe.tick(DAY);
  assert.ok((await ask(f.env, checkoutReq({ credits: [d] }))).id);
  // Stripe can't say: the code stays where it is.
  const { codes: [e] } = await buy(f);
  const g = await ask(f.env, checkoutReq({ credits: [e] }));
  f.stripe.refuse = (method, path) => path.endsWith('/expire') || (method === 'get' && path === `/v1/checkout/sessions/${g.id}`);
  assert.match((await ask(f.env, checkoutReq({ credits: [e] }))).error, /Nothing was charged/);
  f.stripe.refuse = null;
  assert.equal(f.codes.find((x) => x.code === e).held_by, g.id);
});

test('gifts: one free piece for a friend; the credit back when used or after 30 days', async () => {
  const f = fakeEnv();
  const { codes: [c] } = await buy(f);
  const g = await ask(f.env, { do: 'gift', code: c });
  assert.equal(readCode(g.gift), g.gift);
  assert.notEqual(g.gift, c);
  assert.equal(g.until, iso(f.stripe.now + 30 * DAY));
  assert.deepEqual(await ask(f.env, { do: 'gift', code: c }), g);        // asked again: the same gift
  // Lent meanwhile: the giver can't use it.
  assert.deepEqual((await ask(f.env, { do: 'codes', codes: [c, g.gift] })).codes, {
    [c]: { kind: 'credit', state: 'lent', gift: g.gift, until: g.until },
    [g.gift]: { kind: 'gift', state: 'open', until: g.until },
  });
  assert.equal((await ask(f.env, checkoutReq({ credits: [c] }))).error, 'This credit is lent to a friend as a gift.');

  // The friend: a free piece on any order, as the gift line; the payment page closes by the gift's end.
  const r = await ask(f.env, checkoutReq({ gift: g.gift }));
  const s = f.stripe.sessions.get(r.id);
  assert.deepEqual([s.amount_total, s.metadata.gift, s.metadata.codes], [3500, '1', g.gift]);
  assert.ok(s.expires_at <= Date.parse(g.until) / 1000);
  f.stripe.pay(r.id);
  await ask(f.env, { do: 'paid', session: r.id });
  assert.equal(f.rows.at(-1).credits, 'a gift');
  // Used once; and the giver's credit is back, to use or to give again.
  assert.equal((await ask(f.env, checkoutReq({ gift: g.gift }))).error, 'This gift has already been used.');
  assert.deepEqual(await stateOf(f, c), { kind: 'credit', state: 'open', back: 'used' });
  const g2 = await ask(f.env, { do: 'gift', code: c });
  assert.notEqual(g2.gift, g.gift);

  // Not used: half an hour before the end, too late for a payment page; at the end it's over for the
  // friend, and an hour later (for a last payment to come in) the giver has the credit back.
  f.stripe.tick(30 * DAY - 30 * 60);
  assert.equal((await ask(f.env, checkoutReq({ gift: g2.gift }))).error, 'This gift has expired.');
  f.stripe.tick(30 * 60);
  assert.deepEqual(await stateOf(f, g2.gift), { kind: 'gift', state: 'expired' });
  assert.equal((await stateOf(f, c)).state, 'lent');
  f.stripe.tick(3600);
  assert.deepEqual(await stateOf(f, c), { kind: 'credit', state: 'open', back: 'expired' });

  // A credit in an open payment: that page closes, and the gift is made.
  const { codes: [h] } = await buy(f);
  const p = await ask(f.env, checkoutReq({ credits: [h] }));
  assert.ok((await ask(f.env, { do: 'gift', code: h })).gift);
  assert.equal(f.stripe.sessions.get(p.id).status, 'expired');
  // No gift from a used credit, a gift, or a code the shop didn't make.
  const { codes: [u] } = await buy(f);
  await buy(f, { credits: [u] });
  assert.deepEqual(await ask(f.env, { do: 'gift', code: u }), { error: 'This credit has already been used.', codes: { [u]: { kind: 'credit', state: 'used' } } });
  assert.deepEqual((await ask(f.env, { do: 'gift', code: g2.gift })).codes, { [g2.gift]: { state: 'unknown' } });
  assert.equal((await ask(f.env, { do: 'gift', code: makeCode() })).error, 'The shop doesn\'t know this code.');
  assert.match((await ask(f.env, { do: 'gift', code: 'TEE-12345' })).error, /doesn't look right/);
});

test('the shop\'s sites always end with a slash', () => {
  assert.deepEqual(sitesOf(' https://a.example.test/tee , https://b.example.test/ ,,'), ['https://a.example.test/tee/', 'https://b.example.test/']);
  assert.deepEqual(sitesOf(''), []);
});

test('a site set without its slash doesn\'t let its neighbour in', async () => {
  const f = fakeEnv({ sites: sitesOf(SITE.slice(0, -1)) });
  assert.ok((await ask(f.env, checkoutReq())).id);
  assert.match((await ask(f.env, { ...checkoutReq(), back: `${SITE.slice(0, -1)}-copy/` })).error, /can't order from this shop/);
});

test('a paid order uses up only its own codes', async () => {
  const f = fakeEnv();
  const { codes: [c1, c2] } = await buy(f, FULL);
  const a = await ask(f.env, checkoutReq({ credits: [c1] }));
  const b = await ask(f.env, checkoutReq({ credits: [c2] }));
  // b's notes name a's code too (changed by hand in Stripe, say): a still has it.
  f.stripe.sessions.get(b.id).metadata.codes = `${c1} ${c2}`;
  f.stripe.pay(b.id);
  await ask(f.env, { do: 'paid', session: b.id });
  const row = (c) => f.codes.find((r) => r.code === c);
  assert.deepEqual([row(c1).used_by, row(c1).held_by, row(c2).used_by], [null, a.id, 2]);
  f.stripe.pay(a.id);
  await ask(f.env, { do: 'paid', session: a.id });
  assert.equal(row(c1).used_by, 3);
  // …and never one of the other mode.
  f.db.raw.prepare("UPDATE codes SET mode = 'live', used_by = NULL WHERE code = ?").run(c1);
  await ask(f.env, { do: 'paid', session: a.id });
  assert.equal(row(c1).used_by, null);
});

test('the limits count by internet address, IPv6 by its range', () => {
  assert.equal(callerOf('192.0.2.7'), '192.0.2.7');
  assert.equal(callerOf('2001:db8:1:2:aaaa::9'), '2001:db8:1:2');
  assert.equal(callerOf('2001:db8:1:2:3:4:5:6'), '2001:db8:1:2');
  assert.equal(callerOf('2001:db8::1'), '2001:db8:0:0');
  assert.equal(callerOf('::1'), '0:0:0:0');
  assert.equal(callerOf(null), 'unknown');
});

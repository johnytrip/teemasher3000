// Checks the shop's server's logic (server/main.js) against a pretend Stripe
// and database (test/fake-shop.mjs). Run: npm test. The server as Cloudflare
// runs it, database and all, is checked in server/test/ (npm run test:server).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quote } from '../src/pricing.js';
import { readList } from '../src/catalog.js';
import {
  formOf, checkOrder, sessionParams, handle, checkRecent, printLine, rowOf, status, OrderError, COLUMNS, PER_RUN,
} from '../server/main.js';
import { EU, WORLD } from '../server/countries.js';
import { fakeStripe, fakeEnv, parseForm, order, TODAY, SITE } from './fake-shop.mjs';

const ask = (env, req) => handle(JSON.stringify(req), env);
const checkoutReq = (over) => ({ do: 'checkout', order: order(over), back: SITE });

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
    back: 'stupid||', back_names: 'Play Stupid||', credits: '1', gift: '0', total: '4500',
  });
  // What the owner reads on the payment in Stripe, before it has a number.
  assert.equal(p.payment_intent_data.description, "TeeMasher 3000 · M · Black · Front: Keep Trashin' / Fuck Around / Play Stupid · Back: Play Stupid / – / –");
  assert.deepEqual(p.payment_intent_data.metadata, p.metadata);
  assert.equal(sessionParams(c, `${SITE}?x=1`).cancel_url, `${SITE}?x=1&unpaid=1`);
});

test('what to print, in a line', () => {
  assert.equal(printLine({ size: 'S', colour: 'olive', front: '|find-out|', front_names: '|Fuck Around|' }), 'S · Olive · Front: – / Fuck Around / – · Back: none');
  assert.equal(printLine({ size: 'XL', colour: 'mauve', front: 'a|b|c' }), 'XL · mauve · Front: a / b / c · Back: none');
  assert.equal(printLine({ size: 'L', colour: 'cream', front: 'a||', front_names: 'A||', back: '||c', back_names: '||C' }), 'L · Cream · Front: A / – / – · Back: – / – / C');
});

test('checkout: from the shop\'s site only; credits only in test mode', async () => {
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
  const live = fakeEnv({ key: 'sk_live_fake', stripe: fakeStripe({ live: true }) });
  assert.match((await ask(live.env, checkoutReq({ credits: 1 }))).error, /can't be used/);
  assert.ok((await ask(live.env, checkoutReq())).url);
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
  assert.deepEqual(await ask(f.env, { do: 'paid', session: id }), { paid: true, order: 'TM-0001' });
  const updates = f.stripe.calls.filter((c) => c.path.startsWith('/v1/payment_intents')).length;
  assert.deepEqual(await ask(f.env, { do: 'paid', session: id }), { paid: true, order: 'TM-0001' });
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
  assert.deepEqual(await ask(f.env, { do: 'paid', session: id }), { paid: true, order: 'TM-0001' });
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
  assert.deepEqual(await ask(f.env, { do: 'paid', session: b }), { paid: true, order: 'TM-0002' });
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
});

test('opened in a browser: is the shop set up?', async () => {
  const shop = 'TeeMasher 3000';
  assert.deepEqual(await status(fakeEnv({ key: '' }).env), { shop, stripe: 'no key yet' });
  assert.deepEqual(await status(fakeEnv().env), { shop, stripe: 'test mode, the key works' });
  assert.equal((await status(fakeEnv({ key: 'sk_live_fake', stripe: fakeStripe({ live: true }) }).env)).stripe, 'live mode, the key works');
  const refused = fakeEnv();
  refused.stripe.refuse = () => true;
  assert.equal((await status(refused.env)).stripe, 'test key, but Stripe refused it (500)');
  const lost = fakeEnv();
  lost.env.stripe = async () => { throw new TypeError('fetch failed'); };
  assert.equal((await status(lost.env)).stripe, 'test key, but Stripe didn\'t answer');
});

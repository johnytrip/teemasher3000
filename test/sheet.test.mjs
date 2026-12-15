// Checks the order sheet's script (sheet/) against a pretend Stripe and
// sheet (test/fake-shop.mjs), and the built sheet/Code.gs inside a pretend
// Google Apps Script. Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { quote } from '../src/pricing.js';
import { readList } from '../src/catalog.js';
import { formOf, checkOrder, sessionParams, handle, checkRecent, slipOf, rowOf, OrderError, HEADERS, STRIPE_VERSION } from '../sheet/main.js';
import { EU, WORLD } from '../sheet/countries.js';
import { fakeStripe, fakeEnv, parseForm, order, TODAY, SITE } from './fake-shop.mjs';
import { bundle } from '../scripts/sheet/build.mjs';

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
  assert.equal(p.payment_intent_data.description, 'TeeMasher 3000 · Black · M · 4 pieces');
  assert.equal(sessionParams(c, `${SITE}?x=1`).cancel_url, `${SITE}?x=1&unpaid=1`);
});

test('checkout: from the shop\'s site only; credits only in test mode', () => {
  const f = fakeEnv();
  const ok = ask(f.env, checkoutReq());
  assert.match(ok.url, /^https:\/\/checkout\.stripe\.com\//);
  assert.equal(f.stripe.sessions.get(ok.id).amount_total, 4000);
  assert.deepEqual(ask(f.env, { ...checkoutReq(), back: 'https://evil.example/' }), { error: 'This page can\'t order from this shop.' });
  assert.deepEqual(ask(f.env, { ...checkoutReq(), back: 'https://johnytrip.github.io/' }), { error: 'This page can\'t order from this shop.' });
  // Whatever else the address says, the buyer comes back to the site itself.
  const odd = ask(f.env, { ...checkoutReq(), back: `${SITE}../elsewhere?x=1` });
  const sent = f.stripe.sessions.get(odd.id).params;
  assert.equal(sent.success_url, `${SITE}?paid={CHECKOUT_SESSION_ID}`);
  assert.equal(sent.cancel_url, `${SITE}?unpaid=1`);
  assert.deepEqual(sent.allowed_payment_method_types, ['card', 'link']);
  assert.match(ask(f.env, checkoutReq({ size: 'XXS' })).error, /size/);
  assert.match(ask(f.env, { do: 'nothing' }).error, /didn't understand/);
  assert.match(handle('not json', f.env).error, /had a problem/);
  const live = fakeEnv({ key: 'sk_live_fake', stripe: fakeStripe({ live: true }) });
  assert.match(ask(live.env, checkoutReq({ credits: 1 })).error, /can't be used/);
  assert.ok(ask(live.env, checkoutReq()).url);
  // Stripe said no: the buyer gets a plain word, the log the reason.
  const down = fakeEnv();
  down.env.stripe = () => { throw new Error('Stripe 401: Invalid API Key'); };
  assert.match(ask(down.env, checkoutReq()).error, /Nothing was charged/);
  assert.match(down.logs[0], /Invalid API Key/);
});

test('paid: written once, with a print slip; unpaid and strangers are not', () => {
  const f = fakeEnv();
  const { id } = ask(f.env, checkoutReq({ back: { upper: 'find-out', center: 'find-out', bottom: 'find-out' } }));
  assert.deepEqual(ask(f.env, { do: 'paid', session: id }), { paid: false, status: 'open' });
  f.stripe.pay(id, { paid: false });
  assert.deepEqual(ask(f.env, { do: 'paid', session: id }), { paid: false, status: 'complete' });
  f.stripe.pay(id);
  assert.deepEqual(ask(f.env, { do: 'paid', session: id }), { paid: true, order: 'TM-0001' });
  assert.deepEqual(ask(f.env, { do: 'paid', session: id }), { paid: true, order: 'TM-0001' });
  assert.equal(f.rows.length, 1);
  assert.equal(f.mails.length, 1);
  const r = f.rows[0];
  assert.deepEqual([r.size, r.colour, r.front, r.back, r.name, r.country, r.total, r.shipping, r.status, r.mode], [
    'M', 'Black', ["Keep Trashin'", 'Fuck Around', 'Play Stupid'], ['Fuck Around', 'Fuck Around', 'Fuck Around'],
    'Ada Example', 'AT', '€55', 'EU', 'To print', 'test',
  ]);
  assert.equal(r.address, 'Testgasse 1\n1010 Wien');
  assert.equal(f.table()[0], HEADERS);
  assert.equal(f.table()[1].length, HEADERS.length);
  const m = f.mails[0];
  assert.equal(m.subject, '[TEST] Order TM-0001: M · Black · 6 pieces, front and back');
  assert.match(m.text, /A TEST payment: don't print it\./);
  assert.match(m.text, /PRINT\nT-shirt: Black, size M\nFront\n {2}Upper: Keep Trashin'\n {2}Center: Fuck Around\n {2}Bottom: Play Stupid\nBack\n/);
  assert.match(m.text, /SEND TO\nAda Example\nTestgasse 1\n1010 Wien\nAT\n/);
  assert.match(m.text, /Paid: €55, shipping EU\n/);
  // Not ours, not real.
  assert.match(ask(f.env, { do: 'paid', session: 'cs_test_nope' }).error, /couldn't check/);
  assert.match(ask(f.env, { do: 'paid', session: '../../v1/balance' }).error, /No such payment/);
  f.stripe.sessions.get(id).metadata.shop = 'another';
  assert.match(ask(f.env, { do: 'paid', session: id }).error, /No such payment/);
});

test('the slip: a live order, one piece, a gift and credits', () => {
  const r = {
    order: 'TM-0042', paid: '1 May 2027, 10:00', status: 'To print', size: 'S', colour: 'Olive',
    front: ['', 'Fuck Around', ''], back: ['', '', ''], name: 'B', address: 'Road 2\n75001 Paris', country: 'FR',
    email: 'b@example.test', total: '€25', shipping: 'EU', credits: '1 credit, a gift', stripe: 'cs_live_1', mode: 'live',
  };
  const s = slipOf(r);
  assert.equal(s.subject, 'Order TM-0042: S · Olive · 1 piece');
  assert.doesNotMatch(s.text, /TEST/);
  assert.match(s.text, /Front \(no back\)\n {2}Upper: \(empty\)\n {2}Center: Fuck Around\n {2}Bottom: \(empty\)\n\nSEND TO/);
  assert.match(s.text, /used 1 credit, a gift/);
});

test('every few minutes: paid orders the page never reported', () => {
  const f = fakeEnv();
  const a = ask(f.env, checkoutReq()).id;
  const b = ask(f.env, checkoutReq({ size: 'L' })).id;
  const c = ask(f.env, checkoutReq({ size: 'S' })).id;
  f.stripe.pay(a);
  f.stripe.pay(b, { paid: false });
  f.stripe.pay(c);
  f.stripe.sessions.get(c).metadata.shop = 'another';    // another shop's, on the same account
  assert.equal(checkRecent(f.env), 1);
  assert.deepEqual(f.rows.map((r) => r.stripe), [a]);
  f.stripe.pay(b);                                        // the slow payment arrives
  assert.equal(checkRecent(f.env), 1);
  assert.equal(checkRecent(f.env), 0);
  assert.deepEqual(ask(f.env, { do: 'paid', session: b }), { paid: true, order: 'TM-0002' });
  assert.equal(f.mails.length, 2);
  // Older than three days: left alone.
  const d = ask(f.env, checkoutReq()).id;
  f.stripe.pay(d);
  f.stripe.tick(4 * 86400);
  assert.equal(checkRecent(f.env), 0);
  // Many pages of them.
  const g = fakeEnv();
  for (let i = 0; i < 230; i++) g.stripe.pay(ask(g.env, checkoutReq()).id);
  assert.equal(checkRecent(g.env), 230);
  assert.equal(new Set(g.rows.map((r) => r.order)).size, 230);
});

test('rowOf reads an address from older API versions too', () => {
  const s = {
    id: 'cs_test_1', livemode: false, amount_total: 3500, metadata: { size: 'XL', colour: 'cream', region: 'world', front: 'trashin||', front_names: "Keep Trashin'||" },
    customer_details: { email: 'c@example.test', name: 'C', address: { country: 'US' } },
    shipping_details: { name: 'C Ship', address: { line1: '1 Main St', city: 'Austin', state: 'TX', postal_code: '73301', country: 'US' } },
  };
  const r = rowOf(s, 7, { now: () => 0, format: () => 'then' });
  assert.deepEqual([r.order, r.name, r.address, r.country, r.colour, r.front, r.shipping], [
    'TM-0007', 'C Ship', '1 Main St\n73301 Austin\nTX', 'US', 'Cream', ["Keep Trashin'", '', ''], 'Outside EU',
  ]);
});

test('sheet/Code.gs is built from the current sources', async () => {
  assert.equal(readFileSync(new URL('../sheet/Code.gs', import.meta.url), 'utf8'), await bundle(), 'run npm run sheet');
});

// ---------- sheet/Code.gs, as pasted, in a pretend Google ----------
// Arrays made inside the pretend Google are another realm's: compare as data.
const plain = (x) => JSON.parse(JSON.stringify(x));

function fakeGoogle({ stripe, list = TODAY, props = {} }) {
  const p = { ...props };
  const sheets = new Map();
  const mails = [];
  const triggers = [];
  const fetched = [];
  const sheet = () => {
    const rows = [];
    const range = (r, c, nr = 1, nc = 1) => ({
      setFontWeight() { return this; },
      setDataValidation() { return this; },
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, k) => rows[r - 1 + i]?.[c - 1 + k] ?? '')),
      getValue: () => rows[r - 1]?.[c - 1] ?? '',
    });
    return { rows, appendRow: (v) => rows.push(v), getLastRow: () => rows.length, getMaxRows: () => 1000, setFrozenRows() {}, getRange: range };
  };
  const book = {
    getId: () => 'sheet-1', getUrl: () => 'https://docs.google.com/spreadsheets/d/sheet-1',
    getSheetByName: (n) => sheets.get(n) ?? null,
    insertSheet: (n) => { const s = sheet(); sheets.set(n, s); return s; },
  };
  const resp = (code, text) => ({ getResponseCode: () => code, getContentText: () => text });
  const g = {
    console: { log: (...a) => g.logs.push(a.join(' ')), error: (...a) => g.logs.push(`ERROR ${a.join(' ')}`) },
    logs: [],
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => p[k] ?? null, setProperty: (k, v) => { p[k] = String(v); } }) },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => book, openById: () => book,
      newDataValidation: () => ({ requireValueInList() { return this; }, build: () => ({}) }),
    },
    UrlFetchApp: {
      fetch(url, o = {}) {
        fetched.push({ url, o });
        if (url.startsWith('https://api.stripe.com')) {
          if (o.headers?.Authorization !== 'Bearer sk_test_fake' || o.headers?.['Stripe-Version'] !== STRIPE_VERSION) {
            return resp(401, JSON.stringify({ error: { message: 'Invalid API Key provided' } }));
          }
          const u = new URL(url);
          const params = o.payload ? parseForm(o.payload) : parseForm(u.search.slice(1));
          try {
            return resp(200, JSON.stringify(stripe.call((o.method ?? 'get').toLowerCase(), u.pathname, params)));
          } catch (e) {
            return resp(e.status ?? 500, JSON.stringify({ error: { message: e.message } }));
          }
        }
        if (url.startsWith(`${SITE}designs/designs.json`)) return resp(200, JSON.stringify(list));
        return resp(404, 'not found');
      },
    },
    MailApp: { sendEmail: (to, subject, text) => mails.push({ to, subject, text }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.test' }), getScriptTimeZone: () => 'Europe/Paris' },
    Utilities: { formatDate: (d) => d.toISOString() },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text) => ({ text, setMimeType(m) { this.mime = m; return this; } }) },
    ScriptApp: {
      getProjectTriggers: () => triggers,
      newTrigger: (fn) => ({ timeBased: () => ({ everyMinutes: (m) => ({ create: () => triggers.push({ fn, m, getHandlerFunction: () => fn }) }) }) }),
    },
  };
  return { g, p, sheets, mails, triggers, fetched };
}

test('sheet/Code.gs works in a pretend Google Apps Script', () => {
  const stripe = fakeStripe();
  const G = fakeGoogle({ stripe });
  const ctx = vm.createContext(G.g);
  vm.runInContext(readFileSync(new URL('../sheet/Code.gs', import.meta.url), 'utf8'), ctx, { filename: 'Code.gs' });
  const post = (req) => {
    const out = ctx.doPost({ postData: { contents: JSON.stringify(req) } });
    assert.equal(out.mime, 'json');
    return JSON.parse(out.text);
  };

  // No key yet: setup makes the tab and the timer, and says what's next.
  ctx.setup();
  assert.match(G.g.logs.at(-1), /add STRIPE_SECRET_KEY/);
  assert.deepEqual(plain(G.sheets.get('Orders').rows), [HEADERS]);
  assert.deepEqual(G.triggers.map((t) => [t.fn, t.m]), [['checkRecent', 10]]);
  assert.deepEqual(JSON.parse(ctx.doGet().text).stripe, 'no key yet');
  assert.match(post(checkoutReq()).error, /had a problem/);

  G.p.STRIPE_SECRET_KEY = 'sk_test_fake';
  ctx.setup();
  assert.match(G.g.logs.at(-1), /^Ready: Stripe test mode\. Order slips go to owner@example\.test/);
  assert.equal(G.triggers.length, 1);
  assert.equal(JSON.parse(ctx.doGet().text).stripe, 'test');

  // An order: the form Stripe gets decodes to what sessionParams made.
  const { url, id } = post(checkoutReq({ credits: 2, gift: true }));
  assert.match(url, /^https:\/\/checkout\.stripe\.com\//);
  const sent = stripe.calls.at(-1).params;
  const want = JSON.parse(JSON.stringify(sessionParams(checkOrder(order({ credits: 2, gift: true }), TODAY), SITE), (k, v) => (typeof v === 'number' ? String(v) : v)));
  const drop = (o) => JSON.parse(JSON.stringify(o, (k, v) => (v === null ? undefined : v)));
  assert.deepEqual(sent, drop(want));
  assert.equal(stripe.sessions.get(id).amount_total, 3000);

  stripe.pay(id);
  assert.deepEqual(post({ do: 'paid', session: id }), { paid: true, order: 'TM-0001' });
  assert.deepEqual(post({ do: 'paid', session: id }), { paid: true, order: 'TM-0001' });
  const rows = G.sheets.get('Orders').rows;
  assert.equal(rows.length, 2);
  assert.deepEqual(plain(rows[1].slice(0, 5)), ['TM-0001', rows[1][1], 'To print', 'M', 'Black']);
  // Two free pieces at most per order: the gift, then one credit.
  assert.equal(rows[1][HEADERS.indexOf('Credits')], '1 credit, a gift');
  assert.equal(G.mails.length, 1);
  assert.equal(G.mails[0].to, 'owner@example.test');
  assert.match(G.mails[0].text, /The order sheet: https:\/\/docs\.google\.com\/spreadsheets\/d\/sheet-1/);
  assert.equal(G.p.NEXT_ORDER, '2');

  // The timer finds one the page missed; slips go where ORDERS_EMAIL says.
  G.p.ORDERS_EMAIL = 'print@example.test';
  const late = post(checkoutReq({ size: 'XL' })).id;
  stripe.pay(late);
  ctx.checkRecent();
  assert.equal(G.sheets.get('Orders').rows.length, 3);
  assert.equal(G.mails[1].to, 'print@example.test');
  assert.match(G.g.logs.at(-1), /Wrote 1 order the page hadn't reported/);

  // A wrong key: setup says so.
  G.p.STRIPE_SECRET_KEY = 'sk_test_wrong';
  assert.throws(() => ctx.setup(), /Invalid API Key/);
  assert.ok(G.fetched.every((f) => !f.url.includes('sk_test')));
});

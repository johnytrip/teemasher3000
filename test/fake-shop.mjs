// A pretend Stripe and database for the shop's server (server/): the unit
// tests (test/server.test.mjs), the server's own checks in Cloudflare's
// runtime (server/test/) and the browser check (e2e/checkout.js) run the
// real server against these. Nothing here talks to Stripe or Cloudflare.
import { readFileSync } from 'node:fs';
import { StripeError } from '../server/main.js';

export const TODAY = JSON.parse(readFileSync(new URL('../public/designs/designs.json', import.meta.url), 'utf8'));
export const SITE = 'https://johnytrip.github.io/teemasher3000/';

// Stripe's Checkout Sessions and their payments, in memory. As in Stripe, a
// session's payment (PaymentIntent) is made when the buyer pays, with the
// session's payment_intent_data.
export function fakeStripe({ live = false } = {}) {
  const sessions = new Map();
  const intents = new Map();
  let n = 0;
  let clock = 1_800_000_000;            // seconds
  const calls = [];
  let refuse = null;                    // (method, path) → true: that call fails
  const mode = live ? 'live' : 'test';
  function call(method, path, params) {
    calls.push({ method, path, params });
    if (refuse?.(method, path)) throw new StripeError(500, 'A pretend outage');
    if (method === 'post' && path === '/v1/checkout/sessions') {
      const id = `cs_${mode}_${String(++n).padStart(4, '0')}x`;
      // (Through the form encoding, numbers arrive as text.)
      const lines = params.line_items.map((l) => Number(l.price_data.unit_amount) * Number(l.quantity));
      const ship = Number(params.shipping_options?.[0]?.shipping_rate_data.fixed_amount.amount ?? 0);
      const s = {
        id, object: 'checkout.session', livemode: live, created: clock++,
        url: `https://checkout.stripe.com/c/pay/${id}`,
        status: 'open', payment_status: 'unpaid', payment_intent: null,
        amount_total: lines.reduce((a, b) => a + b, 0) + ship,
        metadata: { ...params.metadata },
        success_url: params.success_url.replace('{CHECKOUT_SESSION_ID}', id),
        cancel_url: params.cancel_url,
        params,
        customer_details: null, collected_information: null,
      };
      sessions.set(id, s);
      return s;
    }
    const one = path.match(/^\/v1\/checkout\/sessions\/(\w+)$/);
    if (method === 'get' && one) {
      const s = sessions.get(one[1]);
      if (!s) throw new StripeError(404, `No such checkout.session: '${one[1]}'`);
      return s;
    }
    if (method === 'get' && path === '/v1/checkout/sessions') {
      let all = [...sessions.values()].sort((a, b) => b.created - a.created);
      if (params?.status) all = all.filter((s) => s.status === params.status);
      const gte = Number(params?.created?.gte ?? 0);
      all = all.filter((s) => s.created >= gte);
      if (params?.starting_after) all = all.slice(all.findIndex((s) => s.id === params.starting_after) + 1);
      const limit = Number(params?.limit ?? 10);
      return { object: 'list', data: all.slice(0, limit), has_more: all.length > limit };
    }
    const intent = path.match(/^\/v1\/payment_intents\/(\w+)$/);
    if (method === 'post' && intent) {
      const pi = intents.get(intent[1]);
      if (!pi) throw new StripeError(404, `No such payment_intent: '${intent[1]}'`);
      if (params?.description != null) pi.description = params.description;
      Object.assign(pi.metadata, params?.metadata);
      return pi;
    }
    throw new StripeError(404, `Unrecognized request URL (${method} ${path})`);
  }
  // The buyer pays (or the payment is still on its way: paid false).
  function pay(id, { paid = true, name = 'Ada Example', email = 'ada@example.test', address } = {}) {
    const s = sessions.get(id);
    const a = address ?? { line1: 'Testgasse 1', line2: null, postal_code: '1010', city: 'Wien', state: null, country: 'AT' };
    const data = s.params.payment_intent_data ?? {};
    const pi = { id: id.replace(/^cs_/, 'pi_'), object: 'payment_intent', description: data.description ?? null, metadata: { ...data.metadata } };
    intents.set(pi.id, pi);
    s.status = 'complete';
    s.payment_status = paid ? 'paid' : 'unpaid';
    s.payment_intent = pi.id;
    s.customer_details = { email, name, address: a, phone: null };
    s.collected_information = { shipping_details: { name, address: a } };
    return s;
  }
  return {
    call, pay, sessions, intents, calls,
    // The payment made for a session, once paid.
    intentOf: (id) => intents.get(sessions.get(id)?.payment_intent),
    tick: (sec) => { clock += sec; },
    get now() { return clock; },
    set refuse(fn) { refuse = fn; },
  };
}

// The server's env: what server/worker.js gives the logic from Cloudflare
// (Stripe through fetch, the database), here in memory. `rows`: the
// database's orders, each with its number and whether it is marked (on
// Stripe's payment).
export function fakeEnv({ stripe = fakeStripe(), key = 'sk_test_fake', list = TODAY, sites = [SITE] } = {}) {
  const rows = [];
  const logs = [];
  const use = { stripe: 0, db: 0 };     // calls out, as Cloudflare counts them
  const find = (session) => rows.find((r) => r.session === session);
  const env = {
    key,
    sites,
    stripe: async (method, path, params) => { use.stripe++; return stripe.call(method, path, params); },
    list: async () => structuredClone(typeof list === 'function' ? list() : list),
    orders: {
      async known(sessions) {
        use.db++;
        return new Map(rows.filter((r) => sessions.includes(r.session)).map((r) => [r.session, { number: r.number, marked: r.marked }]));
      },
      // As worker.js: add it, or else look it up.
      async save(row) {
        use.db++;
        const had = find(row.session);
        if (had) {
          use.db++;
          return { number: had.number, marked: had.marked, fresh: false };
        }
        const number = rows.reduce((m, r) => Math.max(m, r.number), 0) + 1;
        rows.push({ number, ...row, marked: false });
        return { number, marked: false, fresh: true };
      },
      async mark(session) {
        use.db++;
        const r = find(session);
        if (r) r.marked = true;
      },
    },
    now: () => stripe.now * 1000,
    log: (e) => logs.push(String(e?.message ?? e)),
  };
  return { env, stripe, rows, logs, use };
}

// Stripe's form encoding, read back (a[b][0]=v → nested objects and lists).
export function parseForm(text) {
  const root = {};
  for (const pair of text.split('&').filter(Boolean)) {
    const [k, v = ''] = pair.split('=').map((x) => decodeURIComponent(x.replace(/\+/g, ' ')));
    const keys = k.replace(/\]/g, '').split('[');
    let o = root;
    keys.forEach((key, i) => {
      if (i === keys.length - 1) o[key] = v;
      else o = o[key] ??= {};
    });
  }
  const lists = (o) => {
    if (!o || typeof o !== 'object') return o;
    const ks = Object.keys(o);
    for (const k of ks) o[k] = lists(o[k]);
    return ks.length && ks.every((k, i) => k === String(i)) ? ks.map((k) => o[k]) : o;
  };
  return lists(root);
}

// An order as the page sends it.
export const order = (over = {}) => ({
  front: { upper: 'trashin', center: 'find-out', bottom: 'stupid' },
  back: null, colour: 'black', size: 'M', region: 'eu', credits: 0, gift: false, ...over,
});

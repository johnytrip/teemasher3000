// The shop's server, Cloudflare's side (decision 82): the game's requests,
// the database (D1) and the 10-minute check, handed to the logic in main.js.
// The owner deploys it from this folder with `npx wrangler deploy` (README,
// "The shop's server"); wrangler.toml holds its settings.
//
//   STRIPE_SECRET_KEY  a secret, set with `npx wrangler secret put STRIPE_SECRET_KEY`:
//                      Stripe's secret key (sk_test_… first, sk_live_… to go live)
//   SITES              the game's addresses, comma-separated (wrangler.toml)
//   DB                 the orders: a D1 database, made by the first deploy
import { handle, checkRecent, status, formOf, COLUMNS, STRIPE_VERSION, StripeError } from './main.js';
import { SITE } from '../src/shop.js';

const STRIPE_API = 'https://api.stripe.com';
const MAX_BODY = 20000;             // characters: an order is well under 1000

// One table, made the first time it is needed. Each order's number is its
// row's: the next after the highest so far.
const SCHEMA = `CREATE TABLE IF NOT EXISTS orders (
  number INTEGER PRIMARY KEY,
  session TEXT NOT NULL UNIQUE,
  paid TEXT NOT NULL,
  status TEXT NOT NULL,
  size TEXT, colour TEXT,
  front_upper TEXT, front_center TEXT, front_bottom TEXT,
  back_upper TEXT, back_center TEXT, back_bottom TEXT,
  shipping TEXT, total TEXT, credits TEXT, mode TEXT,
  marked INTEGER NOT NULL DEFAULT 0
)`;
let made = false;
async function ready(db) {
  if (made) return;
  await db.prepare(SCHEMA).run();
  made = true;
}

// The orders, in D1. `marked`: the order number is on Stripe's payment.
function ordersOf(db) {
  const find = (session) => db.prepare('SELECT number, marked FROM orders WHERE session = ?1').bind(session).first();
  const known = (r) => ({ number: r.number, marked: !!r.marked });
  return {
    // What the database holds for these payments: Map session → { number, marked }.
    async known(sessions) {
      if (!sessions.length) return new Map();
      await ready(db);
      const { results } = await db.prepare(`SELECT session, number, marked FROM orders WHERE session IN (${sessions.map((_, i) => `?${i + 1}`).join(', ')})`)
        .bind(...sessions).all();
      return new Map(results.map((r) => [r.session, known(r)]));
    },
    // A paid order, once: { number, marked, fresh }. Added in one step (a
    // payment already there adds nothing), or else looked up.
    async save(row) {
      await ready(db);
      const added = await db.prepare(`INSERT INTO orders (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map((_, i) => `?${i + 1}`).join(', ')})
        ON CONFLICT (session) DO NOTHING RETURNING number`).bind(...COLUMNS.map((k) => row[k] ?? null)).first();
      if (added) return { number: added.number, marked: false, fresh: true };
      return { ...known(await find(row.session)), fresh: false };
    },
    async mark(session) {
      await db.prepare('UPDATE orders SET marked = 1 WHERE session = ?1').bind(session).run();
    },
  };
}

function shopOf(env) {
  const key = (env.STRIPE_SECRET_KEY || '').trim();
  return {
    key,
    sites: (env.SITES || SITE).split(',').map((s) => s.trim()).filter(Boolean),
    async stripe(method, path, params) {
      if (!key) throw new Error('No Stripe key yet: npx wrangler secret put STRIPE_SECRET_KEY');
      const q = params ? formOf(params) : '';
      const get = method === 'get';
      const r = await fetch(`${STRIPE_API}${path}${get && q ? `?${q}` : ''}`, {
        method: method.toUpperCase(),
        headers: {
          Authorization: `Bearer ${key}`,
          'Stripe-Version': STRIPE_VERSION,
          ...(get ? {} : { 'Content-Type': 'application/x-www-form-urlencoded' }),
        },
        body: get ? undefined : q,
      });
      const text = await r.text();
      let body = null;
      try { body = text ? JSON.parse(text) : {}; } catch { /* below */ }
      if (!r.ok || !body) throw new StripeError(r.status, body?.error?.message || text.slice(0, 200));
      return body;
    },
    // The shop's list, as the site serves it now.
    async list(site) {
      const r = await fetch(`${site}designs/designs.json?at=${Date.now()}`);
      if (r.status !== 200) throw new Error(`designs.json: ${r.status}`);
      return r.json();
    },
    orders: ordersOf(env.DB),
    now: () => Date.now(),
    log: (err) => console.error(err?.stack ?? String(err)),
  };
}

const json = (body, headers, status = 200) => new Response(`${JSON.stringify(body, null, 2)}\n`, {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
});

export default {
  // The game's requests: { do: 'checkout' | 'paid', … } as text, a "simple"
  // request that browsers send without asking first. Only the game's own
  // pages get an answer they can read.
  async fetch(request, env) {
    const shop = shopOf(env);
    const origin = request.headers.get('Origin');
    const ours = !!origin && shop.sites.some((s) => URL.canParse(s) && new URL(s).origin === origin);
    const cors = ours ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : { Vary: 'Origin' };
    if (new URL(request.url).pathname !== '/') return json({ error: 'Not here.' }, cors, 404);
    if (request.method === 'GET') return json(await status(shop), cors);
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: ours ? 204 : 403,
        headers: ours ? { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } : cors,
      });
    }
    if (request.method !== 'POST') return json({ error: 'Not here.' }, cors, 405);
    if (!ours) return json({ error: 'This page can\'t order from this shop.' }, cors, 403);
    const tooBig = { error: 'The shop didn\'t understand that.' };
    if (Number(request.headers.get('Content-Length')) > MAX_BODY) return json(tooBig, cors, 413);
    const body = await request.text();
    if (body.length > MAX_BODY) return json(tooBig, cors, 413);
    return json(await handle(body, shop), cors);
  },

  // Every 10 minutes (wrangler.toml): paid orders the page didn't report.
  async scheduled(controller, env) {
    const shop = shopOf(env);
    if (!shop.key) return;
    try {
      const n = await checkRecent(shop);
      if (n) console.log(`Recorded ${n} paid order${n === 1 ? '' : 's'} the page hadn't reported.`);
    } catch (err) {
      shop.log(err);
    }
  },
};

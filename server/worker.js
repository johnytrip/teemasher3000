// The shop's server, Cloudflare's side (decision 82): the game's requests,
// the database (D1, store.js) and the 10-minute check, handed to the logic
// in main.js.
// The owner deploys it from this folder with `npx wrangler deploy` (README,
// "The shop's server"); wrangler.toml holds its settings.
//
//   STRIPE_SECRET_KEY  a secret, set with `npx wrangler secret put STRIPE_SECRET_KEY`:
//                      Stripe's secret key (sk_test_… first, sk_live_… to go live)
//   SITES              the game's addresses, comma-separated (wrangler.toml)
//   DB                 the orders and codes: a D1 database, made by the first deploy
//   SELLER_NAME, SELLER_ADDRESS, SELLER_ID, SELLER_EMAIL, SELLER_PHONE, SELLER_VAT_NOTE
//                      the seller's details for the terms page, set like the key
//                      (decision 88; main.js SELLER)
import { handle, checkRecent, status, formOf, sellerOf, STRIPE_VERSION, StripeError } from './main.js';
import { storeOf } from './store.js';
import { SITE } from '../src/shop.js';

const STRIPE_API = 'https://api.stripe.com';
const MAX_BODY = 20000;             // characters: an order is well under 1000

// The tables are made once in each of Cloudflare's instances of the server.
const made = { done: false };

function shopOf(env) {
  const key = (env.STRIPE_SECRET_KEY || '').trim();
  return {
    key,
    sites: (env.SITES || SITE).split(',').map((s) => s.trim()).filter(Boolean),
    seller: sellerOf(env),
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
    ...storeOf(env.DB, made),
    now: () => Date.now(),
    log: (err) => console.error(err?.stack ?? String(err)),
  };
}

const json = (body, headers, status = 200) => new Response(`${JSON.stringify(body, null, 2)}\n`, {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
});

export default {
  // The game's requests: { do: 'checkout' | 'paid' | 'codes' | 'gift' | 'seller', … } as text, a "simple"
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

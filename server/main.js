// The shop's server (step 16, decision 82): a small program on the owner's
// Cloudflare account, deployed from this folder (README, "The shop's
// server"). It makes Stripe's payment page for exactly the tee in the review.
// Once the buyer has paid, it gives the order its number (TM-0001), keeps it
// in its database and writes it on the payment in Stripe, where the owner
// reads what to print and where to send it (decisions 72, 73, 76). The prices
// are the game's own (src/pricing.js), worked out again here from the shop's
// live list of designs, so a changed page can't lower them. Stripe's secret
// key lives in Cloudflare's settings, never in the site.
//
// This file is the logic, with no Cloudflare service in it: they come in as
// `env` (worker.js passes Cloudflare's; the tests a pretend Stripe and
// database, test/fake-shop.mjs).
import { readList, SLOTS, SLOT_NAMES } from '../src/catalog.js';
import { quote, REGIONS, euro } from '../src/pricing.js';
import { COLOURS, SIZES } from '../src/shop.js';
import { EU, WORLD } from './countries.js';

export const STRIPE_VERSION = '2026-11-18.endive';
export const SHOP = 'teemasher';          // marks this shop's payments in Stripe
export const STATUSES = ['To print', 'Printed', 'Sent', 'Refunded'];
// An order in the server's database (worker.js), besides its number. No
// name, address or email: Stripe keeps those, with the payment.
export const COLUMNS = [
  'session', 'paid', 'status', 'size', 'colour',
  'front_upper', 'front_center', 'front_bottom', 'back_upper', 'back_center', 'back_bottom',
  'shipping', 'total', 'credits', 'mode',
];
// Orders the 10-minute check takes on in one run. Cloudflare's free plan
// allows a run 50 calls out (to Stripe and to the database); the rest wait
// for the next run.
export const PER_RUN = 10;

export const orderName = (n) => `TM-${String(n).padStart(4, '0')}`;

// Said to the buyer as it is. Anything else is logged, and the buyer told
// that the shop had a problem.
export class OrderError extends Error {}
// Stripe said no: its status and message, for the log.
export class StripeError extends Error {
  constructor(status, message) {
    super(`Stripe ${status}: ${message}`);
    this.status = status;
  }
}

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const isLive = (key) => /^(sk|rk)_live_/.test(key || '');

// Form encoding, Stripe's way: line_items[0][price_data][currency]=eur.
export function formOf(obj, prefix = '', out = []) {
  for (const k of Object.keys(obj)) {
    const v = obj[k];
    if (v == null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') formOf(v, key, out);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out.join('&');
}

/**
 * An order from the page, checked against the shop's list (designs.json):
 * { front: { upper, center, bottom } (design ids, null for empty), back
 * (the same, or null), colour, size, region, credits, gift }. Returns the
 * designs, the colour and size, and the quote. Throws OrderError.
 */
export function checkOrder(o, list) {
  let cat;
  try {
    cat = readList(list);
  } catch {
    throw new OrderError('The shop\'s designs could not load. Nothing was charged. Try again in a minute.');
  }
  if (!o || typeof o !== 'object') throw new OrderError('No order came through.');
  const colour = COLOURS.find((c) => c.id === o.colour);
  const size = SIZES.find((s) => s.id === o.size);
  if (!colour) throw new OrderError('Pick a colour for the tee.');
  if (!size) throw new OrderError('Pick a size.');
  if (typeof o.region !== 'string' || !has(REGIONS, o.region)) throw new OrderError('Pick where the tee goes.');

  // Every piece must be on offer, where it is, now. A row that may not be
  // left empty needs one.
  const byId = new Map(cat.designs.map((d) => [d.id, d]));
  const changed = () => new OrderError('The designs have changed since this page loaded. Reload the page to see them.');
  const sideOf = (slots) => {
    if (!slots || typeof slots !== 'object') throw changed();
    const out = {};
    for (const s of SLOTS) {
      const id = has(slots, s) ? slots[s] : null;
      const row = cat.rows[s];
      if (id === null) {
        if (row && !row.blank) throw changed();
        out[s] = null;
      } else {
        if (typeof id !== 'string' || !row || !row.ids.includes(id)) throw changed();
        out[s] = byId.get(id);
      }
    }
    return out;
  };
  const front = sideOf(o.front);
  const back = o.back ? sideOf(o.back) : null;
  const credits = Number.isInteger(o.credits) && o.credits > 0 ? o.credits : 0;
  const q = quote({ parts: front, back, colour: colour.name, region: o.region, credits, gift: o.gift === true });
  if (!q.ok) throw new OrderError(q.problems[0]);
  return { front, back, colour, size, region: o.region, q };
}

// A side's design ids and names, upper|center|bottom (empty: no piece), for
// the payment's notes. Names are cut at 100 characters (Stripe keeps 500).
const idsOf = (side) => (side ? SLOTS.map((s) => side[s]?.id ?? '').join('|') : '');
const namesOf = (side) => (side ? SLOTS.map((s) => (side[s]?.name ?? '').replace(/\|/g, '/').slice(0, 100)).join('|') : '');

// …and read back: the names, upper to bottom ('' for an empty row).
const sideNames = (m, k) => {
  const ids = (m[k] ?? '').split('|');
  const names = (m[`${k}_names`] ?? '').split('|');
  return SLOTS.map((s, i) => (ids[i] ? names[i] || ids[i] : ''));
};

/**
 * What to print, in one line, from a payment's notes: "M · Black · Front:
 * Keep Trashin' / – / Play Stupid · Back: none" (each side upper / center /
 * bottom). It is the payment's description in Stripe, where the owner reads
 * the order.
 */
export function printLine(m) {
  const colour = COLOURS.find((c) => c.id === m.colour)?.name ?? m.colour ?? '';
  const side = (k) => sideNames(m, k).map((n) => n || '–').join(' / ');
  return [m.size ?? '', colour, `Front: ${side('front')}`, `Back: ${m.back ? side('back') : 'none'}`].join(' · ');
}

/**
 * Stripe's payment page for a checked order (Checkout Session parameters).
 * `back`: the game's address, where the buyer returns. Free pieces (credits,
 * a gift) are lines at €0, so Stripe's total is the quote's.
 */
export function sessionParams(c, back) {
  const { q } = c;
  const item = (name, cents, description) => ({
    quantity: 1,
    price_data: { currency: 'eur', unit_amount: cents, product_data: { name, description: description || null } },
  });
  const items = [];
  const garment = q.lines.find((l) => l.kind === 'garment');
  items.push(item(`T-shirt · ${c.colour.name} · ${c.size.id}`, garment.cents, '100% organic cotton, made in the EU. Printed to order.'));
  for (const l of q.lines) {
    if (l.kind !== 'part') continue;
    const where = q.hasBack ? `${l.side === 'back' ? 'Back' : 'Front'} ${SLOT_NAMES[l.part].toLowerCase()}` : SLOT_NAMES[l.part];
    items.push(item(`${where} · ${l.label}${l.free ? ' (free)' : ''}`, l.free ? 0 : l.cents, l.artist ? `by ${l.artist}` : null));
  }
  const ship = q.lines.find((l) => l.kind === 'shipping');
  const sum = items.reduce((t, i) => t + i.price_data.unit_amount, 0) + ship.cents;
  if (sum !== q.total) throw new Error(`the payment's lines (${sum}) aren't the quote's total (${q.total})`);

  const meta = {
    shop: SHOP,
    size: c.size.id,
    colour: c.colour.id,
    region: c.region,
    front: idsOf(c.front),
    front_names: namesOf(c.front),
    back: idsOf(c.back),
    back_names: namesOf(c.back),
    credits: String(q.creditsUsed),
    gift: q.giftUsed ? '1' : '0',
    total: String(q.total),
  };
  for (const k of Object.keys(meta)) if (meta[k] === '') delete meta[k];
  const join = back.includes('?') ? '&' : '?';
  return {
    mode: 'payment',
    submit_type: 'pay',
    success_url: `${back}${join}paid={CHECKOUT_SESSION_ID}`,
    cancel_url: `${back}${join}unpaid=1`,
    line_items: items,
    // Cards (Apple Pay and Google Pay are cards here) and Stripe's Link:
    // paid at once. Ways to pay that take days to clear are left out, as a
    // tee is printed once it is paid.
    allowed_payment_method_types: ['card', 'link'],
    shipping_address_collection: { allowed_countries: c.region === 'eu' ? EU : WORLD },
    shipping_options: [{
      shipping_rate_data: { type: 'fixed_amount', display_name: ship.label, fixed_amount: { amount: ship.cents, currency: 'eur' } },
    }],
    metadata: meta,
    payment_intent_data: {
      description: `TeeMasher 3000 · ${printLine(meta)}`,
      metadata: meta,
    },
  };
}

// The site the request comes from, if it is one of the shop's.
const siteOf = (back, env) => env.sites.find((s) => typeof back === 'string' && back.startsWith(s));

/**
 * { do: 'checkout', order, back } → { url, id }: Stripe's payment page.
 * `back` (the page's address) must be one of the shop's sites; the buyer
 * returns to that site's own address, whatever else `back` says.
 */
export async function checkout(req, env) {
  const site = siteOf(req.back, env);
  if (!site) throw new OrderError('This page can\'t order from this shop.');
  const c = checkOrder(req.order, await env.list(site));
  // Credits and gifts are still kept on the buyer's device (until step 16c),
  // so only a test payment may use them.
  if (isLive(env.key) && (c.q.creditsUsed || c.q.giftUsed)) {
    throw new OrderError('Credits and gifts can\'t be used in the shop yet.');
  }
  const s = await env.stripe('post', '/v1/checkout/sessions', sessionParams(c, site));
  return { url: s.url, id: s.id };
}

/** { do: 'paid', session } → { paid, order } once Stripe has the money. */
export async function paid(req, env) {
  const id = typeof req.session === 'string' ? req.session : '';
  if (!/^cs_(test|live)_\w+$/.test(id)) throw new OrderError('No such payment.');
  const s = await env.stripe('get', `/v1/checkout/sessions/${id}`);
  if (s.metadata?.shop !== SHOP) throw new OrderError('No such payment.');
  if (s.payment_status !== 'paid') return { paid: false, status: s.status };
  return { paid: true, order: (await record(s, env)).order };
}

// A paid payment as the server keeps it (COLUMNS).
export function rowOf(s, env) {
  const m = s.metadata ?? {};
  const front = sideNames(m, 'front');
  const back = m.back ? sideNames(m, 'back') : ['', '', ''];
  const credits = Number(m.credits) || 0;
  return {
    session: s.id,
    paid: new Date(env.now()).toISOString().replace(/\.\d+Z$/, 'Z'),
    status: STATUSES[0],
    size: m.size ?? '',
    colour: COLOURS.find((c) => c.id === m.colour)?.name ?? m.colour ?? '',
    front_upper: front[0], front_center: front[1], front_bottom: front[2],
    back_upper: back[0], back_center: back[1], back_bottom: back[2],
    shipping: has(REGIONS, m.region || '') ? REGIONS[m.region].name : m.region ?? '',
    total: euro(s.amount_total ?? 0),
    credits: [credits ? (credits === 1 ? '1 credit' : `${credits} credits`) : '', m.gift === '1' ? 'a gift' : ''].filter(Boolean).join(', '),
    mode: s.livemode ? 'live' : 'test',
  };
}

/**
 * A paid payment, recorded once: it gets the next order number (a second
 * call for the same payment gives back its number), and the number goes on
 * the payment in Stripe, with what to print. `had`: what the database
 * already holds for it ({ number, marked }), if that was looked up. Returns
 * { order, fresh }.
 */
export async function record(s, env, had = null) {
  const saved = had ? { ...had, fresh: false } : await env.orders.save(rowOf(s, env));
  const order = orderName(saved.number);
  if (!saved.marked) {
    try {
      const pi = typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id;
      if (/^pi_\w+$/.test(pi || '')) {
        await env.stripe('post', `/v1/payment_intents/${pi}`, { description: `${order} · ${printLine(s.metadata ?? {})}`, metadata: { order } });
      }
      await env.orders.mark(s.id);
    } catch (err) {
      env.log?.(err);            // the order is kept; the 10-minute check tries again
    }
  }
  return { order, fresh: saved.fresh };
}

/**
 * Every 10 minutes: payments of the last few days that went through but
 * aren't recorded (the buyer closed the page before coming back, or the
 * payment took time), or whose number isn't on Stripe's payment yet. At most
 * PER_RUN of them in a run. Returns how many it recorded.
 */
export async function checkRecent(env, { days = 3 } = {}) {
  const since = Math.floor(env.now() / 1000) - days * 86400;
  let after = null;
  let fresh = 0;
  let left = PER_RUN;
  for (let page = 0; page < 5 && left > 0; page++) {
    const res = await env.stripe('get', '/v1/checkout/sessions', { status: 'complete', created: { gte: since }, limit: 100, starting_after: after });
    const ours = res.data.filter((s) => s.metadata?.shop === SHOP && s.payment_status === 'paid');
    const known = await env.orders.known(ours.map((s) => s.id));
    for (const s of ours) {
      const had = known.get(s.id);
      if (had?.marked) continue;
      if (left <= 0) break;
      left--;
      if ((await record(s, env, had ?? null)).fresh) fresh++;
    }
    if (!res.has_more || !res.data.length) break;
    after = res.data[res.data.length - 1].id;
  }
  return fresh;
}

/** A request from the page (its body as text) → the answer. */
export async function handle(body, env) {
  let req = null;
  try {
    req = JSON.parse(body);
    if (req?.do === 'checkout') return await checkout(req, env);
    if (req?.do === 'paid') return await paid(req, env);
    return { error: 'The shop didn\'t understand that.' };
  } catch (err) {
    if (err instanceof OrderError) return { error: err.message };
    env.log?.(err);
    return {
      error: req?.do === 'paid'
        ? 'The shop couldn\'t check the payment just now. Reload the page in a minute.'
        : 'The shop had a problem. Nothing was charged. Try again in a minute.',
    };
  }
}

/** Opened in a browser: is the shop set up, and does Stripe take its key? */
export async function status(env) {
  const shop = 'TeeMasher 3000';
  if (!env.key) return { shop, stripe: 'no key yet' };
  const mode = isLive(env.key) ? 'live' : 'test';
  try {
    await env.stripe('get', '/v1/checkout/sessions', { limit: 1 });
    return { shop, stripe: `${mode} mode, the key works` };
  } catch (err) {
    env.log?.(err);
    return { shop, stripe: `${mode} key, but Stripe ${err instanceof StripeError ? `refused it (${err.status})` : 'didn\'t answer'}` };
  }
}

// The order sheet's script (step 16): the shop's back end, in a Google Sheet
// the owner keeps. It makes Stripe's payment page for exactly the tee in the
// review, and writes each paid order into the sheet and the owner's email as
// a print slip (decisions 72, 73, 76). The prices are the game's own
// (src/pricing.js), worked out again here from the shop's live list of
// designs, so a changed page can't lower them. Stripe's secret key lives in
// the script's settings, never in the site.
//
// This file is the logic, with no Google service in it: they come in as
// `env` (sheet/apps-script.js passes Google's; the tests a pretend Stripe
// and sheet). `npm run sheet` builds both into sheet/Code.gs, which the
// owner pastes into the sheet (README, "The order sheet").
import { readList, SLOTS, SLOT_NAMES } from '../src/catalog.js';
import { quote, REGIONS, euro } from '../src/pricing.js';
import { COLOURS, SIZES } from '../src/shop.js';
import { EU, WORLD } from './countries.js';

export const STRIPE_VERSION = '2026-11-18.endive';
export const SHOP = 'teemasher';          // marks this shop's payments in Stripe
export const STATUSES = ['To print', 'Printed', 'Sent', 'Refunded'];
export const HEADERS = [
  'Order', 'Paid', 'Status', 'Size', 'Colour',
  'Front upper', 'Front center', 'Front bottom', 'Back upper', 'Back center', 'Back bottom',
  'Name', 'Address', 'Country', 'Email', 'Total', 'Shipping', 'Credits', 'Stripe', 'Mode',
];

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
      description: `TeeMasher 3000 · ${c.colour.name} · ${c.size.id} · ${items.length - 1} ${items.length === 2 ? 'piece' : 'pieces'}`,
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
export function checkout(req, env) {
  const site = siteOf(req.back, env);
  if (!site) throw new OrderError('This page can\'t order from this shop.');
  const c = checkOrder(req.order, env.list(site));
  // Credits and gifts are still kept on the buyer's device (until step 16c),
  // so only a test payment may use them.
  if (isLive(env.key) && (c.q.creditsUsed || c.q.giftUsed)) {
    throw new OrderError('Credits and gifts can\'t be used in the shop yet.');
  }
  const s = env.stripe('post', '/v1/checkout/sessions', sessionParams(c, site));
  return { url: s.url, id: s.id };
}

/** { do: 'paid', session } → { paid, order } once Stripe has the money. */
export function paid(req, env) {
  const id = typeof req.session === 'string' ? req.session : '';
  if (!/^cs_(test|live)_\w+$/.test(id)) throw new OrderError('No such payment.');
  const s = env.stripe('get', `/v1/checkout/sessions/${id}`);
  if (s.metadata?.shop !== SHOP) throw new OrderError('No such payment.');
  if (s.payment_status !== 'paid') return { paid: false, status: s.status };
  return { paid: true, order: record(s, env).order };
}

const sideNames = (m, k) => {
  const ids = (m[k] ?? '').split('|');
  const names = (m[`${k}_names`] ?? '').split('|');
  return SLOTS.map((s, i) => (ids[i] ? names[i] || ids[i] : ''));
};

// A paid payment as a row of the order sheet.
export function rowOf(s, number, env) {
  const m = s.metadata ?? {};
  const ship = s.collected_information?.shipping_details ?? s.shipping_details ?? null;
  const a = ship?.address ?? s.customer_details?.address ?? {};
  const credits = Number(m.credits) || 0;
  return {
    order: `TM-${String(number).padStart(4, '0')}`,
    paid: env.format(env.now()),
    status: STATUSES[0],
    size: m.size ?? '',
    colour: COLOURS.find((c) => c.id === m.colour)?.name ?? m.colour ?? '',
    front: sideNames(m, 'front'),
    back: m.back ? sideNames(m, 'back') : ['', '', ''],
    name: ship?.name ?? s.customer_details?.name ?? '',
    address: [a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(' '), a.state].filter(Boolean).join('\n'),
    country: a.country ?? '',
    email: s.customer_details?.email ?? '',
    total: euro(s.amount_total ?? 0),
    shipping: has(REGIONS, m.region || '') ? REGIONS[m.region].name : m.region ?? '',
    credits: [credits ? (credits === 1 ? '1 credit' : `${credits} credits`) : '', m.gift === '1' ? 'a gift' : ''].filter(Boolean).join(', '),
    stripe: s.id,
    mode: s.livemode ? 'live' : 'test',
  };
}
export const valuesOf = (r) => [
  r.order, r.paid, r.status, r.size, r.colour, ...r.front, ...r.back,
  r.name, r.address, r.country, r.email, r.total, r.shipping, r.credits, r.stripe, r.mode,
];

// The owner's email for an order: what to print, for whom, where to send it.
export function slipOf(r, sheetUrl = '') {
  const hasBack = r.back.some(Boolean);
  const pieces = [...r.front, ...r.back].filter(Boolean).length;
  const side = (names) => SLOTS.map((s, i) => `  ${SLOT_NAMES[s]}: ${names[i] || '(empty)'}`).join('\n');
  const lines = [
    `New paid order ${r.order}, ${r.paid}.${r.mode === 'test' ? ' A TEST payment: don\'t print it.' : ''}`,
    '',
    'PRINT',
    `T-shirt: ${r.colour}, size ${r.size}`,
    hasBack ? 'Front' : 'Front (no back)',
    side(r.front),
    ...(hasBack ? ['Back', side(r.back)] : []),
    '',
    'SEND TO',
    r.name,
    r.address,
    r.country,
    '',
    `Buyer's email: ${r.email}`,
    `Paid: ${r.total}, shipping ${r.shipping}${r.credits ? `, used ${r.credits}` : ''}`,
    `Stripe: ${r.stripe}`,
    ...(sheetUrl ? ['', `The order sheet: ${sheetUrl}`] : []),
  ];
  return {
    subject: `${r.mode === 'test' ? '[TEST] ' : ''}Order ${r.order}: ${r.size} · ${r.colour} · ${pieces} ${pieces === 1 ? 'piece' : 'pieces'}${hasBack ? ', front and back' : ''}`,
    text: `${lines.join('\n')}\n`,
  };
}

/**
 * Writes a paid payment into the sheet and emails the slip, once: a second
 * call for the same payment gives back its order number. Returns { order,
 * fresh }.
 */
export function record(s, env) {
  return env.withLock(() => {
    const had = env.orders.find(s.id);
    if (had) return { order: had, fresh: false };
    const r = rowOf(s, env.nextNumber(), env);
    env.orders.add(r);
    try {
      const slip = slipOf(r, env.sheetUrl);
      env.mail(slip.subject, slip.text);
    } catch (err) {
      env.log?.(err);            // the row is there; the email is the extra
    }
    return { order: r.order, fresh: true };
  });
}

/**
 * Every few minutes: payments of the last few days that went through but
 * aren't in the sheet (the buyer closed the page before coming back, or the
 * payment took time). Returns how many it wrote.
 */
export function checkRecent(env, { days = 3 } = {}) {
  const since = Math.floor(env.now() / 1000) - days * 86400;
  let after = null;
  let fresh = 0;
  for (let page = 0; page < 20; page++) {
    const res = env.stripe('get', '/v1/checkout/sessions', { status: 'complete', created: { gte: since }, limit: 100, starting_after: after });
    for (const s of res.data) {
      if (s.metadata?.shop === SHOP && s.payment_status === 'paid' && record(s, env).fresh) fresh++;
    }
    if (!res.has_more || !res.data.length) break;
    after = res.data[res.data.length - 1].id;
  }
  return fresh;
}

/** A request from the page (its body as text) → the answer. */
export function handle(body, env) {
  let req = null;
  try {
    req = JSON.parse(body);
    if (req?.do === 'checkout') return checkout(req, env);
    if (req?.do === 'paid') return paid(req, env);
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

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
// It keeps the credits and gifts too (step 16c, src/codes.js): a code for
// each credit an order earns, a gift made from a credit, what each code is
// worth now, and each used once, in one payment at a time.
//
// This file is the logic, with no Cloudflare service in it: they come in as
// `env` (worker.js passes Cloudflare's; the tests a pretend Stripe and a
// database of their own, test/fake-shop.mjs).
import { readList, SLOTS, SLOT_NAMES } from '../src/catalog.js';
import { quote, REGIONS, euro, CREDIT_RULES } from '../src/pricing.js';
import { COLOURS, SIZES } from '../src/shop.js';
import { makeCode, readCode, GIFT_DAYS, MAX_CODES } from '../src/codes.js';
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

const DAY = 86_400_000;
// Stripe's payment page stays open at least 30 minutes: a gift goes into one
// only while it has more than that left, and the page closes when the gift
// ends.
const SOON = 35 * 60_000;
// After a gift's 30 days, an hour more for its last payment to be recorded;
// then the giver's credit is back.
const GRACE = 60 * 60_000;
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z');

// Said to the buyer as it is. Anything else is logged, and the buyer told
// that the shop had a problem.
export class OrderError extends Error {}
// Codes the buyer has that can't be used (used, ended, unknown): said to the
// buyer, with what each of them is worth now, for the page to update.
export class CodeError extends OrderError {
  constructor(message, codes) {
    super(message);
    this.codes = codes;
  }
}
// Stripe said no: its status and message, for the log.
export class StripeError extends Error {
  constructor(status, message) {
    super(`Stripe ${status}: ${message}`);
    this.status = status;
  }
}

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const isLive = (key) => /^(sk|rk)_live_/.test(key || '');

// The seller's details for the shop's terms page (decisions 80 and 88):
// settings the owner types into Cloudflare, like Stripe's key (README, "The
// shop's server"), so they stay out of the repository. Each detail, its
// setting's name, and what the status page calls it.
export const SELLER = {
  name: ['SELLER_NAME', 'name'],
  address: ['SELLER_ADDRESS', 'address'],
  id: ['SELLER_ID', 'business ID'],
  email: ['SELLER_EMAIL', 'email'],
  phone: ['SELLER_PHONE', 'phone'],
  note: ['SELLER_VAT_NOTE', 'VAT note'],
};

/** The seller's details from the server's settings: the ones set, trimmed. */
export function sellerOf(settings) {
  const out = {};
  for (const [k, [name]] of Object.entries(SELLER)) {
    const v = typeof settings?.[name] === 'string' ? settings[name].trim().slice(0, 300) : '';
    if (v) out[k] = v;
  }
  return out;
}
const modeOf = (env) => (isLive(env.key) ? 'live' : 'test');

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
 * a gift) are lines at €0, so Stripe's total is the quote's. `codes`: the
 * codes it uses, in its notes; `until`: the end of a gift's 30 days, when the
 * page closes; `now`: the time.
 */
export function sessionParams(c, back, { codes = [], until = null, now = 0 } = {}) {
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
    codes: codes.join(' '),
    earned: String(q.creditsEarned),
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
    // Stripe's longest is a day.
    ...(until ? { expires_at: Math.floor(Math.min(Date.parse(until), now + 23.5 * 3_600_000) / 1000) } : {}),
  };
}

/**
 * The game's addresses from the server's settings (SITES, comma-separated).
 * Each ends with a slash: without one, "…/teemasher3000" would also match
 * "…/teemasher3000-copy/", and the designs list wouldn't be found.
 */
export const sitesOf = (text) => String(text ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  .map((s) => (s.endsWith('/') ? s : `${s}/`));

// The site the request comes from, if it is one of the shop's.
const siteOf = (back, env) => env.sites.find((s) => typeof back === 'string' && back.startsWith(s));

/**
 * A code as the page sees it, from its row in the database (or none):
 * - a credit: { kind: 'credit', state: 'open' | 'lent' | 'used' }; lent, with
 *   its `gift` and that gift's `until`; open again after a gift, with `back`:
 *   'used' (the friend used it) or 'expired' (its 30 days ran out);
 * - a gift: { kind: 'gift', state: 'open' | 'used' | 'expired' }; open, with
 *   its `until`;
 * - { state: 'unknown' }.
 */
export function stateOf(r, now) {
  if (!r) return { state: 'unknown' };
  if (r.kind === 'gift') {
    if (r.used_by != null) return { kind: 'gift', state: 'used' };
    if (!r.until || r.until <= iso(now)) return { kind: 'gift', state: 'expired' };
    return { kind: 'gift', state: 'open', until: r.until };
  }
  if (r.used_by != null) return { kind: 'credit', state: 'used' };
  if (r.lent_as) {
    if (r.gift_used != null) return { kind: 'credit', state: 'open', back: 'used' };
    if (!r.gift_until || r.gift_until <= iso(now - GRACE)) return { kind: 'credit', state: 'open', back: 'expired' };
    return { kind: 'credit', state: 'lent', gift: r.lent_as, until: r.gift_until };
  }
  return { kind: 'credit', state: 'open' };
}

// What to tell the buyer about codes that can't be used: the first.
function sayBad(bad) {
  const st = Object.values(bad)[0];
  if (st.kind === 'gift') return st.state === 'used' ? 'This gift has already been used.' : 'This gift has expired.';
  if (st.kind === 'credit') return st.state === 'lent' ? 'This credit is lent to a friend as a gift.' : 'This credit has already been used.';
  return 'The shop doesn\'t know this code.';
}

/**
 * Codes held for a payment that may be over, asking Stripe: an open one is
 * closed (it can't be paid any more), and a paid one recorded (its codes are
 * used now). Returns the payments that ended unpaid: their codes are free.
 */
async function free(rows, env) {
  const freed = new Set();
  for (const id of new Set(rows.map((r) => r.held_by))) {
    let s = await env.stripe('get', `/v1/checkout/sessions/${id}`);
    if (s.status === 'open') {
      try {
        s = await env.stripe('post', `/v1/checkout/sessions/${id}/expire`);
      } catch (err) {
        env.log?.(err);
        s = await env.stripe('get', `/v1/checkout/sessions/${id}`);     // paid just now?
      }
    }
    if (s.status === 'expired') freed.add(id);
    else if (s.payment_status === 'paid' && s.metadata?.shop === SHOP) await record(s, env);
  }
  return freed;
}

/**
 * The codes an order comes with (`credits`: a list, `gift`: one), each
 * checked: usable now, and a gift with more than half an hour left. Codes
 * still held for an earlier payment are let go if that payment is over.
 * Throws CodeError (a code that can't be used) or OrderError. Returns {
 * credits, gift, until (the gift's end), freed (payments let go) }.
 */
async function codesFor(o, env) {
  const gift = typeof o.gift === 'string' ? readCode(o.gift) : null;
  const sent = Array.isArray(o.credits) ? o.credits.slice(0, CREDIT_RULES.maxUsedPerOrder) : [];
  const credits = [...new Set(sent.map(readCode))];
  if (credits.includes(null) || credits.includes(gift) || (typeof o.gift === 'string' && !gift)) {
    throw new OrderError('A code doesn\'t look right. Reload the page and try again.');
  }
  const all = gift ? [...credits, gift] : credits;
  const out = { credits, gift, until: null, freed: [] };
  if (!all.length) return out;
  const now = env.now();
  const look = async () => {
    const rows = await env.codes.find(all, modeOf(env));
    const bad = {};
    for (const code of all) {
      const st = stateOf(rows.get(code), now);
      const kind = code === gift ? 'gift' : 'credit';
      if (st.kind !== kind) bad[code] = { state: 'unknown' };
      else if (st.state !== 'open') bad[code] = st;
      else if (kind === 'gift' && Date.parse(st.until) - now < SOON) bad[code] = { kind, state: 'expired' };
    }
    if (Object.keys(bad).length) throw new CodeError(sayBad(bad), bad);
    return rows;
  };
  const rows = await look();
  if (gift) out.until = rows.get(gift).until;
  const held = all.map((c) => rows.get(c)).filter((r) => r.held_by);
  if (held.length) {
    const freed = await free(held, env);
    if (held.some((r) => !freed.has(r.held_by))) {
      await look();            // a payment with them went through: they are used now
      throw new OrderError('One of your codes is in another payment just now. Try again in a minute.');
    }
    out.freed = [...freed];
  }
  return out;
}

/**
 * { do: 'checkout', order, back } → { url, id }: Stripe's payment page.
 * `back` (the page's address) must be one of the shop's sites; the buyer
 * returns to that site's own address, whatever else `back` says. The codes
 * the order uses are held for this payment, so they can't go into another
 * one meanwhile.
 */
export async function checkout(req, env) {
  const site = siteOf(req.back, env);
  if (!site) throw new OrderError('This page can\'t order from this shop.');
  if (!req.order || typeof req.order !== 'object') throw new OrderError('No order came through.');
  const codes = await codesFor(req.order, env);
  const c = checkOrder({ ...req.order, credits: codes.credits.length, gift: !!codes.gift }, await env.list(site));
  const use = [...(c.q.giftUsed ? [codes.gift] : []), ...codes.credits.slice(0, c.q.creditsUsed)];
  const now = env.now();
  const s = await env.stripe('post', '/v1/checkout/sessions', sessionParams(c, site, { codes: use, until: c.q.giftUsed ? codes.until : null, now }));
  if (use.length && !(await env.codes.hold(use, s.id, { mode: modeOf(env), freed: codes.freed, back: iso(now - GRACE), soon: iso(now + SOON) }))) {
    try {
      await env.stripe('post', `/v1/checkout/sessions/${s.id}/expire`);
    } catch (err) {
      env.log?.(err);
    }
    throw new OrderError('One of your codes is in another payment just now. Try again in a minute.');
  }
  return { url: s.url, id: s.id };
}

/**
 * { do: 'paid', session } → { paid, order, codes } once Stripe has the
 * money: the order's number, and the credits it earned (codes).
 */
export async function paid(req, env) {
  const id = typeof req.session === 'string' ? req.session : '';
  if (!/^cs_(test|live)_\w+$/.test(id)) throw new OrderError('No such payment.');
  const s = await env.stripe('get', `/v1/checkout/sessions/${id}`);
  if (s.metadata?.shop !== SHOP) throw new OrderError('No such payment.');
  if (s.payment_status !== 'paid') return { paid: false, status: s.status };
  const r = await record(s, env);
  return { paid: true, order: r.order, codes: r.codes };
}

/** { do: 'codes', codes } → { codes: { code: its state } }: what the page's codes are worth now. */
export async function codesNow(req, env) {
  const list = Array.isArray(req.codes) ? req.codes.slice(0, MAX_CODES) : [];
  const codes = [...new Set(list.map(readCode).filter(Boolean))];
  const rows = await env.codes.find(codes, modeOf(env));
  const now = env.now();
  return { codes: Object.fromEntries(codes.map((c) => [c, stateOf(rows.get(c), now)])) };
}

/**
 * { do: 'gift', code } → { gift, until }: a gift for a friend, made from one
 * of the page's credits, which is lent until the gift is used or its 30 days
 * end. Asked again for a lent credit, it gives the same gift.
 */
export async function giveGift(req, env) {
  const code = readCode(req.code);
  if (!code) throw new OrderError('That code doesn\'t look right.');
  const mode = modeOf(env);
  const now = env.now();
  const row = (await env.codes.find([code], mode)).get(code);
  let st = stateOf(row, now);
  if (st.state === 'lent') return { gift: st.gift, until: st.until };
  if (st.kind !== 'credit' || st.state !== 'open') {
    const bad = { [code]: st.kind === 'credit' ? st : { state: 'unknown' } };
    throw new CodeError(sayBad(bad), bad);
  }
  const freed = row.held_by ? await free([row], env) : new Set();
  const gift = makeCode();
  const until = iso(now + GIFT_DAYS * DAY);
  if (await env.codes.lend(code, gift, { mode, made: iso(now), until, freed: [...freed], back: iso(now - GRACE) })) return { gift, until };
  // It changed meanwhile: given already, used, or in a payment.
  st = stateOf((await env.codes.find([code], mode)).get(code), now);
  if (st.state === 'lent') return { gift: st.gift, until: st.until };
  if (st.state === 'open') throw new OrderError('This credit is in a payment just now. Try again in a minute.');
  throw new CodeError(sayBad({ [code]: st }), { [code]: st });
}

// A paid payment as the server keeps it (COLUMNS).
export function rowOf(s, env) {
  const m = s.metadata ?? {};
  const front = sideNames(m, 'front');
  const back = m.back ? sideNames(m, 'back') : ['', '', ''];
  const credits = Number(m.credits) || 0;
  return {
    session: s.id,
    paid: iso(env.now()),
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
 * call for the same payment gives back its number), the codes it used are
 * used up, and the credits it earned are made. The number goes on the
 * payment in Stripe, with what to print. Returns { order, fresh, codes (the
 * credits it earned) }.
 */
export async function record(s, env) {
  const m = s.metadata ?? {};
  const most = CREDIT_RULES.perOrder + CREDIT_RULES.fullSetBonus;
  const n = Math.min(most, Math.max(0, parseInt(m.earned, 10) || 0));
  const saved = await env.orders.save(rowOf(s, env), {
    used: String(m.codes ?? '').split(/\s+/).map(readCode).filter(Boolean),
    earned: Array.from({ length: n }, () => makeCode()),
    mode: s.livemode ? 'live' : 'test',
    made: iso(env.now()),
  });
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
  return { order, fresh: saved.fresh, codes: saved.codes };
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
      if (known.get(s.id)?.marked) continue;
      if (left <= 0) break;
      left--;
      if ((await record(s, env)).fresh) fresh++;
    }
    if (!res.has_more || !res.data.length) break;
    after = res.data[res.data.length - 1].id;
  }
  return fresh;
}

/**
 * Who is asking, for worker.js's limits: the internet address. A home or
 * phone with IPv6 has a whole range of them (its first four groups), so that
 * counts as one.
 */
export function callerOf(ip) {
  if (!ip?.includes(':')) return ip || 'unknown';
  const [head, tail] = ip.split('::');
  const a = head.split(':').filter(Boolean);
  const b = tail ? tail.split(':').filter(Boolean) : [];
  const all = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return all.slice(0, 4).join(':');
}

/** A request from the page (its body as text) → the answer. */
export async function handle(body, env) {
  let req = null;
  try {
    req = JSON.parse(body);
    if (req?.do === 'checkout') return await checkout(req, env);
    if (req?.do === 'paid') return await paid(req, env);
    if (req?.do === 'codes') return await codesNow(req, env);
    if (req?.do === 'gift') return await giveGift(req, env);
    if (req?.do === 'seller') return { seller: env.seller ?? {} };
    return { error: 'The shop didn\'t understand that.' };
  } catch (err) {
    if (err instanceof CodeError) return { error: err.message, codes: err.codes };
    if (err instanceof OrderError) return { error: err.message };
    env.log?.(err);
    if (req?.do === 'paid') return { error: 'The shop couldn\'t check the payment just now. Reload the page in a minute.' };
    if (req?.do === 'checkout') return { error: 'The shop had a problem. Nothing was charged. Try again in a minute.' };
    return { error: 'The shop had a problem. Try again in a minute.' };
  }
}

/**
 * Opened in a browser: is the shop set up? Does Stripe take its key, and
 * are the seller's details for the terms page all there?
 */
export async function status(env) {
  const shop = 'TeeMasher 3000';
  const missing = Object.entries(SELLER).filter(([k]) => !env.seller?.[k]).map(([, [, words]]) => words);
  const seller = missing.length ? `not set yet: ${missing.join(', ')}` : 'all set';
  if (!env.key) return { shop, stripe: 'no key yet', seller };
  const mode = isLive(env.key) ? 'live' : 'test';
  try {
    await env.stripe('get', '/v1/checkout/sessions', { limit: 1 });
    return { shop, stripe: `${mode} mode, the key works`, seller };
  } catch (err) {
    env.log?.(err);
    return { shop, stripe: `${mode} key, but Stripe ${err instanceof StripeError ? `refused it (${err.status})` : 'didn\'t answer'}`, seller };
  }
}

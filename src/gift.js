// Gift codes: a credit given to a friend, as a link that also shows a code.
//
// A code looks like TEE-7K3QM: four random characters and a check character,
// so a mistyped code is caught on the spot. The alphabet leaves out
// characters that are easy to mix up (0/O, 1/I/L).
//
// Prototype limits: there is no server yet, so a code is checked only for
// its shape, and "used" or "sent" is remembered on this device alone. The
// giver getting their credit back when the friend buys needs that server.

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PREFIX = 'TEE-';

function check(body) {
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += (i + 1) * (ALPHABET.indexOf(body[i]) + 1);
  return ALPHABET[sum % ALPHABET.length];
}

export function makeCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const body = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  return PREFIX + body + check(body);
}

// Whatever the friend typed or the link carried → "TEE-XXXXX", or null.
export function normalizeCode(text) {
  if (typeof text !== 'string') return null;
  let t = text.toUpperCase().replace(/[\s-]/g, '');
  if (t.startsWith('TEE')) t = t.slice(3);
  if (t.length !== 5 || [...t].some((c) => !ALPHABET.includes(c))) return null;
  return check(t.slice(0, 4)) === t[4] ? PREFIX + t : null;
}

export function giftLink(code, page) {
  const url = new URL(page);
  url.hash = '';
  url.search = '';
  url.searchParams.set('gift', code);
  return url.toString();
}

const list = (store, key) => {
  try { return JSON.parse(store.get(key) || '[]'); } catch { return []; }
};
const add = (store, key, code) => store.set(key, JSON.stringify([...list(store, key), code]));

// Taking a gift on this device. Returns why not, or 'ok'.
export function redeem(text, store) {
  const code = normalizeCode(text);
  if (!code) return 'invalid';
  if (list(store, 'tm.sent').includes(code)) return 'own';
  if (list(store, 'tm.used').includes(code)) return 'used';
  if (store.get('tm.gift') === code) return 'ok';
  if (store.get('tm.gift')) return 'have';
  if ((parseInt(store.get('tm.orders'), 10) || 0) > 0) return 'not-first';
  store.set('tm.gift', code);
  return 'ok';
}

export const REDEEM_MESSAGES = {
  ok: 'A friend gave you a free piece. It comes off your first order.',
  own: "That's your own gift. Send the link to a friend.",
  used: 'This gift code has already been used.',
  have: 'You already have a gift waiting for your first order.',
  'not-first': 'Gift codes are for a first order.',
  invalid: "That code doesn't look right. Check it and try again.",
};

export const markSent = (store, code) => add(store, 'tm.sent', code);
export const markUsed = (store, code) => add(store, 'tm.used', code);

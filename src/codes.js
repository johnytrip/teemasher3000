// Credit and gift codes for the real shop (step 16c; decisions 74, 83 to 85).
//
// A credit is one free piece, earned with a paid order. A gift is a credit
// given to a friend: one free piece on any order, for 30 days. When the
// friend uses it, or the 30 days end, the giver has the credit back. The
// shop's server (server/) makes every code and knows what it is worth; the
// game keeps the buyer's on their device (wallet.js), and a link moves them.
//
// A code looks like TEE-K7Q3M-PX9R4: nine random characters (about 2^44
// possibilities, too many to guess) and a check character that catches a
// mistyped one at once. The alphabet leaves out characters that are easy to
// mix up (0/O, 1/I/L), like the prototype's shorter gift codes (gift.js).
// Pure: the page and the server share it, and npm test checks it.

export const GIFT_DAYS = 30;
// Codes one link or one question to the server carries, at most.
export const MAX_CODES = 20;

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const RANDOM = 9;

// Each character weighs its place: a wrong character or two swapped
// neighbours change the sum (31 is prime).
function check(body) {
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += (i + 1) * (ALPHABET.indexOf(body[i]) + 1);
  return ALPHABET[sum % ALPHABET.length];
}

const bytes = (n) => crypto.getRandomValues(new Uint8Array(n));

export function makeCode(random = bytes) {
  let body = '';
  while (body.length < RANDOM) {
    for (const b of random(16)) {
      // Bytes from 248 up are skipped, so every character is as likely (248 = 8 × 31).
      if (b < 248 && body.length < RANDOM) body += ALPHABET[b % ALPHABET.length];
    }
  }
  const all = body + check(body);
  return `TEE-${all.slice(0, 5)}-${all.slice(5)}`;
}

// Whatever was typed or a link carried → "TEE-XXXXX-XXXXX", or null.
export function readCode(text) {
  if (typeof text !== 'string' || text.length > 40) return null;
  let t = text.toUpperCase().replace(/[\s-]/g, '');
  if (t.length === 13 && t.startsWith('TEE')) t = t.slice(3);
  if (t.length !== RANDOM + 1 || [...t].some((c) => !ALPHABET.includes(c))) return null;
  if (check(t.slice(0, RANDOM)) !== t[RANDOM]) return null;
  return `TEE-${t.slice(0, 5)}-${t.slice(5)}`;
}

// Several codes, as a link carries them (comma-separated), or typed or
// pasted (a code may have spaces in it; a message may have words around
// them): the good ones, each once, and whether anything didn't read.
export function readCodes(text) {
  const parts = typeof text === 'string' ? text.split(/[,;\n]+/).map((p) => p.trim()).filter(Boolean) : [];
  const read = [];
  let bad = false;
  for (const part of parts) {
    const one = readCode(part);
    if (one) { read.push(one); continue; }
    for (const word of part.split(/\s+/)) {
      const code = readCode(word);
      if (code) read.push(code);
      else bad = true;
    }
  }
  return { codes: [...new Set(read)].slice(0, MAX_CODES), bad };
}

// A link that puts these codes on another phone, or in a friend's hands:
// the game's address with ?code=…. A link from the test shop opens the test
// shop too, so a gift can be tried between two phones.
export function codeLink(codes, page, { test = false } = {}) {
  const url = new URL(page);
  url.hash = '';
  url.search = `code=${codes.join(',')}${test ? '&shop=test' : ''}`;
  return url.toString();
}

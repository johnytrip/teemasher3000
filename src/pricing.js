// The order rules in one place: prices, shipping, credits, artist pay.
// Pure functions, no DOM, so they can be checked on their own (npm test).
// The rules are written up in docs/PLAN.md, section 0b.
import { fullSetOf, hasPiece } from './catalog.js';

export const PRICES = {
  tee: 20,          // blank t-shirt, €
  part: 5,          // each filled design part (Upper, Center, Bottom), €
  shipping: { eu: 5, world: 10 },
};

export const ARTIST_SHARE = { paid: 0.5, free: 0.25 };   // of the part price

export const CREDIT_RULES = {
  // 'launch': credits used and earned don't affect each other (the loop is
  // open on purpose). 'later': an order that uses any credit earns none.
  phase: 'launch',
  perOrder: 1,
  fullSetBonus: 1,
  maxUsedPerOrder: 2,
};

export const REGIONS = {
  eu: { name: 'EU', maxShirts: Infinity },
  world: { name: 'Outside EU', maxShirts: 1 },
};

const PART_ORDER = ['upper', 'center', 'bottom'];
// Credits and gifts cover pieces in this order: the back first, bottom up.
// Every piece costs the same, so this only decides which artist line shows
// the reduced share.
const FREE_ORDER = [
  ['back', 'bottom'], ['back', 'center'], ['back', 'upper'],
  ['front', 'bottom'], ['front', 'center'], ['front', 'upper'],
];

const cents = (eur) => Math.round(eur * 100);
// Every part of one design (catalog.js): a two-part design's full set is its two parts.
const isFullSet = (side) => !!fullSetOf(side);

/**
 * @param {object} o
 * @param {{upper?: object|null, center?: object|null, bottom?: object|null}} o.parts
 *        the front: each a design ({id, name, artist, parts}) or null for an empty slot
 * @param {object|null} [o.back]  the back, the same shape, or null for no back
 * @param {string} o.colour      colour name, for the receipt
 * @param {'eu'|'world'} o.region
 * @param {number} o.credits     credits the player holds
 * @param {boolean} [o.gift]     a friend's gift waiting (one free piece, used first)
 * @param {number} [o.shirts=1]
 */
export function quote({ parts, back = null, colour, region = 'eu', credits = 0, gift = false, shirts = 1 }) {
  const sides = { front: parts, back };
  const pieces = [];
  for (const side of ['front', 'back']) {
    if (!sides[side]) continue;
    for (const p of PART_ORDER) if (sides[side][p]) pieces.push([side, p]);
  }
  // One full-set bonus per order, whichever side (or both) is a full set.
  const fullSides = ['front', 'back'].filter((s) => isFullSet(sides[s]));
  const fullSet = fullSides.length > 0;

  // At most 2 free pieces (a gift counts as one), and at least one piece is
  // always paid. A gift that can't be used yet (one piece only) waits.
  const freeable = Math.min(CREDIT_RULES.maxUsedPerOrder, Math.max(0, pieces.length - 1));
  const giftUsed = gift && freeable > 0 ? 1 : 0;
  const usable = Math.max(0, Math.min(credits, freeable - giftUsed));
  const free = new Set(
    FREE_ORDER.filter(([s, p]) => sides[s]?.[p]).slice(0, giftUsed + usable).map(([s, p]) => `${s}.${p}`),
  );

  const lines = [{ kind: 'garment', label: `T-shirt · ${colour}`, cents: cents(PRICES.tee) }];
  const artists = [];
  for (const [side, p] of pieces) {
    const d = sides[side][p];
    const isFree = free.has(`${side}.${p}`);
    lines.push({ kind: 'part', side, part: p, label: d.name, artist: d.artist, cents: cents(PRICES.part), free: isFree });
    artists.push({
      side, part: p, artist: d.artist,
      cents: cents(PRICES.part * (isFree ? ARTIST_SHARE.free : ARTIST_SHARE.paid)),
    });
  }
  if (giftUsed) lines.push({ kind: 'gift', label: 'Gift from a friend', cents: -cents(PRICES.part) });
  if (usable) lines.push({ kind: 'credit', label: usable === 1 ? '1 credit' : `${usable} credits`, cents: -cents(PRICES.part * usable) });
  lines.push({ kind: 'shipping', label: `Shipping · ${REGIONS[region].name}`, cents: cents(PRICES.shipping[region]) });

  const total = lines.reduce((sum, l) => sum + l.cents, 0);

  let earned = CREDIT_RULES.perOrder + (fullSet ? CREDIT_RULES.fullSetBonus : 0);
  if (CREDIT_RULES.phase === 'later' && usable + giftUsed > 0) earned = 0;

  const problems = [];
  if (shirts > REGIONS[region].maxShirts) problems.push('Outside the EU, one t-shirt per order.');
  // A tee always carries at least one piece, and so does a back (decision 75).
  if (!hasPiece(parts)) problems.push('Pick at least one piece for the front.');
  if (back && !hasPiece(back)) problems.push('Pick at least one piece for the back, or remove it.');

  return {
    lines, total, fullSet, fullSides, hasBack: !!back,
    creditsUsed: usable, giftUsed: giftUsed === 1, creditsEarned: earned,
    artists, artistTotal: artists.reduce((s, a) => s + a.cents, 0),
    problems, ok: problems.length === 0,
  };
}

export const euro = (c) =>
  `${c < 0 ? '−' : ''}€${(Math.abs(c) / 100).toFixed(Math.abs(c) % 100 ? 2 : 0)}`;

// The order rules in one place: prices, shipping, credits, artist pay.
// Pure functions, no DOM, so they can be checked on their own (npm test).
// The rules are written up in docs/PLAN.md, section 0b.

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
// Credits cover parts from the bottom up; all parts cost the same, so this
// only decides which artist line shows the reduced share.
const CREDIT_ORDER = ['bottom', 'center', 'upper'];

const cents = (eur) => Math.round(eur * 100);

/**
 * @param {object} o
 * @param {{upper?: object|null, center?: object|null, bottom?: object|null}} o.parts
 *        each a design ({id, name, artist}) or null for an empty slot
 * @param {string} o.colour      colour name, for the receipt
 * @param {'eu'|'world'} o.region
 * @param {number} o.credits     credits the player holds
 * @param {number} [o.shirts=1]
 */
export function quote({ parts, colour, region = 'eu', credits = 0, shirts = 1 }) {
  const filled = PART_ORDER.filter((p) => parts[p]);
  const fullSet = filled.length === 3 && filled.every((p) => parts[p].id === parts.upper.id);

  // At most 2 credits, and at least one part is always paid.
  const usable = Math.max(0, Math.min(credits, CREDIT_RULES.maxUsedPerOrder, filled.length - 1));
  const freeParts = new Set(CREDIT_ORDER.filter((p) => parts[p]).slice(0, usable));

  const lines = [{ kind: 'garment', label: `T-shirt · ${colour}`, cents: cents(PRICES.tee) }];
  const artists = [];
  for (const p of PART_ORDER) {
    const d = parts[p];
    if (!d) continue;
    const free = freeParts.has(p);
    lines.push({ kind: 'part', part: p, label: d.name, artist: d.artist, cents: cents(PRICES.part), free });
    artists.push({
      part: p, artist: d.artist,
      cents: cents(PRICES.part * (free ? ARTIST_SHARE.free : ARTIST_SHARE.paid)),
    });
  }
  if (usable) lines.push({ kind: 'credit', label: usable === 1 ? '1 credit' : `${usable} credits`, cents: -cents(PRICES.part * usable) });
  lines.push({ kind: 'shipping', label: `Shipping · ${REGIONS[region].name}`, cents: cents(PRICES.shipping[region]) });

  const total = lines.reduce((sum, l) => sum + l.cents, 0);

  let earned = CREDIT_RULES.perOrder + (fullSet ? CREDIT_RULES.fullSetBonus : 0);
  if (CREDIT_RULES.phase === 'later' && usable > 0) earned = 0;

  const problems = [];
  if (shirts > REGIONS[region].maxShirts) problems.push('Outside the EU, one t-shirt per order.');

  return {
    lines, total, fullSet,
    creditsUsed: usable, creditsEarned: earned,
    artists, artistTotal: artists.reduce((s, a) => s + a.cents, 0),
    problems, ok: problems.length === 0,
  };
}

export const euro = (c) =>
  `${c < 0 ? '−' : ''}€${(Math.abs(c) / 100).toFixed(Math.abs(c) % 100 ? 2 : 0)}`;

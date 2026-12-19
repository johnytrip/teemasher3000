// The buyer's credits and a friend's gift, on this device (step 16c;
// decisions 74, 83 to 85).
//
// In the real shop (checkout.js), each is a code the shop's server made
// (codes.js), and the server says what each is worth now: a code works
// once, on any device. This device keeps the buyer's codes (tm.wallet), and
// a link moves them to another phone. In the prototype's pretend order,
// credits are a count and a gift is a code this device checks by its shape
// alone (gift.js).
//
// Both kinds answer the same questions, so the review (review.js) and the
// links (main.js) work the same either way.
import { readCodes, codeLink } from './codes.js';
import { makeCode, giftLink, redeem, REDEEM_MESSAGES, markSent, markUsed } from './gift.js';

const KEY = 'tm.wallet';

// "14 January": a gift's last day, as the buyer reads it.
export const dayOf = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** `shop`: the real shop (checkout.js: codes, gift, test), or null for the pretend order. */
export function createWallet({ store, shop = null }) {
  return shop ? shopWallet(store, shop) : pretendWallet(store);
}

function shopWallet(store, shop) {
  // { credits: [{ code, state: 'open' | 'lent', gift, until }], gift: { code, until } | null }
  const w = (() => {
    try {
      const v = JSON.parse(store.get(KEY) || 'null');
      if (v && Array.isArray(v.credits)) {
        return {
          credits: v.credits.filter((c) => typeof c?.code === 'string' && (c.state === 'open' || c.state === 'lent')),
          gift: typeof v.gift?.code === 'string' ? v.gift : null,
        };
      }
    } catch { /* below */ }
    return { credits: [], gift: null };
  })();
  const save = () => store.set(KEY, JSON.stringify(w));
  const open = () => w.credits.filter((c) => c.state === 'open');

  // What the server says the codes are worth now ({ code: state }, see
  // server/main.js stateOf). Used ones go; lent ones that came back are
  // open again. Returns news for the buyer.
  function apply(states) {
    const news = [];
    w.credits = w.credits.flatMap((c) => {
      const s = states[c.code];
      if (!s) return [c];
      if (s.kind !== 'credit' || s.state === 'used') return [];
      if (s.state === 'lent') return [{ code: c.code, state: 'lent', gift: s.gift, until: s.until }];
      if (c.state === 'lent' && s.back) {
        news.push(s.back === 'used'
          ? 'Your friend used your gift: your credit is back.'
          : 'Your gift wasn\'t used within 30 days: your credit is back.');
      }
      return [{ code: c.code, state: 'open' }];
    });
    const g = w.gift && states[w.gift.code];
    if (g && (g.kind !== 'gift' || g.state !== 'open')) {
      if (g.state === 'expired') news.push('Your friend\'s gift has expired.');
      w.gift = null;
    }
    save();
    return news;
  }

  const NO = {
    have: 'You already have a gift waiting. It comes off your next tee.',
    used: 'This code has already been used. Check it, or order without it.',
    expired: 'This gift has expired. You can still order without it.',
    unknown: 'The shop doesn\'t know this code. Check it and try again.',
    had: 'You have this credit already.',
  };

  return {
    real: true,
    test: !!shop.test,
    credits: () => open().length,
    lent: () => w.credits.length - open().length,
    hasGift: () => !!w.gift,
    // The codes an order with this quote uses: the gift, then the oldest credits.
    forOrder: (q) => ({
      credits: open().slice(0, q.creditsUsed).map((c) => c.code),
      gift: q.giftUsed && w.gift ? w.gift.code : null,
    }),
    // Asks the server about every code here. Returns news (or throws).
    async refresh() {
      const codes = [...w.credits.map((c) => c.code), ...(w.gift ? [w.gift.code] : [])];
      if (!codes.length) return [];
      return apply((await shop.codes(codes)).codes ?? {});
    },
    apply,
    // A paid order: the codes it used are gone, the credits it earned kept.
    placed({ spent = [], earned = [] }) {
      w.credits = w.credits.filter((c) => !spent.includes(c.code));
      if (w.gift && spent.includes(w.gift.code)) w.gift = null;
      for (const code of earned) if (!w.credits.some((c) => c.code === code)) w.credits.push({ code, state: 'open' });
      save();
    },
    /**
     * Codes typed, or from a link: credits (moved from another phone) or a
     * friend's gift. Returns { ok, text } to tell the buyer.
     */
    async take(text) {
      const { codes } = readCodes(text);
      if (!codes.length) return { ok: false, text: 'That code doesn\'t look right. Check it and try again.' };
      if (codes.some((c) => w.credits.some((x) => x.gift === c))) return { ok: false, text: 'That\'s your own gift. Send the link to a friend.' };
      let states;
      try {
        states = (await shop.codes(codes)).codes ?? {};
      } catch (err) {
        return { ok: false, text: err.message };
      }
      let added = 0;
      let gift = null;
      const no = [];
      for (const code of codes) {
        const s = states[code] ?? { state: 'unknown' };
        if (s.kind === 'credit' && s.state !== 'used') {
          if (w.credits.some((c) => c.code === code)) no.push('had');
          else {
            w.credits.push(s.state === 'lent' ? { code, state: 'lent', gift: s.gift, until: s.until } : { code, state: 'open' });
            added++;
          }
        } else if (s.kind === 'gift' && s.state === 'open') {
          if (w.gift && w.gift.code !== code) no.push('have');
          else {
            w.gift = { code, until: s.until };
            gift = s.until;
          }
        } else no.push(s.state in NO ? s.state : 'unknown');
      }
      save();
      const say = [];
      if (gift) say.push(`A friend gave you a free piece. It comes off your next tee, if you order by ${dayOf(gift)}.`);
      if (added === 1) say.push('Credit added: a piece of your next tee is free.');
      if (added > 1) say.push(`${added} credits added: ${added === 2 ? 'up to 2 pieces of your next tee are free' : 'up to 2 pieces a tee are free'}.`);
      return say.length ? { ok: true, text: say.join(' ') } : { ok: false, text: NO[no[0]] };
    },
    // One of the credits, given to a friend: { code (the gift's), until }.
    async give(code) {
      let r;
      try {
        r = await shop.gift(code);
      } catch (err) {
        if (err.codes) apply(err.codes);
        throw err;
      }
      const c = w.credits.find((x) => x.code === code);
      if (c) Object.assign(c, { state: 'lent', gift: r.gift, until: r.until });
      save();
      return { code: r.gift, until: r.until };
    },
    giftLink: (code, page) => codeLink([code], page, { test: !!shop.test }),
    // Every credit here (lent ones too: they come back to whoever has them),
    // and a link that puts them on another phone.
    codes: () => w.credits.map((c) => c.code),
    link: (page) => (w.credits.length ? codeLink(w.credits.map((c) => c.code), page, { test: !!shop.test }) : null),
  };
}

function pretendWallet(store) {
  const count = () => Math.max(0, parseInt(store.get('tm.credits'), 10) || 0);
  return {
    real: false,
    test: false,
    credits: count,
    lent: () => 0,
    hasGift: () => !!store.get('tm.gift'),
    forOrder: () => ({}),
    async refresh() { return []; },
    apply: () => [],
    // The pretend order is placed: credits used and earned, the gift used.
    placed({ q }) {
      store.set('tm.credits', String(Math.max(0, count() - q.creditsUsed) + q.creditsEarned));
      if (q.giftUsed) {
        markUsed(store, store.get('tm.gift'));
        store.set('tm.gift', '');
      }
    },
    async take(text) {
      const why = redeem(text, store);
      return { ok: why === 'ok', text: REDEEM_MESSAGES[why] };
    },
    async give() {
      store.set('tm.credits', String(Math.max(0, count() - 1)));
      const code = makeCode();
      markSent(store, code);
      return { code, until: null };
    },
    giftLink: (code, page) => giftLink(code, page),
    codes: () => [],
    link: () => null,
  };
}

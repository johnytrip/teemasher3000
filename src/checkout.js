// The real checkout (step 16): the order goes to the shop's server
// (server/), which makes Stripe's payment page for it; the buyer pays there
// and comes back here (?paid=… or ?unpaid=1), and the server confirms it.
//
// Off unless the site names the server (shop.js SHOP_SERVER) and the shop
// is open, or this device opened the site with ?shop=test (until
// ?shop=off): until then everyone else gets the prototype's pretend order.
//
// The design waits on this device while the buyer is at Stripe (tm.pending),
// so it can be put back as it was when they return. So does the payment
// page's id: a buyer who paid and closed the page still gets their order
// and credits on the next visit.
//
// It also asks the server about credit and gift codes (step 16c, wallet.js).
import { SHOP_SERVER, SHOP_OPEN } from './shop.js';

const PENDING = 'tm.pending';
const FRESH_MS = 60 * 60 * 1000;    // a payment page left unpaid: an hour to come back
const SESSION = /^cs_(test|live)_\w+$/;

export function createCheckout({ store, server = SHOP_SERVER, open = SHOP_OPEN }) {
  const url = new URL(location.href);
  const sw = url.searchParams.get('shop');
  if (sw === 'test') store.set('tm.shop', 'test');
  else if (sw === 'off') store.set('tm.shop', '');
  const on = !!server && (open || store.get('tm.shop') === 'test');

  // What came back from Stripe, then out of the address bar (a reload must
  // not bring it back).
  const paidId = url.searchParams.get('paid');
  const unpaid = url.searchParams.has('unpaid');
  for (const k of ['shop', 'paid', 'unpaid']) url.searchParams.delete(k);
  if (url.href !== location.href) history.replaceState(history.state, '', url);

  const read = () => {
    try { return JSON.parse(store.get(PENDING) || 'null'); } catch { return null; }
  };
  const save = (p) => store.set(PENDING, p ? JSON.stringify(p) : '');

  // A request to the server. Throws an Error to show; one about codes
  // carries what they are worth now (`codes`).
  async function call(body, charge = true) {
    const nothing = charge ? ' Nothing was charged.' : '';
    let r;
    try {
      // As text: a "simple" request, which the browser sends without asking
      // the server first.
      r = await fetch(server, { method: 'POST', body: JSON.stringify(body) });
    } catch {
      throw new Error(`The shop couldn't be reached.${nothing} Check the connection and try again.`);
    }
    let out = null;
    try { out = await r.json(); } catch { /* below */ }
    if (!out || typeof out !== 'object') throw new Error(`The shop had a problem.${nothing} Try again in a minute.`);
    if (out.error) throw Object.assign(new Error(out.error), out.codes ? { codes: out.codes } : {});
    return out;
  }

  return {
    on,
    test: on && !open,
    /**
     * What this visit brings back from the payment page, if anything:
     * { kind: 'paid', order, session } to confirm; { kind: 'unpaid', order }
     * (cancelled, or the page left within the hour); or { kind: 'check',
     * order, session, fresh } (a payment page was opened and the buyer came
     * back another way: was it paid? `fresh`: within the hour). `order` is
     * the design as it was sent, with the codes it used, or null if this
     * device doesn't have it (or it went to another payment).
     */
    arrival() {
      if (!on) return null;
      const p = read();
      if (paidId && SESSION.test(paidId)) {
        // Another payment than the one this device's design went to (an older
        // page, or someone else's link): confirmed on its own, and the design
        // here keeps waiting for its own payment.
        if (p && p.opened !== paidId) return { kind: 'paid', order: null, session: paidId };
        if (p) save({ ...p, session: paidId });
        return { kind: 'paid', order: p, session: paidId };
      }
      if (!p) return null;
      if (p.session) return { kind: 'paid', order: p, session: p.session };   // a reload while checking
      const fresh = Date.now() - p.at < FRESH_MS;
      if (unpaid) return { kind: 'unpaid', order: p };
      if (SESSION.test(p.opened ?? '')) return { kind: 'check', order: p, session: p.opened, fresh };
      if (fresh) return { kind: 'unpaid', order: p };
      save(null);
      return null;
    },
    // To Stripe's payment page. `order`: { front, back, colour, size,
    // region, credits (codes), gift (a code) }. Throws (an Error to show)
    // if the shop says no; otherwise the page is on its way.
    async pay(order) {
      save({ ...order, at: Date.now() });
      try {
        const { url: to, id } = await call({ do: 'checkout', order, back: location.origin + location.pathname });
        if (typeof to !== 'string' || !to.startsWith('https://')) throw new Error('The shop had a problem. Nothing was charged. Try again in a minute.');
        if (SESSION.test(id ?? '')) save({ ...read(), opened: id });
        location.assign(to);
      } catch (err) {
        save(null);
        throw err;
      }
    },
    // Did Stripe get the money? { paid, order (TM-0001), codes (the
    // credits it earned) }. Throws if the shop can't say just now (the
    // order stays waiting, for a reload).
    confirm: (session) => call({ do: 'paid', session }),
    // What these codes are worth now: { codes: { code: state } }.
    codes: (codes) => call({ do: 'codes', codes }, false),
    // A gift for a friend from one of the buyer's credits: { gift, until }.
    gift: (code) => call({ do: 'gift', code }, false),
    // The order is placed (or given up): nothing waits any more. `session`:
    // the payment that is over; a design waiting for another one stays.
    done(session = null) {
      if (session && read()?.opened !== session) return;
      save(null);
    },
  };
}

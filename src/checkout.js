// The real checkout (step 16): the order goes to the order sheet's script
// (sheet/), which makes Stripe's payment page for it; the buyer pays there
// and comes back here (?paid=… or ?unpaid=1), and the script confirms it.
//
// Off unless the site names the script (shop.js ORDER_SCRIPT) and the shop
// is open, or this device opened the site with ?shop=test (until
// ?shop=off): until then everyone else gets the prototype's pretend order.
//
// The design waits on this device while the buyer is at Stripe (tm.pending),
// so it can be put back as it was when they return.
import { ORDER_SCRIPT, SHOP_OPEN } from './shop.js';

const PENDING = 'tm.pending';
const FRESH_MS = 60 * 60 * 1000;    // a payment page left unpaid: an hour to come back
const SESSION = /^cs_(test|live)_\w+$/;

export function createCheckout({ store, script = ORDER_SCRIPT, open = SHOP_OPEN }) {
  const url = new URL(location.href);
  const sw = url.searchParams.get('shop');
  if (sw === 'test') store.set('tm.shop', 'test');
  else if (sw === 'off') store.set('tm.shop', '');
  const on = !!script && (open || store.get('tm.shop') === 'test');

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

  async function call(body) {
    let r;
    try {
      // As text: a "simple" request, which the browser sends without asking
      // Google first.
      r = await fetch(script, { method: 'POST', body: JSON.stringify(body) });
    } catch {
      throw new Error('The shop couldn\'t be reached. Nothing was charged. Check the connection and try again.');
    }
    let out = null;
    try { out = await r.json(); } catch { /* below */ }
    if (!out || typeof out !== 'object') throw new Error('The shop had a problem. Nothing was charged. Try again in a minute.');
    if (out.error) throw new Error(out.error);
    return out;
  }

  return {
    on,
    test: on && !open,
    /**
     * What this visit brings back from the payment page, if anything:
     * { kind: 'paid', order, session } to confirm, or { kind: 'unpaid',
     * order } (cancelled, or the page left within the hour). `order` is
     * the design as it was sent, or null if this device lost it.
     */
    arrival() {
      if (!on) return null;
      const p = read();
      if (paidId && SESSION.test(paidId)) {
        if (p) save({ ...p, session: paidId });
        return { kind: 'paid', order: p, session: paidId };
      }
      if (!p) return null;
      if (p.session) return { kind: 'paid', order: p, session: p.session };   // a reload while checking
      if (unpaid || Date.now() - p.at < FRESH_MS) return { kind: 'unpaid', order: p };
      save(null);
      return null;
    },
    // To Stripe's payment page. `order`: { front, back, colour, size,
    // region, credits, gift }. Throws (an Error to show) if the shop says
    // no; otherwise the page is on its way.
    async pay(order) {
      save({ ...order, at: Date.now() });
      try {
        const { url: to } = await call({ do: 'checkout', order, back: location.origin + location.pathname });
        if (typeof to !== 'string' || !to.startsWith('https://')) throw new Error('The shop had a problem. Nothing was charged. Try again in a minute.');
        location.assign(to);
      } catch (err) {
        save(null);
        throw err;
      }
    },
    // Did Stripe get the money? { paid, order (TM-0001) }. Throws if the
    // shop can't say just now (the order stays waiting, for a reload).
    confirm: (session) => call({ do: 'paid', session }),
    // The order is placed (or given up): nothing waits any more.
    done: () => save(null),
  };
}

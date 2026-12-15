// The real shop in a browser check, against a pretend Stripe (checkout.js,
// codes.js). The shop's own server answers the page: the very bundle a
// deploy uploads, running in Cloudflare's runtime on this computer with a
// database of its own (server/test/local.mjs), and test/fake-shop.mjs stands
// in for Stripe. Nothing reaches Stripe or Cloudflare: every call to the
// server's address and to checkout.stripe.com is answered here, and any other
// outside request is refused. It needs the server's tools: npm install in
// server/.
//
// The game must be a build that names this pretend server (see e2e/README.md):
//   VITE_SHOP_SERVER=https://teemasher-shop.e2e-test.workers.dev/ npx vite build --outDir /tmp/dist-shop
const { chromium, webkit } = require('playwright');

const SERVER = 'https://teemasher-shop.e2e-test.workers.dev/';
const STRIPE = 'https://checkout.stripe.com/';

/**
 * Starts the server and a browser. `base`: the game's address; `engine`:
 * 'chromium' or 'webkit'; `settings`: more of the server's settings (the
 * seller's details). Returns the kit: { stripe, shop (the server: its
 * fetch and db), calls (what pages asked the server), check, context (a new
 * phone: { ctx, p }), mode ('ok' | 'error': Stripe fails | 'down': no
 * connection), and the page helpers ready, toReview, holdIt, tap, text,
 * shown; end() reports and exits }.
 */
async function shopKit({ base, engine = 'chromium', settings = {} }) {
  const ENGINE = engine === 'webkit' ? webkit : chromium;
  const { startShop } = await import('../server/test/local.mjs');
  const { fakeStripe } = await import('../test/fake-shop.mjs');
  // The server goes by this computer's clock, and so does this Stripe.
  const stripe = fakeStripe({ clock: Math.floor(Date.now() / 1000) });
  // The server reads the designs list from the game's own build, as it does
  // from the site.
  const shop = await startShop({
    stripe,
    settings,
    sites: [base],
    outside: (req) => (req.url.startsWith(base) ? fetch(req.url) : new Response('not found', { status: 404 })),
  });
  const browser = await ENGINE.launch(ENGINE === chromium ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : {});
  const odd = [];                       // requests that should not happen
  const errs = [];
  let fails = 0;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  const kit = {
    stripe,
    shop,
    calls: [],
    mode: 'ok',
    check(label, got, want) {
      const ok = typeof want === 'function' ? want(got) : same(got, want);
      if (!ok) fails++;
      console.log(ok ? 'ok  ' : 'FAIL', label, ok ? '' : `got ${JSON.stringify(got)?.slice(0, 400)}${typeof want === 'function' ? '' : `, want ${JSON.stringify(want)}`}`);
    },
    // A new phone: its own storage, the tour already seen.
    async context(viewport = { width: 390, height: 844 }) {
      const ctx = await browser.newContext({ viewport });
      await ctx.addInitScript(() => { if (!localStorage.getItem('tm.tour')) localStorage.setItem('tm.tour', 'done'); });
      await ctx.route('**/*', async (route) => {
        const req = route.request();
        const url = req.url();
        if (url.startsWith(base)) return route.continue();
        if (url.startsWith(SERVER)) {
          // Only the page's own simple request: a POST as text, no preflight.
          if (req.method() !== 'POST') { odd.push(`${req.method()} ${url}`); return route.abort(); }
          const headers = await req.allHeaders();
          const type = headers['content-type'] || '';
          if (!type.startsWith('text/plain')) odd.push(`server called as ${type}`);
          const body = req.postData();
          kit.calls.push(JSON.parse(body));
          if (kit.mode === 'down') return route.abort('internetdisconnected');
          stripe.refuse = kit.mode === 'error' ? () => true : null;
          const res = await shop.fetch('/', { method: 'POST', headers: { Origin: headers.origin ?? '', 'Content-Type': type }, body });
          const back = Object.fromEntries(res.headers);
          if (back['access-control-allow-origin'] !== headers.origin) odd.push(`the server's answer isn't for ${headers.origin}`);
          return route.fulfill({ status: res.status, headers: back, body: Buffer.from(await res.arrayBuffer()) });
        }
        if (url.startsWith(STRIPE)) {
          // The pretend payment page: Pay, or back without paying.
          const pay = url.match(/\/pretend-pay\/(\w+)$/);
          if (pay) {
            let to;
            try {
              to = stripe.pay(pay[1]).success_url;
            } catch (err) {
              return route.fulfill({ contentType: 'text/html', body: `<!doctype html><p id="closed">${err.message}</p>` });
            }
            return route.fulfill({ contentType: 'text/html', body: `<!doctype html><script>location.replace(${JSON.stringify(to)})</script>` });
          }
          const id = url.match(/\/c\/pay\/(\w+)$/)?.[1];
          const s = stripe.sessions.get(id);
          if (!s) { odd.push(`unknown payment page ${url}`); return route.fulfill({ status: 404, body: 'no such page' }); }
          return route.fulfill({
            contentType: 'text/html',
            body: `<!doctype html><title>Pretend Stripe</title><h1>Pretend payment</h1>
              <p id="total">${(s.amount_total / 100).toFixed(2)}</p>
              <a id="pay" href="${STRIPE}pretend-pay/${id}">Pay</a> <a id="back" href="${s.cancel_url}">Back</a>`,
          });
        }
        if (url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
        odd.push(url);
        return route.abort();
      });
      const p = await ctx.newPage();
      p.on('pageerror', (e) => errs.push(e.message));
      // (A lost connection, pretended in checkout.js, is logged by the browser itself.)
      p.on('console', (m) => { if (m.type() === 'error' && !/GPU stall|ERR_INTERNET_DISCONNECTED/.test(m.text())) errs.push(m.text()); });
      return { ctx, p };
    },
    ready: (p) => p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 90000 }),
    // The guided flow to the review: lock the three parts, skip the back.
    async toReview(p) {
      for (const w of ['center', 'bottom']) {
        await p.keyboard.press('Enter');
        await p.waitForFunction((w) => tee.picker.part === w, w, { timeout: 20000 });
        await p.waitForTimeout(400);
      }
      await p.keyboard.press('Enter');
      await p.waitForFunction(() => document.getElementById('ask').classList.contains('on'), null, { timeout: 20000 });
      await kit.tap(p, '.ask-skip');
      await p.waitForFunction(() => tee.review.isOpen, null, { timeout: 20000 });
      await p.waitForTimeout(600);
    },
    // Hold the button until it fills (frames are slow with software GL: wait
    // for the hold to end, not a fixed time). A payment page may load meanwhile.
    async holdIt(p) {
      await p.focus('.hold');
      await p.keyboard.down('Space');
      await p.waitForFunction(() => !document.querySelector('.hold')?.classList.contains('holding'), null, { timeout: 15000 }).catch(() => {});
      await p.keyboard.up('Space').catch(() => {});
    },
    // A press on a button or link. In Playwright's WebKit on this Mac, mouse
    // clicks on the game page land far from where they're aimed (the page's
    // own hit testing is right), so there it is pressed with the keyboard,
    // once it can be (as a click waits for it).
    tap: ENGINE === webkit
      ? async (p, sel) => {
        await p.waitForFunction((s) => { const e = document.querySelector(s); return e && !e.disabled; }, sel, { timeout: 20000 });
        await p.focus(sel);
        await p.keyboard.press('Enter');
      }
      : (p, sel) => p.click(sel),
    text: (p, sel) => p.$eval(sel, (e) => e.textContent.trim()),
    shown: (p, sel) => p.$eval(sel, (e) => !e.closest('[hidden]') && getComputedStyle(e).display !== 'none'),
    async end() {
      kit.check('no other outside requests', odd, []);
      console.log('errors', errs);
      console.log(fails ? `${fails} FAILED` : 'all ok');
      await browser.close();
      await shop.dispose();
      process.exit(fails || errs.length ? 1 : 0);
    },
  };
  return kit;
}

module.exports = { shopKit, SERVER, STRIPE };

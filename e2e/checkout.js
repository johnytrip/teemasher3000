// The real checkout (steps 16a and 16b), against a pretend Stripe: the
// shop's own server answers the page, the very bundle a deploy uploads,
// running in Cloudflare's runtime on this computer with a database of its own
// (server/test/local.mjs), and test/fake-shop.mjs stands in for Stripe.
// Nothing reaches Stripe or Cloudflare: every call to the server's address
// and to checkout.stripe.com is answered here, and any other outside request
// is refused. It needs the server's tools: npm install in server/.
//
// It needs a build that names a pretend server, served on its own port:
//   VITE_SHOP_SERVER=https://teemasher-shop.e2e-test.workers.dev/ npx vite build --outDir /tmp/dist-shop
//   npx vite preview --outDir /tmp/dist-shop --port 4174 --strictPort --bypass-lock
//   node e2e/checkout.js [http://localhost:4174/] [chromium|webkit]
const { chromium, webkit } = require('playwright');

const BASE = process.argv[2] || 'http://localhost:4174/';
const ENGINE = process.argv[3] === 'webkit' ? webkit : chromium;
const SERVER = 'https://teemasher-shop.e2e-test.workers.dev/';
const STRIPE = 'https://checkout.stripe.com/';

let fails = 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(label, got, want) {
  const ok = typeof want === 'function' ? want(got) : same(got, want);
  if (!ok) fails++;
  console.log(ok ? 'ok  ' : 'FAIL', label, ok ? '' : `got ${JSON.stringify(got)?.slice(0, 400)}${typeof want === 'function' ? '' : `, want ${JSON.stringify(want)}`}`);
}

(async () => {
  const { startShop } = await import('../server/test/local.mjs');
  const { fakeStripe } = await import('../test/fake-shop.mjs');
  const stripe = fakeStripe();
  // The server reads the designs list from the game's own build, as it does
  // from the site.
  const shop = await startShop({
    stripe,
    sites: [BASE],
    outside: (req) => (req.url.startsWith(BASE) ? fetch(req.url) : new Response('not found', { status: 404 })),
  });
  let serverMode = 'ok';               // 'ok' | 'error' (Stripe fails) | 'down' (no connection)
  const calls = [];                     // what the page asked the server
  const odd = [];                       // requests that should not happen

  const browser = await ENGINE.launch(ENGINE === chromium ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : {});
  const errs = [];

  async function context(viewport = { width: 390, height: 844 }) {
    const ctx = await browser.newContext({ viewport });
    await ctx.addInitScript(() => { if (!localStorage.getItem('tm.tour')) localStorage.setItem('tm.tour', 'done'); });
    await ctx.route('**/*', async (route) => {
      const req = route.request();
      const url = req.url();
      if (url.startsWith(BASE)) return route.continue();
      if (url.startsWith(SERVER)) {
        // Only the page's own simple request: a POST as text, no preflight.
        if (req.method() !== 'POST') { odd.push(`${req.method()} ${url}`); return route.abort(); }
        const headers = await req.allHeaders();
        const type = headers['content-type'] || '';
        if (!type.startsWith('text/plain')) odd.push(`server called as ${type}`);
        const body = req.postData();
        calls.push(JSON.parse(body));
        if (serverMode === 'down') return route.abort('internetdisconnected');
        stripe.refuse = serverMode === 'error' ? () => true : null;
        const res = await shop.fetch('/', { method: 'POST', headers: { Origin: headers.origin ?? '', 'Content-Type': type }, body });
        const back = Object.fromEntries(res.headers);
        if (back['access-control-allow-origin'] !== headers.origin) odd.push(`the server's answer isn't for ${headers.origin}`);
        return route.fulfill({ status: res.status, headers: back, body: Buffer.from(await res.arrayBuffer()) });
      }
      if (url.startsWith(STRIPE)) {
        // The pretend payment page: Pay, or back without paying.
        const pay = url.match(/\/pretend-pay\/(\w+)$/);
        if (pay) {
          const s = stripe.pay(pay[1]);
          return route.fulfill({ contentType: 'text/html', body: `<!doctype html><script>location.replace(${JSON.stringify(s.success_url)})</script>` });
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
    // (A lost connection, pretended below, is logged by the browser itself.)
    p.on('console', (m) => { if (m.type() === 'error' && !/GPU stall|ERR_INTERNET_DISCONNECTED/.test(m.text())) errs.push(m.text()); });
    return { ctx, p };
  }

  const ready = (p) => p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 90000 });
  // The guided flow to the review: lock the three parts, skip the back.
  async function toReview(p) {
    for (const w of ['center', 'bottom']) {
      await p.keyboard.press('Enter');
      await p.waitForFunction((w) => tee.picker.part === w, w, { timeout: 20000 });
      await p.waitForTimeout(400);
    }
    await p.keyboard.press('Enter');
    await p.waitForFunction(() => document.getElementById('ask').classList.contains('on'), null, { timeout: 20000 });
    await tap(p, '.ask-skip');
    await p.waitForFunction(() => tee.review.isOpen, null, { timeout: 20000 });
    await p.waitForTimeout(600);
  }
  // Hold the button until it fills (frames are slow with software GL: wait
  // for the hold to end, not a fixed time). A payment page may load meanwhile.
  async function holdIt(p) {
    await p.focus('.hold');
    await p.keyboard.down('Space');
    await p.waitForFunction(() => !document.querySelector('.hold')?.classList.contains('holding'), null, { timeout: 15000 }).catch(() => {});
    await p.keyboard.up('Space').catch(() => {});
  }
  // A press on a button or link. In Playwright's WebKit on this Mac, mouse
  // clicks on the game page land far from where they're aimed (the page's
  // own hit testing is right), so there it is pressed with the keyboard.
  const tap = ENGINE === webkit
    ? async (p, sel) => { await p.focus(sel); await p.keyboard.press('Enter'); }
    : (p, sel) => p.click(sel);
  const text = (p, sel) => p.$eval(sel, (e) => e.textContent.trim());
  const shown = (p, sel) => p.$eval(sel, (e) => !e.closest('[hidden]') && getComputedStyle(e).display !== 'none');

  // ---------- a test device: ?shop=test ----------
  const { ctx, p } = await context();
  await p.goto(`${BASE}?shop=test`);
  await ready(p);
  check('the switch leaves the address', await p.evaluate(() => location.search), '');
  check('…and stays on this device', await p.evaluate(() => [localStorage.getItem('tm.shop'), tee.checkout.on, tee.checkout.test]), ['test', true, true]);
  const start = await p.evaluate(() => ({ ...tee.prints.front.slots }));
  await toReview(p);

  // The size: none yet, so the hold waits.
  check('sizes S to XL and the chart', await p.$$eval('.size button', (bs) => bs.map((b) => b.textContent)), ['S', 'M', 'L', 'XL', 'Chart']);
  check('no size: Pick a size', [await text(p, '.hold-label'), await p.$eval('.hold', (b) => b.disabled)], ['Pick a size', true]);
  check('the test shop says so', await text(p, '.sheet-order .fine'), (t) => t.startsWith('Test shop') && t.includes('4242 4242 4242 4242'));
  await tap(p, '.chart-toggle');
  check('the chart: cm', await p.$$eval('.size-chart tr', (trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent))), [
    ['', 'S', 'M', 'L', 'XL'], ['Width', '57.5', '61', '64.5', '68'], ['Length', '66', '68.5', '71', '73.5'], ['Sleeve', '21', '21', '20.5', '20.5'],
  ]);
  await tap(p, '.units [data-unit="in"]');
  check('…and inches', await p.$$eval('.size-chart tbody tr:first-child td', (tds) => tds.map((c) => c.textContent)), ['22.6', '24.0', '25.4', '26.8']);
  await tap(p, '.units [data-unit="cm"]');
  await tap(p, '.size [data-size="M"]');
  check('M: the chart marks it', await p.$$eval('.size-chart .on', (cs) => cs.map((c) => c.textContent)), ['M', '61', '68.5', '21']);
  await tap(p, '.chart-toggle');
  check('the chart folds away', await shown(p, '.size-chart'), false);
  check('M picked: hold to pay', [await text(p, '.hold-label'), await p.$eval('.hold', (b) => b.disabled)], ['Hold to pay · €40', false]);
  check('the summary names the size', await text(p, '.summary-sub'), 'Black · M · 3 pieces · EU shipping');
  await p.screenshot({ path: `${__dirname}/checkout-390.png` });

  // To the payment page, and back without paying.
  await holdIt(p);
  await p.waitForURL(`${STRIPE}**`, { timeout: 20000 });
  check('the order the server got', calls.at(-1), {
    do: 'checkout',
    order: { front: start, back: null, colour: 'black', size: 'M', region: 'eu', credits: 0, gift: false },
    back: BASE,
  });
  check('Stripe\'s total', await text(p, '#total'), '40.00');
  await tap(p, '#back');
  await p.waitForFunction(() => window.tee && tee.review && tee.review.isOpen && !document.querySelector('.pay-msg').hidden, null, { timeout: 90000 });
  check('back unpaid: the review, with a word', await text(p, '.pay-msg'), 'Not paid: nothing was charged.');
  check('…the same design, locked in', await p.evaluate(() => [{ ...tee.prints.front.slots }, tee.picker.locked.size, tee.hasBack]), [start, 3, false]);
  check('…size and colour kept', await p.evaluate(() => [tee.review.size, tee.character.tee.colour.id]), ['M', 'black']);
  check('…the address clean, nothing waiting', await p.evaluate(() => [location.search, localStorage.getItem('tm.pending')]), ['', '']);

  // The shop says no: a word, and the hold is back.
  serverMode = 'error';
  await holdIt(p);
  await p.waitForFunction(() => document.querySelector('.pay-msg').textContent.includes('problem'), null, { timeout: 20000 });
  check('a shop problem: said, and ready again', [await text(p, '.pay-msg'), await p.$eval('.hold', (b) => b.disabled), p.url().startsWith(BASE)],
    ['The shop had a problem. Nothing was charged. Try again in a minute.', false, true]);
  serverMode = 'down';
  await holdIt(p);
  await p.waitForFunction(() => document.querySelector('.pay-msg').textContent.includes('reached'), null, { timeout: 20000 });
  check('no connection: said', await text(p, '.pay-msg'), (t) => t.startsWith('The shop couldn\'t be reached'));
  check('…nothing waiting', await p.evaluate(() => localStorage.getItem('tm.pending')), '');
  serverMode = 'ok';

  // Now paid: the order, numbered, in the server's database and on Stripe's payment.
  const orders = await p.evaluate(() => Number(localStorage.getItem('tm.orders')) || 0);
  await holdIt(p);
  await p.waitForURL(`${STRIPE}**`, { timeout: 20000 });
  await tap(p, '#pay');
  await p.waitForFunction(() => window.tee && tee.review && !document.querySelector('.sheet-done').hidden, null, { timeout: 90000 });
  check('paid: the order number', await text(p, '.sheet-done h2'), 'Order TM-0001');
  check('…in test mode', await text(p, '.done-fine'), 'Paid in Stripe\'s test mode: nothing was charged and nothing ships.');
  const rows = (await shop.db.prepare('SELECT number, size, colour, total, status, mode, marked FROM orders').all()).results;
  check('the server has it, once', rows.map((r) => [r.number, r.size, r.colour, r.total, r.status, r.mode, r.marked]), [[1, 'M', 'Black', '€40', 'To print', 'test', 1]]);
  const paidOne = [...stripe.sessions.values()].find((s) => s.payment_status === 'paid');
  check('…and Stripe\'s payment says what to print', stripe.intentOf(paidOne.id)?.description, (d) => /^TM-0001 · M · Black · Front: .+ \/ .+ \/ .+ · Back: none$/.test(d || ''));
  check('the device counts it, nothing waits', await p.evaluate(() => [Number(localStorage.getItem('tm.orders')), localStorage.getItem('tm.pending'), location.search]), [orders + 1, '', '']);
  check('the done view is live (not waiting for a finger)', await p.$$eval('.sheet-done button:not([hidden])', (bs) => bs.every((b) => !b.disabled)), true);
  const asked = calls.length;
  await p.reload();
  await ready(p);
  await p.waitForTimeout(1500);
  check('a reload asks nothing and opens nothing', [calls.length - asked, await p.evaluate(() => tee.review.isOpen)], [0, false]);
  await ctx.close();

  // ---------- back from paying, the design no longer on this device ----------
  {
    const { ctx: c2, p: p2 } = await context();
    await p2.goto(`${BASE}?shop=test`);
    await ready(p2);
    // Another payment made elsewhere, paid; this device has nothing waiting.
    const made = await (await shop.fetch('/', {
      method: 'POST',
      headers: { Origin: new URL(BASE).origin },
      body: JSON.stringify({ do: 'checkout', order: { front: start, back: null, colour: 'olive', size: 'S', region: 'eu' }, back: BASE }),
    })).json();
    stripe.pay(made.id);
    await p2.goto(`${BASE}?paid=${made.id}`);
    await ready(p2);
    await p2.waitForFunction(() => document.getElementById('tip').classList.contains('on'), null, { timeout: 20000 });
    check('paid, nothing to show: a word', await text(p2, '#tip'), 'Order TM-0002 is paid. Thank you!');
    check('…the review stays shut', await p2.evaluate(() => tee.review.isOpen), false);
    await c2.close();
  }

  // ---------- everyone else: the prototype's pretend order ----------
  {
    const { ctx: c3, p: p3 } = await context({ width: 320, height: 568 });
    const before = calls.length;
    await p3.goto(BASE);
    await ready(p3);
    check('no switch: no shop', await p3.evaluate(() => tee.checkout.on), false);
    await toReview(p3);
    check('the prototype says so', await text(p3, '.sheet-order .fine'), 'Prototype: no payment is taken.');
    await tap(p3, '.chart-toggle');
    // The narrowest phone: the size row and the chart fit.
    const fit = await p3.evaluate(() => {
      const sheet = document.querySelector('.sheet').getBoundingClientRect();
      const row = [...document.querySelectorAll('.size button')].map((b) => b.getBoundingClientRect());
      const table = document.querySelector('.size-chart table').getBoundingClientRect();
      return {
        page: document.documentElement.scrollWidth <= innerWidth,
        row: row.every((r) => r.left >= sheet.left && r.right <= sheet.right && Math.abs(r.top - row[0].top) < 1),
        table: table.right <= sheet.right,
      };
    });
    check('320 px wide: the sizes and the chart fit', fit, { page: true, row: true, table: true });
    await p3.screenshot({ path: `${__dirname}/checkout-320.png` });
    await tap(p3, '.chart-toggle');
    await tap(p3, '.size [data-size="L"]');
    check('hold to order (no payment)', await text(p3, '.hold-label'), 'Hold to order · €40');
    await holdIt(p3);
    await p3.waitForFunction(() => !document.querySelector('.sheet-done').hidden, null, { timeout: 20000 });
    check('a pretend order, as before', [await text(p3, '.sheet-done h2'), await text(p3, '.done-fine')], ['Order placed', 'Prototype: nothing was charged and nothing ships.']);
    check('…and the shop never asked', calls.length - before, 0);
    await c3.close();
  }

  check('no other outside requests', odd, []);
  console.log('errors', errs);
  console.log(fails ? `${fails} FAILED` : 'all ok');
  await browser.close();
  await shop.dispose();
  process.exit(fails || errs.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

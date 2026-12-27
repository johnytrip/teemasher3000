// The real checkout (steps 16a and 16b), against a pretend Stripe and the
// shop's own server on this computer (shop-kit.js): sizes, the payment page
// and back, the shop's problems, a paid order; and the prototype's pretend
// order for everyone else.
//
// It needs a build that names a pretend server, served on its own port:
//   VITE_SHOP_SERVER=https://teemasher-shop.e2e-test.workers.dev/ npx vite build --outDir /tmp/dist-shop
//   npx vite preview --outDir /tmp/dist-shop --port 4174 --strictPort --bypass-lock
//   node e2e/checkout.js [http://localhost:4174/] [chromium|webkit]
const { shopKit, STRIPE } = require('./shop-kit.js');

const BASE = process.argv[2] || 'http://localhost:4174/';

(async () => {
  const kit = await shopKit({ base: BASE, engine: process.argv[3] });
  const { stripe, shop, calls, check, context, ready, toReview, holdIt, tap, text, shown } = kit;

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
    order: { front: start, back: null, colour: 'black', size: 'M', region: 'eu', credits: [], gift: null },
    back: BASE,
  });
  check('Stripe\'s total', await text(p, '#total'), '40.00');
  await tap(p, '#back');
  await p.waitForFunction(() => window.tee && tee.review && tee.review.isOpen && !document.querySelector('.pay-msg').hidden, null, { timeout: 90000 });
  check('back unpaid: the review, with a word', await text(p, '.pay-msg'), 'Not paid: nothing was charged. Hold to pay to try again.');
  check('…the same design, locked in', await p.evaluate(() => [{ ...tee.prints.front.slots }, tee.picker.locked.size, tee.hasBack]), [start, 3, false]);
  check('…size and colour kept', await p.evaluate(() => [tee.review.size, tee.character.tee.colour.id]), ['M', 'black']);
  check('…the address clean, nothing waiting', await p.evaluate(() => [location.search, localStorage.getItem('tm.pending')]), ['', '']);

  // The shop says no: a word, and the hold is back.
  kit.mode = 'error';
  await holdIt(p);
  await p.waitForFunction(() => document.querySelector('.pay-msg').textContent.includes('problem'), null, { timeout: 20000 });
  check('a shop problem: said, and ready again', [await text(p, '.pay-msg'), await p.$eval('.hold', (b) => b.disabled), p.url().startsWith(BASE)],
    ['The shop had a problem. Nothing was charged. Try again in a minute.', false, true]);
  kit.mode = 'down';
  await holdIt(p);
  await p.waitForFunction(() => document.querySelector('.pay-msg').textContent.includes('reached'), null, { timeout: 20000 });
  check('no connection: said', await text(p, '.pay-msg'), (t) => t.startsWith('The shop couldn\'t be reached'));
  check('…nothing waiting', await p.evaluate(() => localStorage.getItem('tm.pending')), '');
  kit.mode = 'ok';

  // Now paid: the order, numbered, in the server's database and on Stripe's payment.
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
  // The first look is a full set: two credits.
  check('the device keeps its credits, nothing waits', await p.evaluate(() => [tee.wallet.credits(), localStorage.getItem('tm.pending'), location.search]), [2, '', '']);
  check('the done view is live (not waiting for a finger)', await p.$$eval('.sheet-done button:not([hidden])', (bs) => bs.every((b) => !b.disabled)), true);
  const asked = calls.length;
  await p.reload();
  await ready(p);
  await p.waitForTimeout(1500);
  check('a reload asks only what its credits are worth, and opens nothing', [calls.slice(asked).map((c) => c.do), await p.evaluate(() => tee.review.isOpen)], [['codes'], false]);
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
    check('paid, nothing to show: a word', await text(p2, '#tip'), 'Order TM-0002 is paid. Thank you! 2 credits for your next tee: kept on this phone.');
    check('…and the credits, kept', await p2.evaluate(() => tee.wallet.credits()), 2);
    check('…the review stays shut', await p2.evaluate(() => tee.review.isOpen), false);

    // Someone else's payment link, while this device's own design waits at Stripe.
    await p2.evaluate(() => localStorage.setItem('tm.pending', JSON.stringify({
      front: { ...tee.prints.front.slots }, back: null, colour: 'black', size: 'M', region: 'eu', credits: tee.wallet.codes().slice(0, 1), gift: null, at: Date.now(), opened: 'cs_test_9999x',
    })));
    await p2.goto(`${BASE}?paid=${made.id}`);
    await ready(p2);
    await p2.waitForFunction(() => document.getElementById('tip').classList.contains('on'), null, { timeout: 20000 });
    check('another payment\'s link: this design isn\'t shown as paid', await p2.evaluate(() => tee.review.isOpen), false);
    check('…it keeps waiting, and its credit is still here', await p2.evaluate(() => [JSON.parse(localStorage.getItem('tm.pending')).opened, tee.wallet.credits()]), ['cs_test_9999x', 2]);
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
    // A tap instead of a hold (a screen reader's double-tap sends one click):
    // the first asks for a second, which orders; alone it lapses (step 19).
    const press = () => p3.$eval('.hold', (b) => b.click());
    await press();
    check('one tap: "Tap again to order"', [await text(p3, '.hold-label'), await p3.evaluate(() => document.querySelector('.sheet-done').hidden)], ['Tap again to order · €40', true]);
    await p3.waitForFunction(() => document.querySelector('.hold-label').textContent.startsWith('Hold'), null, { timeout: 8000 }).catch(() => {});
    check('…which lapses after a few seconds, nothing ordered', [await text(p3, '.hold-label'), await p3.evaluate(() => document.querySelector('.sheet-done').hidden)], ['Hold to order · €40', true]);
    await press();
    await press();
    await p3.waitForFunction(() => !document.querySelector('.sheet-done').hidden, null, { timeout: 20000 });
    check('a pretend order, by two taps', [await text(p3, '.sheet-done h2'), await text(p3, '.done-fine')], ['Order placed', 'Prototype: nothing was charged and nothing ships.']);
    check('…and the shop never asked', calls.length - before, 0);
    await c3.close();
  }

  await kit.end();
})().catch((e) => { console.error(e); process.exit(1); });

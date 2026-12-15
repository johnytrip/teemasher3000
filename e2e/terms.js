// The shop's terms page (step 16d), against the shop's own server on this
// computer (shop-kit.js), whose settings hold made-up seller details: the
// review's line before payment and its link, the page in a tab of its own
// with the seller's details from the server, the page on a narrow phone,
// the details missing when the server can't be reached, and no line in the
// prototype's pretend order.
//
// It needs the same build as checkout.js, served on its own port:
//   VITE_SHOP_SERVER=https://teemasher-shop.e2e-test.workers.dev/ npx vite build --outDir /tmp/dist-shop
//   npx vite preview --outDir /tmp/dist-shop --port 4174 --strictPort --bypass-lock
//   node e2e/terms.js [http://localhost:4174/] [chromium|webkit]
const { shopKit } = require('./shop-kit.js');

const BASE = process.argv[2] || 'http://localhost:4174/';
const SETTINGS = {
  SELLER_NAME: 'Example Prints',
  SELLER_ADDRESS: '1 Example Street, 10115 Example Town, Exampleland',
  SELLER_ID: 'Reg. no. 12 345 678',
  SELLER_EMAIL: 'shop@example.test',
  SELLER_PHONE: '+00 123 456 789',
  SELLER_VAT_NOTE: 'Not a VAT payer (made-up note).',
};

(async () => {
  const kit = await shopKit({ base: BASE, engine: process.argv[3], settings: SETTINGS });
  const { calls, check, context, ready, toReview, tap, text, shown } = kit;
  const details = (p) => p.$$eval('[data-seller]', (els) => Object.fromEntries(els.map((e) => [e.dataset.seller, e.textContent])));
  const filled = (p) => p.waitForFunction(() => ![...document.querySelectorAll('[data-seller]')].some((e) => e.textContent === '…'), null, { timeout: 20000 });
  const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  // ---------- the test shop: the line before payment, and the link ----------
  const { ctx, p } = await context();
  await p.goto(`${BASE}?shop=test`);
  await ready(p);
  await toReview(p);
  check('the review says posting and returns before payment', await text(p, '.terms-line'),
    'Posted within 3 weeks. Returns within 14 days of delivery; you pay the postage back. Terms and privacy');
  check('…with the terms, in a tab of their own', await p.$eval('.terms-line a', (a) => [new URL(a.href).pathname.endsWith('/terms.html'), a.target, a.rel]), [true, '_blank', 'noopener']);
  await p.screenshot({ path: `${__dirname}/terms-review.png` });
  const asked = calls.length;
  const [t] = await Promise.all([ctx.waitForEvent('page'), tap(p, '.terms-line a')]);
  await t.waitForLoadState();
  await filled(t);
  check('the terms page opens', [await t.title(), new URL(t.url()).pathname.endsWith('/terms.html')], ['TeeMasher 3000 · Terms and privacy', true]);
  check('…and asks the server for the seller', calls.slice(asked), [{ do: 'seller' }]);
  check('the seller, as the server\'s settings have it', await details(t), {
    name: 'Example Prints',
    address: '1 Example Street, 10115 Example Town, Exampleland',
    id: 'Reg. no. 12 345 678',
    email: 'shop@example.test',
    phone: '+00 123 456 789',
    note: 'Not a VAT payer (made-up note).',
  });
  check('…email and phone as links', await t.$$eval('.seller a', (as) => as.map((a) => a.getAttribute('href'))), ['mailto:shop@example.test', 'tel:+00123456789']);
  check('…nothing to complain about', await shown(t, '.seller-msg'), false);
  check('the design stays in the game\'s tab', await p.evaluate(() => [tee.review.isOpen, tee.picker.locked.size]), [true, 3]);
  check('390 px wide: the page fits', await fits(t), true);
  await t.screenshot({ path: `${__dirname}/terms-390.png` });
  await t.setViewportSize({ width: 320, height: 568 });
  check('320 px wide: the page fits', await fits(t), true);
  await t.screenshot({ path: `${__dirname}/terms-320.png`, fullPage: true });
  await t.close();

  // No connection: the page says so, and the details aren't there.
  kit.mode = 'down';
  const q = await ctx.newPage();
  await q.goto(`${BASE}terms.html`);
  await filled(q);
  check('no connection: the details aren\'t given', Object.values(await details(q)), ['not given yet', 'not given yet', 'not given yet', 'not given yet', 'not given yet', '']);
  check('…and the page says why', await text(q, '.seller-msg'), 'The seller\'s details couldn\'t be loaded just now. Reload the page to try again.');
  kit.mode = 'ok';
  await ctx.close();

  // ---------- the prototype: no line ----------
  {
    const { ctx: c2, p: p2 } = await context();
    await p2.goto(BASE);
    await ready(p2);
    await toReview(p2);
    check('the prototype: no terms line', [await shown(p2, '.terms-line'), await text(p2, '.sheet-order .fine')], [false, 'Prototype: no payment is taken.']);
    await c2.close();
  }

  await kit.end();
})().catch((e) => { console.error(e); process.exit(1); });

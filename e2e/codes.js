// Credits and gifts as codes (step 16c), against a pretend Stripe and the
// shop's own server on this computer (shop-kit.js). Four phones:
//   A buys a full set (two credits), keeps one and gives one to a friend;
//   B, the friend, opens the gift's link, pays less, and closes Stripe's page
//     without coming back (the next visit finds the order paid);
//   A's credit comes back; A leaves a payment page unpaid, then pays with
//     both credits;
//   C opens the link A saves, which brings A's new credits, and types used
//     and broken codes;
//   D, with no ?shop=test, still gets the prototype's pretend tickets and gifts.
//
// It needs the same build as checkout.js, served on its own port:
//   VITE_SHOP_SERVER=https://teemasher-shop.e2e-test.workers.dev/ npx vite build --outDir /tmp/dist-shop
//   npx vite preview --outDir /tmp/dist-shop --port 4174 --strictPort --bypass-lock
//   node e2e/codes.js [http://localhost:4174/] [chromium|webkit]
const { shopKit, STRIPE } = require('./shop-kit.js');

const BASE = process.argv[2] || 'http://localhost:4174/';
const CODE = /^TEE-[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/;
const dayOf = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

(async () => {
  const kit = await shopKit({ base: BASE, engine: process.argv[3] });
  const { stripe, shop, calls, check, context, ready, toReview, holdIt, tap, text, shown } = kit;
  const rows = async (sql) => (await shop.db.prepare(sql).all()).results;
  const tipNow = async (p) => {
    await p.waitForFunction(() => document.getElementById('tip').classList.contains('on'), null, { timeout: 30000 });
    return text(p, '#tip');
  };
  // M, then hold: on to Stripe's payment page, whose id it returns.
  async function toStripe(p, total) {
    await tap(p, '.size [data-size="M"]');
    check(`…hold to pay · ${total}`, await text(p, '.hold-label'), `Hold to pay · ${total}`);
    await holdIt(p);
    await p.waitForURL(`${STRIPE}**`, { timeout: 20000 });
    return p.url().match(/\/c\/pay\/(\w+)$/)[1];
  }
  const doneView = (p) => p.waitForFunction(() => window.tee && tee.review && !document.querySelector('.sheet-done').hidden, null, { timeout: 90000 });
  const kicker = (p) => p.$eval('.ticket .ticket-kicker', (e) => e.textContent).catch(() => null);

  // ---------- A: two credits with a full set; one kept, one given ----------
  const { ctx: ca, p: a } = await context();
  await a.goto(`${BASE}?shop=test`);
  await ready(a);
  await toReview(a);
  await toStripe(a, '€40');
  await tap(a, '#pay');
  await doneView(a);
  check('A paid: order 1', await text(a, '.sheet-done h2'), 'Order TM-0001');
  const earned = (await rows('SELECT code, kind, earned_by, nth FROM codes ORDER BY nth'));
  check('the server made two credit codes for it', earned.map((r) => [r.kind, r.earned_by, r.nth, CODE.test(r.code)]), [['credit', 1, 1, true], ['credit', 1, 2, true]]);
  const [c1, c2] = earned.map((r) => r.code);
  check('…kept on A\'s phone', await a.evaluate(() => tee.wallet.codes()), [c1, c2]);
  check('two tickets', await kicker(a), 'Earned with this order · 1 of 2');
  await tap(a, '.keep');
  await a.waitForFunction(() => document.querySelector('.ticket .ticket-kicker')?.textContent === 'Full set bonus', null, { timeout: 20000 });
  check('one kept, the bonus next', await kicker(a), 'Full set bonus');
  await tap(a, '.give');
  await a.waitForFunction(() => document.querySelector('.gifts .gift-card'), null, { timeout: 20000 });
  const [gift] = await rows("SELECT code, parent, until FROM codes WHERE kind = 'gift'");
  check('the server made a gift from the bonus credit', [CODE.test(gift.code), gift.parent], [true, c2]);
  check('…30 days', Math.round((Date.parse(gift.until) - Date.now()) / 86400000), 30);
  const card = await a.$eval('.gifts .gift-card', (c) => ({ say: c.querySelector('.gift-say').textContent, code: c.querySelector('.gift-code').textContent, url: c.querySelector('.gift-url').textContent }));
  const giftUrl = `${BASE}?code=${gift.code}&shop=test`;
  check('the gift card: its code, its link, its last day', card, {
    say: `Send this to a friend: a free piece off their next tee, if they order by ${dayOf(gift.until)}. Your credit comes back to you when they use it, or after that if they don't.`,
    code: gift.code,
    url: giftUrl,
  });
  await a.waitForFunction(() => !document.querySelector('.wallet').hidden, null, { timeout: 20000 });
  check('A\'s wallet: one credit, one with a friend', await text(a, '.wallet'), 'You have 1 credit: a piece of your next tee is free. One more is with a friend as a gift.');
  check('…and a link to keep them safe', [await shown(a, '.save-card'), await text(a, '.save-card .gift-code'), await text(a, '.save-card .gift-url')],
    [true, `${c1} · ${c2}`, `${BASE}?code=${c1},${c2}&shop=test`]);
  await a.screenshot({ path: `${__dirname}/codes-done.png` });

  // ---------- B, the friend: the gift link ----------
  const { ctx: cb, p: b } = await context();
  await b.goto(giftUrl);
  await ready(b);
  check('B: the gift, said', await tipNow(b), `A friend gave you a free piece. It comes off your next tee, if you order by ${dayOf(gift.until)}.`);
  check('…the address clean', await b.evaluate(() => location.search), '');
  check('…in the test shop, with the gift', await b.evaluate(() => [tee.checkout.test, tee.wallet.hasGift()]), [true, true]);
  await toReview(b);
  check('…a piece free', await b.$$eval('.lines .free', (ls) => ls.length), 1);
  const bSession = await toStripe(b, '€35');
  check('B\'s order names the gift', [calls.at(-1).order.gift, calls.at(-1).order.credits], [gift.code, []]);
  check('…Stripe\'s total', await text(b, '#total'), '35.00');
  // Paid at Stripe, and the page closed: back to the site another way.
  stripe.pay(bSession);
  await b.goto(BASE);
  await ready(b);
  await doneView(b);
  check('B, back another way: the order, paid', await text(b, '.sheet-done h2'), 'Order TM-0002');
  check('…the friend\'s credit comes back', [await shown(b, '.friend-note'), await text(b, '.friend-note')], [true, 'Your friend\'s gift is used: they get their credit back.']);
  check('…B\'s own two credits, the gift gone', await b.evaluate(() => [tee.wallet.credits(), tee.wallet.hasGift()]), [2, false]);
  check('the gift is used by order 2', (await rows(`SELECT used_by FROM codes WHERE code = '${gift.code}'`))[0].used_by, 2);

  // ---------- A again: the credit is back ----------
  await a.reload();
  await ready(a);
  check('A: the news', await tipNow(a), 'Your friend used your gift: your credit is back.');
  check('…two credits now', await a.evaluate(() => [tee.wallet.credits(), tee.wallet.lent()]), [2, 0]);
  await toReview(a);
  check('…two pieces free', await a.$$eval('.lines .free', (ls) => ls.length), 2);
  const left = await toStripe(a, '€30');
  check('A\'s order names both credits', calls.at(-1).order.credits, [c1, c2]);
  // Back another way, unpaid: the design and a word; the codes free again.
  await a.goto(BASE);
  await ready(a);
  await a.waitForFunction(() => tee.review.isOpen && document.querySelector('.pay-msg').textContent, null, { timeout: 60000 });
  check('A, back another way unpaid: said', await text(a, '.pay-msg'), 'Not paid: nothing was charged. Hold to pay to try again.');
  check('…the credits still there', await a.evaluate(() => tee.wallet.credits()), 2);
  await toStripe(a, '€30');
  check('the payment page left unpaid is closed at Stripe', stripe.sessions.get(left).status, 'expired');
  await tap(a, '#pay');
  await doneView(a);
  check('A paid with both: order 3', await text(a, '.sheet-done h2'), 'Order TM-0003');
  check('…both used by it', (await rows(`SELECT used_by FROM codes WHERE code IN ('${c1}', '${c2}')`)).map((r) => r.used_by), [3, 3]);
  check('…two new tickets', await kicker(a), 'Earned with this order · 1 of 2');
  check('…the save card waits for them', await shown(a, '.save-card'), false);
  await tap(a, '.keep');
  await a.waitForFunction(() => document.querySelector('.ticket .ticket-kicker')?.textContent === 'Full set bonus', null, { timeout: 20000 });
  await tap(a, '.keep');
  await a.waitForFunction(() => !document.querySelector('.save-card').hidden, null, { timeout: 20000 });
  check('…both kept', await text(a, '.wallet'), 'You have 2 credits: up to 2 pieces of your next tee are free.');
  const fresh = await a.evaluate(() => tee.wallet.codes());
  check('…two new credits, the old gone', [fresh.length, fresh.every((c) => /^TEE-/.test(c)), fresh.includes(c1)], [2, true, false]);
  const saveUrl = await text(a, '.save-card .gift-url');
  check('…the save link carries them', saveUrl, `${BASE}?code=${fresh.join(',')}&shop=test`);
  await ca.close();
  await cb.close();

  // ---------- C: A's save link; codes typed ----------
  const { ctx: cc, p: c } = await context();
  await c.goto(saveUrl);
  await ready(c);
  check('C: A\'s credits, moved', await tipNow(c), '2 credits added: up to 2 pieces of your next tee are free.');
  check('…on this phone', await c.evaluate(() => tee.wallet.codes()), fresh);
  await toReview(c);
  check('…the code entry, for any code', await text(c, '.code-toggle'), 'Have a code?');
  await tap(c, '.summary');               // the details: lines, shipping, the code entry
  await tap(c, '.code-toggle');
  const typed = async (code) => {
    await c.fill('.code-form input', code);
    await tap(c, '.code-form button');
    await c.waitForFunction(() => document.querySelector('.code-msg').textContent, null, { timeout: 20000 });
    const msg = await text(c, '.code-msg');
    await c.evaluate(() => { document.querySelector('.code-msg').textContent = ''; });
    return msg;
  };
  check('a used credit typed: refused', await typed(c1.toLowerCase()), 'This code has already been used. Check it, or order without it.');
  check('a used gift typed: refused', await typed(gift.code), 'This code has already been used. Check it, or order without it.');
  check('a typo: caught here', await typed(c1.slice(0, -1) + (c1.endsWith('A') ? 'B' : 'A')), 'That code doesn\'t look right. Check it and try again.');
  check('the prototype\'s kind: not here', await typed('TEE-ABCDE'), 'That code doesn\'t look right. Check it and try again.');
  check('…two free still', [await c.$$eval('.lines .free', (ls) => ls.length), await c.evaluate(() => tee.wallet.credits())], [2, 2]);
  await c.screenshot({ path: `${__dirname}/codes-typed.png` });
  await cc.close();

  // ---------- D: no ?shop=test, the prototype's pretend order ----------
  {
    const before = calls.length;
    const { ctx: cd, p: d } = await context();
    await d.goto(BASE);
    await ready(d);
    await toReview(d);
    check('D: the old code entry', await text(d, '.code-toggle'), 'Have a gift code?');
    await tap(d, '.size [data-size="L"]');
    await holdIt(d);
    await doneView(d);
    check('a pretend order, two pretend tickets', [await text(d, '.sheet-done h2'), await kicker(d)], ['Order placed', 'Earned with this order · 1 of 2']);
    await tap(d, '.give');
    await d.waitForFunction(() => document.querySelector('.gifts .gift-card'), null, { timeout: 20000 });
    const pc = await d.$eval('.gifts .gift-card', (c) => ({ say: c.querySelector('.gift-say').textContent, code: c.querySelector('.gift-code').textContent, url: c.querySelector('.gift-url').textContent }));
    check('the pretend gift card', [pc.say, /^TEE-[A-Z2-9]{5}$/.test(pc.code), pc.url], [
      'Send this to a friend: a free piece off their next tee, and your credit comes back when they buy.', true, `${BASE}?gift=${pc.code}`,
    ]);
    const { ctx: ce, p: e } = await context();
    await e.goto(pc.url);
    await ready(e);
    check('the pretend gift link, on another phone', await tipNow(e), 'A friend gave you a free piece. It comes off your next tee.');
    await toReview(e);
    await tap(e, '.size [data-size="L"]');
    check('…a piece off', await text(e, '.hold-label'), 'Hold to order · €35');
    check('…and the shop never asked', calls.length - before, 0);
    await cd.close();
    await ce.close();
  }

  await kit.end();
})().catch((e) => { console.error(e); process.exit(1); });

// v0.12, the to-do list: the layout (no turn arrows, chips 75 px, the strip
// higher, the part marks beside him, his feet clear of the strip on a phone
// on its side), Enter on any chip, the full set's fireworks, his news in a
// bubble of its own, the Tutorial button as an open/close switch that
// resumes, and no page zoom.
//   node e2e/look12.js [http://localhost:4173/] [screenshot folder]
const { chromium, devices } = require('playwright');

const BASE = process.argv[2] || 'http://localhost:4173/';
const SHOTS = process.argv[3] || __dirname;
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let fails = 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(label, got, want) {
  const ok = typeof want === 'function' ? want(got) : same(got, want);
  if (!ok) fails++;
  console.log(ok ? 'ok  ' : 'FAIL', label, ok ? '' : `got ${JSON.stringify(got)}${typeof want === 'function' ? '' : `, want ${JSON.stringify(want)}`}`);
}
const ready = (p) => p.waitForFunction(() => window.tee?.character?.tee && document.getElementById('stage').classList.contains('ready'), null, { timeout: 180000 });
const box = (p, s) => p.$eval(s, (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; });
// Where his feet and hands are on the screen (the skeleton, projected).
const body = (p) => p.evaluate(() => {
  const c = tee.character, cam = tee.stage.camera, v = new tee.character.root.position.constructor();
  // The left-most on the screen of the bones so named, and the lowest.
  const at = (name) => {
    const pts = [];
    c.root.traverse((o) => {
      if (!o.isBone || !new RegExp(name, 'i').test(o.name)) return;
      o.getWorldPosition(v).project(cam);
      pts.push([Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)]);
    });
    return pts.length ? [Math.min(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))] : null;
  };
  return { foot: at('foot'), hand: at('hand'), head: at('head') };
});

(async () => {
  const b = await chromium.launch({ args: GL });
  const errs = [];

  // ---------- a phone ----------
  {
    const ctx = await b.newContext(devices['iPhone 13']);
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('seen')) { localStorage.setItem('tm.tour', 'done'); sessionStorage.setItem('seen', '1'); } });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(BASE);
    await ready(p);
    await p.waitForTimeout(1200);

    check('no turn arrows', [await p.$('#turn-left'), await p.$('#turn-right')], [null, null]);
    const chip = await box(p, '.chip');
    check('chips 75 px', [chip.w, chip.h], [75, 75]);
    const rails = await box(p, '#rails');
    check('the strip clear of the bottom edge (39 px or more)', 844 - rails.b >= 39, true);
    const dots = await box(p, '.part-dots'), him = await body(p);
    check('the part marks halfway down, left of his hand', [dots.t + dots.h / 2 > 844 * 0.3 && dots.t + dots.h / 2 < 844 * 0.6, dots.r < him.hand[0]], [true, true]);
    check('his feet above the strip', him.foot[1] < rails.t, true);
    await p.screenshot({ path: `${SHOTS}/look12-phone.png` });

    // Fireworks round the print.
    const pops = await p.evaluate(async () => { tee.fireworks(); await new Promise((r) => setTimeout(r, 900)); return document.querySelectorAll('.burst').length; });
    check('fireworks: bursts on screen', pops >= 3, true);
    await p.screenshot({ path: `${SHOTS}/look12-fireworks.png` });
    await p.waitForFunction(() => !document.querySelector('.burst'), null, { timeout: 5000 }).catch(() => {});
    check('…gone after', await p.$('.burst'), null);

    // His news: his own bubble, by his head, magenta, with its "!".
    await p.evaluate(() => tee.tell('A friend gave you a free piece. It comes off your next tee.'));
    await p.waitForFunction(() => document.getElementById('tip').classList.contains('on'), null, { timeout: 10000 });
    await p.waitForTimeout(800);
    const news = await p.evaluate(() => {
      const t = document.getElementById('tip');
      return { mood: t.classList.contains('mood-news'), side: t.dataset.side, badge: getComputedStyle(t, '::before').backgroundImage.startsWith('url('), /* the build inlines it */ live: document.getElementById('tip-live').textContent };
    });
    check('news: a bubble by his head, with the "!"', [news.mood, ['left', 'right', 'above'].includes(news.side), news.badge, news.live], [true, true, true, 'A friend gave you a free piece. It comes off your next tee.']);
    await p.screenshot({ path: `${SHOTS}/look12-news.png` });
    await p.waitForFunction(() => !document.getElementById('tip').classList.contains('on'), null, { timeout: 15000 });
    check('…and it goes', true, true);

    // The Tutorial button: open, on a step, closed, open again there.
    const step = () => p.evaluate(() => [tee.tour.active, document.getElementById('tour').dataset.step, document.getElementById('help').getAttribute('aria-expanded')]);
    await p.tap('#help');
    await p.waitForFunction(() => tee.tour.active, null, { timeout: 10000 });
    check('? opens the tour at step 1', await step(), [true, 'spin', 'true']);
    await p.evaluate(() => tee.tour.did('spin'));
    await p.waitForFunction(() => document.getElementById('tour').dataset.step === 'colour', null, { timeout: 10000 });
    await p.tap('#help');
    await p.waitForFunction(() => !tee.tour.active, null, { timeout: 10000 });
    check('? again closes it', (await step())[0] + ' ' + (await step())[2], 'false false');
    await p.waitForTimeout(500);
    await p.tap('#help');
    await p.waitForFunction(() => tee.tour.active, null, { timeout: 10000 });
    check('? reopens it where it was', await step(), [true, 'colour', 'true']);
    await p.tap('.tour-skip');
    await p.waitForFunction(() => !tee.tour.active, null, { timeout: 10000 });
    await p.reload();
    await ready(p);
    await p.waitForTimeout(800);
    await p.tap('#help');
    await p.waitForFunction(() => tee.tour.active, null, { timeout: 10000 });
    check('…after Skip and a reload too', (await step())[1], 'colour');
    // To the end: then the button starts over.
    for (const id of ['colour', 'piece', 'part', 'lock']) {
      await p.evaluate((d) => tee.tour.did(d), id);
      await p.waitForTimeout(1700);
    }
    await p.waitForFunction(() => !tee.tour.active, null, { timeout: 15000 });
    await p.waitForTimeout(500);
    await p.tap('#help');
    await p.waitForFunction(() => tee.tour.active, null, { timeout: 10000 });
    check('after the last step, ? starts from step 1', (await step())[1], 'spin');

    // No page zoom: pinches cancelled, no double-tap zoom.
    const zoom = await p.evaluate(() => {
      const e = new Event('gesturestart', { cancelable: true });
      document.dispatchEvent(e);
      return [e.defaultPrevented, getComputedStyle(document.getElementById('help')).touchAction, getComputedStyle(document.getElementById('stage')).touchAction];
    });
    check('no zoom: pinch cancelled, double-tap zoom off', zoom, [true, 'manipulation', 'none']);

    // On its side: his feet still above the strip.
    await p.setViewportSize({ width: 844, height: 390 });
    await p.waitForTimeout(1500);
    const r2 = await box(p, '#rails'), him2 = await body(p);
    check('on its side: his feet above the strip', him2.foot[1] < r2.t, true);
    const so2 = await box(p, '#sound'), h2 = await box(p, '#help');
    check('…his head between the top buttons', so2.r < him2.head[0] && him2.head[0] < h2.l, true);
    await p.screenshot({ path: `${SHOTS}/look12-side.png` });
    await ctx.close();
  }

  // ---------- a computer: Enter on a chip ----------
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(() => localStorage.setItem('tm.tour', 'done'));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(BASE);
    await ready(p);
    await p.waitForTimeout(1000);
    const was = await p.evaluate(() => tee.picker.rows.upper.index);
    // Tab to the strip, then to the chip left of the middle one.
    await p.keyboard.press('Tab');
    await p.keyboard.press('Tab');
    const label = await p.evaluate(() => document.activeElement.getAttribute('aria-label'));
    await p.keyboard.press('Enter');
    await p.waitForFunction(() => tee.picker.locked.has('upper'), null, { timeout: 15000 }).catch(() => {});
    const now = await p.evaluate(() => [tee.picker.rows.upper.index, tee.picker.locked.has('upper'), tee.picker.part]);
    check(`Enter on a side chip (${label}) puts it in the middle and locks it in`, [now[0] === was - 1, now[1]], [true, true]);
    await ctx.close();
  }

  // ---------- 320 px ----------
  {
    const ctx = await b.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => localStorage.setItem('tm.tour', 'done'));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(BASE);
    await ready(p);
    await p.waitForTimeout(1000);
    check('320 px: nothing sideways to scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const dots = await box(p, '.part-dots'), him = await body(p);
    check('320 px: the part marks on screen, left of his hand', [dots.l >= 0, dots.r < him.hand[0]], [true, true]);
    await p.screenshot({ path: `${SHOTS}/look12-320.png` });
    await ctx.close();
  }

  check('no errors', errs, []);
  console.log(fails ? `${fails} FAILED` : 'all ok');
  await b.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

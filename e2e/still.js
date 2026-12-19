// Step 18: the still while the 3D view loads, and the two rotate arrows.
// - The still: the scene this phone last used, the phone's cut or the wide
//   one; shown before the 3D view (and the largest paint), gone after it;
//   the live view lands on the same picture (screenshots to compare).
// - The arrows: halfway down at each edge, 44 px or more, named; with no
//   back a tap offers one, turned the way tapped; with a back each turns him
//   that way to the other side; hidden (and out of the Tab order) in the
//   review; reached by keyboard.
//   node e2e/still.js [http://localhost:4173/] [screenshot folder]
const { chromium } = require('playwright');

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
const ready = (p) => p.waitForFunction(() => window.tee?.character?.tee && document.getElementById('stage').classList.contains('ready'), null, { timeout: 120000 });

(async () => {
  const b = await chromium.launch({ args: GL });
  const errs = [];
  // (A laptop at 1x: software GL at 2x on a big screen takes seconds a frame.)
  const phone = async (viewport = { width: 390, height: 844 }, scene = null) => {
    const ctx = await b.newContext({ viewport, deviceScaleFactor: viewport.width > 900 ? 1 : 2 });
    await ctx.addInitScript((s) => {
      localStorage.setItem('tm.tour', 'done');
      if (s) localStorage.setItem('tm.look.bg', s);
    }, scene);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    return { ctx, p };
  };

  // ---------- the still, with the model held back so it stays ----------
  for (const [label, viewport, scene, want] of [
    ['phone, first visit', { width: 390, height: 844 }, null, 'room-tall'],
    ['phone, casino last time', { width: 390, height: 844 }, 'casino', 'casino-tall'],
    ['laptop, tent city last time', { width: 1280, height: 800 }, 'tents', 'tents-wide'],
  ]) {
    const { ctx, p } = await phone(viewport, scene);
    let release;
    const held = new Promise((r) => { release = r; });
    await ctx.route('**/models/**', async (route) => { await held; route.continue(); });
    await p.goto(BASE);
    await p.waitForFunction(() => document.getElementById('still')?.classList.contains('on'), null, { timeout: 60000 });
    check(`${label}: the still shows ${want}`, await p.$eval('#still', (i) => [new URL(i.src).pathname.split('/').pop(), i.naturalWidth > 0, getComputedStyle(i).opacity]), [`${want}.webp`, true, '1']);
    if (label === 'phone, first visit') {
      // (Chrome counts no full-screen picture as the largest paint: it takes
      // it for a background. Here: it is up, decoded, before the 3D view.)
      check('…on screen before the 3D view', await p.evaluate(() => [document.getElementById('still').complete, document.getElementById('stage').classList.contains('ready')]), [true, false]);
      check('…under the vignette, which shows already', await p.$eval('#film', (f) => getComputedStyle(f).opacity), '1');
      await p.screenshot({ path: `${SHOTS}/still-before.png` });
    }
    release();
    await ready(p);
    await p.waitForFunction(() => !document.getElementById('still'), null, { timeout: 60000 });
    check(`${label}: gone once the 3D view is in`, await p.$('#still'), null);
    if (label === 'phone, first visit') {
      await p.waitForTimeout(1200);
      await p.screenshot({ path: `${SHOTS}/still-after.png` });
    }
    await ctx.close();
  }

  // ---------- the arrows ----------
  {
    const { ctx, p } = await phone();
    await p.goto(BASE);
    await ready(p);
    await p.waitForTimeout(1000);
    const box = (s) => p.$eval(s, (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top + r.height / 2), Math.round(r.width), Math.round(r.height)]; });
    const [l, r] = [await box('#turn-left'), await box('#turn-right')];
    check('arrows at each edge, halfway down, 44 px or more', [l[0], r[0] + r[2], l[1], r[1], l[2] >= 44 && l[3] >= 44, r[2] >= 44 && r[3] >= 44], [12, 378, 422, 422, true, true]);
    check('…named for what they do', [await p.getAttribute('#turn-left', 'aria-label'), await p.getAttribute('#turn-right', 'aria-label')], ['Turn him left, to the back', 'Turn him right, to the back']);
    const angle = () => p.evaluate(() => tee.spin.target ?? tee.spin.angle);
    const a0 = await angle();
    await p.click('#turn-left');
    await p.waitForFunction(() => document.getElementById('ask').classList.contains('on'), null, { timeout: 20000 });
    check('no back: the left arrow offers one, turned left', [await p.evaluate(() => tee.spin.facing), (await angle()) < a0], ['back', true]);
    await p.click('.ask-yes');
    await p.waitForFunction(() => tee.hasBack && tee.side === 'back', null, { timeout: 20000 });
    await p.waitForFunction(() => tee.spin.mode === 'rest', null, { timeout: 20000 });
    const a1 = await angle();
    await p.click('#turn-right');
    await p.waitForTimeout(300);
    check('with a back: the right arrow turns him right, to the front', [await p.evaluate(() => [tee.spin.facing, tee.side]), (await angle()) > a1], [['front', 'front'], true]);
    await p.waitForFunction(() => tee.spin.mode === 'rest', null, { timeout: 20000 });
    check('…and the names now say the back', await p.getAttribute('#turn-right', 'aria-label'), 'Turn him right, to the back');
    const a2 = await angle();
    await p.click('#turn-left');
    await p.waitForTimeout(300);
    check('…the left arrow turns him left, to the back', [await p.evaluate(() => [tee.spin.facing, tee.side]), (await angle()) < a2], [['back', 'back'], true]);
    await p.waitForFunction(() => tee.spin.mode === 'rest', null, { timeout: 20000 });
    // by keyboard
    await p.focus('#turn-right');
    await p.keyboard.press('Enter');
    await p.waitForTimeout(300);
    check('by keyboard: Enter on an arrow turns him', await p.evaluate(() => tee.spin.facing), 'front');
    await p.screenshot({ path: `${SHOTS}/still-arrows.png` });
    // in the review: hidden, and out of reach
    await p.evaluate(() => tee.review.open());
    await p.waitForFunction(() => tee.review.isOpen, null, { timeout: 20000 });
    await p.waitForTimeout(800);
    check('in the review: hidden and inert', await p.$$eval('.turn-button', (bs) => bs.map((x) => [getComputedStyle(x).opacity, x.inert])), [['0', true], ['0', true]]);
    await ctx.close();
  }

  // ---------- 320 px: the arrows clear of the strip and the buttons ----------
  {
    const { ctx, p } = await phone({ width: 320, height: 568 });
    await p.goto(BASE);
    await ready(p);
    await p.waitForTimeout(800);
    const hit = await p.evaluate(() => ['turn-left', 'turn-right'].map((id) => {
      const r = document.getElementById(id).getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.turn-button')?.id;
    }));
    check('320 px: each arrow is on top where it sits', hit, ['turn-left', 'turn-right']);
    check('320 px: nothing sideways to scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await p.screenshot({ path: `${SHOTS}/still-arrows-320.png` });
    await ctx.close();
  }

  check('no errors', errs, []);
  console.log(fails ? `${fails} FAILED` : 'all ok');
  await b.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

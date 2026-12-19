// Step 18: the still while the 3D view loads: the scene this phone last
// used, the phone's cut or the wide one; shown before the 3D view (and the
// largest paint), gone after it; the live view lands on the same picture
// (screenshots to compare). (Step 18's rotate arrows went in v0.12.)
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

  check('no errors', errs, []);
  console.log(fails ? `${fails} FAILED` : 'all ok');
  await b.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

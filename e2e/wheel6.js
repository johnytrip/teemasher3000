// The strip on a Mac: a trackpad's stream of small wheel events (sent in the
// page at 60 Hz, as a trackpad does), a mouse wheel's notches, mouse drags.
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:4173/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '');
  await p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 60000 });
  await p.waitForTimeout(1200);
  const st = () => p.evaluate(() => { const r = tee.picker.rows[tee.picker.part]; return [r.index, Math.round(r.el.scrollLeft), r.el.style.scrollSnapType || 'css']; });
  const box = await p.evaluate(() => { const r = document.getElementById('rails').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  // a trackpad: n events of (dx, dy), 16 ms apart, then the glide's quiet end
  const pad = async (dx, dy, n) => {
    await p.evaluate(([dx, dy, n, x, y]) => new Promise((done) => {
      const el = document.elementFromPoint(x, y); let i = 0;
      const t = setInterval(() => {
        el.dispatchEvent(new WheelEvent('wheel', { deltaX: dx, deltaY: dy, deltaMode: 0, bubbles: true, cancelable: true, clientX: x, clientY: y }));
        if (++i >= n) { clearInterval(t); done(); }
      }, 16);
    }), [dx, dy, n, ...box]);
    await p.waitForTimeout(900);
  };
  const notch = async (dy, n = 1, gap = 300) => { for (let i = 0; i < n; i++) { await p.mouse.wheel(0, dy); await p.waitForTimeout(gap); } await p.waitForTimeout(700); };
  await p.mouse.move(box[0], box[1]);
  // (Waits for the strip to come to rest: with software GL its animation
  // can outlast a fixed wait.)
  const check = async (label, want) => {
    await p.waitForFunction(() => { const r = tee.picker.rows[tee.picker.part]; return !r.el.style.scrollSnapType && Math.abs(r.el.scrollLeft - r.index * 96) < 2; }, null, { timeout: 5000 }).catch(() => {});
    const s = await st();
    console.log(s[0] === want ? 'ok  ' : 'FAIL', label, s);
  };
  await check('start', 1);
  await pad(-6, 0, 10); await check('trackpad left 10x6px → 0', 0);
  await pad(5, 1, 12); await check('trackpad right 12x5px, a little vertical → 1', 1);
  await pad(0, 1, 5); await check('trackpad nudge 5x1px → stays 1', 1);
  await pad(0, 8, 12); await check('two fingers up/down 12x8px → 2', 2);
  await pad(-3, 0, 80); await check('long slow glide left 80x3px → 0', 0);
  await notch(4); await check('one small notch (Mac mouse, 4px) → 1', 1);
  await notch(4); await check('another → 2', 2);
  await notch(-100); await check('one big notch up (100px) → 1', 1);
  await notch(-4, 1); await check('one small notch up → 0', 0);
  await notch(4, 2, 400); await check('two slow notches down → 2', 2);
  const drag = async (dx, steps = 8, hold = 150) => {
    await p.mouse.move(box[0], box[1]); await p.mouse.down();
    for (let i = 1; i <= steps; i++) { await p.mouse.move(box[0] + (dx * i) / steps, box[1]); await p.waitForTimeout(16); }
    await p.waitForTimeout(hold); await p.mouse.up(); await p.waitForTimeout(800);
  };
  await drag(30); await check('slow drag right 30px → 1', 1);
  await drag(-5); await check('drag 5px (a click) → stays 1', 1);
  await drag(-20); await check('slow drag left 20px → 2', 2);
  await drag(60, 4, 0); await check('quick flick right 60px → 0 or 1', (await st())[0] <= 1 ? (await st())[0] : -1);
  const chip = await p.evaluate(() => { const r = tee.picker.rows[tee.picker.part].el.children[2].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await p.mouse.click(...chip); await p.waitForTimeout(800); await check('click chip 2 → 2', 2);
  console.log('snap back on:', (await st())[2], 'errors', errs);
  await b.close();
})();

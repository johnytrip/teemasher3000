// Step 12c/12d: the Tutorial button; no AI lines; no Plain scene. (Since
// v0.12 the button opens and closes the tour, resuming: e2e/look12.js.)
const { chromium, devices } = require('playwright');
const S = __dirname;
const ARGS = ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const ready = (p) => p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 90000 });
const state = (p) => p.evaluate(() => {
  const bar = document.getElementById('tour'), say = document.getElementById('say');
  const h = document.getElementById('help');
  return { hidden: bar.hidden, on: bar.classList.contains('on'), step: bar.dataset.step, count: bar.querySelector('.tour-count').textContent,
    say: say.querySelector('.say-text').textContent, sayOn: say.classList.contains('on'), active: tee.tour.active,
    stored: localStorage.getItem('tm.tour'), helpOp: getComputedStyle(h).opacity, helpPE: getComputedStyle(h).pointerEvents };
});
const box = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; }, sel);
const ok = (c, m) => console.log(c ? 'ok  ' : 'FAIL', m);
(async () => {
  const b = await chromium.launch({ args: ARGS });
  const errs = [];
  const fetches = [];
  for (const [name, opts] of [['iPhone 13', devices['iPhone 13']], ['iPhone SE', devices['iPhone SE']], ['desk', { viewport: { width: 1280, height: 760 } }]]) {
    const ctx = await b.newContext(opts);
    await ctx.addInitScript(() => { try { localStorage.setItem('tm.tour', 'done'); localStorage.setItem('tm.look.bg', 'plain'); } catch {} });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(`${name}: ${e.message}`)); p.on('console', m => m.type() === 'error' && errs.push(`${name}: ${m.text()}`));
    p.on('request', (r) => { if (r.method() === 'POST') fetches.push(r.url()); });
    await p.goto('http://localhost:4173/'); await ready(p); await p.waitForTimeout(2500);
    const s0 = await state(p);
    const scene = await p.evaluate(() => ({ bg: tee.look.bg, data: document.body.dataset.scene, has3d: document.body.classList.contains('scene-3d') }));
    ok(scene.bg === 'room' && scene.data === 'room', `${name}: stored "plain" falls back to the room ${JSON.stringify(scene)}`);
    ok(!s0.active && !s0.sayOn, `${name}: seen tour stays quiet, no hello line (${JSON.stringify({ a: s0.active, say: s0.sayOn })})`);
    const hb = await box(p, '#help'), sb = await box(p, '#scene'), so = await box(p, '#sound');
    ok(hb.r <= sb.l - 6 && hb.t === sb.t && hb.l > so.r + 6, `${name}: help ${JSON.stringify(hb)} left of scene ${JSON.stringify(sb)}, clear of sound ${JSON.stringify(so)}`);
    await p.screenshot({ path: `${S}/help_${name.replace(/ /g, '')}_0.png` });
    // Tap: the tour from step 1.
    if (opts.hasTouch) await p.tap('#help'); else await p.click('#help');
    await p.waitForTimeout(1500);
    const s1 = await state(p);
    ok(s1.active && s1.on && s1.step === 'spin' && s1.count === 'Step 1 of 5' && s1.sayOn && /Spin me/.test(s1.say), `${name}: tap → step 1 ${JSON.stringify({ step: s1.step, count: s1.count, say: s1.say })}`);
    await p.screenshot({ path: `${S}/help_${name.replace(/ /g, '')}_1.png` });
    // Do two steps, then tap again: closed; once more: back on step 3.
    await p.evaluate(() => { tee.tour.did('spin'); });
    await p.waitForTimeout(1700);
    await p.evaluate(() => { tee.tour.did('colour'); });
    await p.waitForTimeout(1700);
    const s2 = await state(p);
    ok(s2.step === 'piece', `${name}: on to step 3 (${s2.step})`);
    if (opts.hasTouch) await p.tap('#help'); else await p.click('#help');
    await p.waitForTimeout(1200);
    const s3 = await state(p);
    ok(!s3.active && !s3.sayOn, `${name}: tap mid-tour → closed`);
    if (opts.hasTouch) await p.tap('#help'); else await p.click('#help');
    await p.waitForTimeout(1200);
    const s3b = await state(p);
    ok(s3b.active && s3b.step === 'piece' && s3b.count === 'Step 3 of 5', `${name}: tap again → step 3 again (${s3b.step})`);
    // Skip, then the button brings it back where it was.
    if (opts.hasTouch) await p.tap('.tour-skip'); else await p.click('.tour-skip');
    await p.waitForTimeout(800);
    const s4 = await state(p);
    ok(!s4.active && s4.stored === 'done' && !s4.sayOn, `${name}: skip ends it`);
    if (opts.hasTouch) await p.tap('#help'); else await p.click('#help');
    await p.waitForTimeout(1200);
    const s5 = await state(p);
    ok(s5.active && s5.step === 'piece', `${name}: after skip, tap → step 3`);
    // Hidden while peeking.
    // (Wait for the fade to end, not a fixed time: with software GL a frame
    // takes up to half a second here, so the 0.3 s fade can take a second.)
    const help = (op) => p.waitForFunction((o) => { const v = +getComputedStyle(document.getElementById('help')).opacity; return o ? v > 0.95 : v < 0.05; }, op, { timeout: 5000 }).catch(() => {});
    await p.evaluate(() => tee.openPeek('front')); await help(0);
    const s6 = await state(p);
    ok(+s6.helpOp < 0.05 && s6.helpPE === 'none', `${name}: hidden while peeking (${s6.helpOp}, ${s6.helpPE})`);
    await p.evaluate(() => tee.closePeek()); await help(1);
    const s7 = await state(p);
    ok(+s7.helpOp > 0.95, `${name}: back after the peek (${s7.helpOp})`);
    // A colour swipe and a lock: no AI line, the tour moves on as before.
    await p.evaluate(() => { tee.spin.opts?.onVertical?.(1); });
    // Scene button cycles Room → Casino → Tents → Room.
    const order = [];
    for (let i = 0; i < 3; i++) { await p.click('#scene', { force: true }); await p.waitForTimeout(300); order.push(await p.evaluate(() => tee.look.bg)); }
    ok(order.join() === 'casino,tents,room', `${name}: scene order ${order.join(' → ')}`);
    // Landscape phone: the tour bar at the top must not run under the buttons.
    if (name === 'iPhone 13') {
      await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(800);
      const tb = await box(p, '#tour'), h2 = await box(p, '#help'), so2 = await box(p, '#sound');
      ok(tb.r <= h2.l && tb.l >= so2.r, `landscape: tour bar ${JSON.stringify(tb)} between sound ${JSON.stringify(so2)} and help ${JSON.stringify(h2)}`);
      await p.screenshot({ path: `${S}/help_land.png` });
      await p.setViewportSize({ width: 568, height: 320 }); await p.waitForTimeout(800);
      const tb3 = await box(p, '#tour'), h3 = await box(p, '#help'), so3 = await box(p, '#sound');
      ok(tb3.r <= h3.l && tb3.l >= so3.r, `landscape 568: tour bar ${JSON.stringify(tb3)} between sound ${JSON.stringify(so3)} and help ${JSON.stringify(h3)}`);
      await p.screenshot({ path: `${S}/help_land568.png` });
    }
    await ctx.close();
  }
  ok(fetches.length === 0, `no POST requests (${fetches.join(', ')})`);
  console.log('errors', errs);
  await b.close();
})();

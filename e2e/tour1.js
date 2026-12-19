const { chromium, devices } = require('playwright');
const S = __dirname;
const ARGS = ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
(async () => {
  const b = await chromium.launch({ args: ARGS });
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => (m.type() === 'error' || m.type() === 'warning') && errs.push(m.type() + ': ' + m.text()));
  await p.goto('http://localhost:4173/?bg=room');
  await p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 90000 });
  const state = () => p.evaluate(() => {
    const bar = document.getElementById('tour'), say = document.getElementById('say');
    return { hidden: bar.hidden, on: bar.classList.contains('on'), step: bar.dataset.step, count: bar.querySelector('.tour-count').textContent,
      say: say.querySelector('.say-text').textContent, sayOn: say.classList.contains('on'), active: tee.tour.active, stored: localStorage.getItem('tm.tour') };
  });
  await p.evaluate(() => { window.__did = []; const d = tee.tour.did; tee.tour.did = (id) => { __did.push(id + '@' + Math.round(performance.now())); d(id); }; });
  await p.waitForTimeout(3500);
  console.log('1', await state());
  await p.screenshot({ path: `${S}/tour_1spin.png` });
  const cdp = await ctx.newCDPSession(p);
  const drag = async (x0, y0, x1, y1) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] });
    for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 12, y: y0 + (y1 - y0) * i / 12, id: 1 }] }); await p.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await drag(150, 420, 330, 425);   // on his legs: clear of the part marks beside him (v0.12)
  console.log('swiped at', await p.evaluate(() => Math.round(performance.now())));
  await p.waitForFunction(() => tee.tour && document.getElementById('tour').dataset.step !== 'spin', null, { timeout: 30000 });
  console.log('moved on at', await p.evaluate(() => Math.round(performance.now())));
  await p.waitForTimeout(600);
  console.log('2', await state());
  await p.screenshot({ path: `${S}/tour_2colour.png` });
  await drag(195, 420, 195, 250);
  await p.waitForTimeout(3500);
  console.log('3', await state());
  await p.screenshot({ path: `${S}/tour_3piece.png` });
  await p.evaluate(() => tee.picker.rows[tee.picker.part].go(tee.picker.rows[tee.picker.part].index + 1));
  await p.waitForTimeout(3500);
  console.log('4', await state());
  await p.screenshot({ path: `${S}/tour_4part.png` });
  await p.evaluate(() => tee.picker.step(1));
  await p.waitForTimeout(3500);
  console.log('5', await state());
  await p.screenshot({ path: `${S}/tour_5lock.png` });
  await p.evaluate(() => tee.picker.rows[tee.picker.part].pick());
  await p.waitForTimeout(1500);
  console.log('end', await state());
  await p.screenshot({ path: `${S}/tour_6end.png` });
  await p.waitForTimeout(2000);
  console.log('end+2s', await state(), await p.evaluate(() => __did));
  await p.reload();
  await p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 90000 });
  await p.waitForTimeout(3000);
  console.log('reload', await state());
  console.log('errors', errs);
  await b.close();
})();

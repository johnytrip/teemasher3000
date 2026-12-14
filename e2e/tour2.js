const { chromium, devices } = require('playwright');
const S = __dirname;
const ARGS = ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const ready = (p) => p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 90000 });
const state = (p) => p.evaluate(() => {
  const bar = document.getElementById('tour'), say = document.getElementById('say');
  return { hidden: bar.hidden, on: bar.classList.contains('on'), op: getComputedStyle(bar).opacity, step: bar.dataset.step,
    say: say.querySelector('.say-text').textContent, sayOn: say.classList.contains('on'), active: tee.tour.active, stored: localStorage.getItem('tm.tour'), url: location.search };
});
(async () => {
  const b = await chromium.launch({ args: ARGS });
  const errs = [];
  // Phone: Skip, then a reload, then ?tour, then the question pauses it.
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:4173/?bg=casino'); await ready(p);
  await p.waitForTimeout(3000);
  console.log('casino start', await state(p));
  await p.screenshot({ path: `${S}/tour_casino.png` });
  await p.tap('.tour-skip'); await p.waitForTimeout(800);
  console.log('skipped', await state(p));
  await p.reload(); await ready(p); await p.waitForTimeout(3000);
  console.log('reload', await state(p));
  await p.goto('http://localhost:4173/?tour&bg=tents'); await ready(p); await p.waitForTimeout(3000);
  console.log('?tour', await state(p));
  await p.screenshot({ path: `${S}/tour_tents.png` });
  await p.evaluate(() => tee.askBack('tap')); await p.waitForTimeout(800);
  console.log('asking', await state(p));
  await p.screenshot({ path: `${S}/tour_ask.png` });
  await p.tap('.ask-skip'); await p.waitForTimeout(2500);
  console.log('after ask', await state(p));
  await ctx.close();
  // Desktop: the mouse lines.
  const d = await b.newContext({ viewport: { width: 1280, height: 760 } });
  const q = await d.newPage();
  q.on('pageerror', e => errs.push(e.message)); q.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await q.goto('http://localhost:4173/'); await ready(q); await q.waitForTimeout(3000);
  console.log('desk', await state(q));
  await q.screenshot({ path: `${S}/tour_desk.png` });
  await q.keyboard.press('Tab'); 
  console.log('errors', errs);
  await b.close();
})();

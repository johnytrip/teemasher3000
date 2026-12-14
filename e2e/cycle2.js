// The Scene button: a random other scene each tap, the room's colours on
// every control, remembered; the quality guard's state over time.
const { chromium, devices } = require('playwright');
const S = __dirname;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.addInitScript(() => localStorage.setItem('tm.tour', 'done'));
  await p.goto('http://localhost:4173/?bg=room');
  await p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 90000 });
  const seen = [];
  const st = () => p.evaluate(() => ({ scene: document.body.dataset.scene, label: document.getElementById('scene').getAttribute('aria-label'), store: localStorage.getItem('tm.look.bg'), theme: document.querySelector('meta[name=theme-color]').content,
    chip: getComputedStyle(document.querySelector('.chip')).backgroundImage.slice(0, 40), ink: getComputedStyle(document.body).getPropertyValue('--k-ink').trim(), q: tee.stage.quality, lite: document.body.classList.contains('lite') }));
  let prev = (await st()).scene;
  console.log('start', JSON.stringify(await st()));
  for (let i = 0; i < 10; i++) {
    await p.tap('#scene');
    await p.waitForTimeout(1200);
    const s = await st();
    if (s.scene === prev) console.log('SAME SCENE TWICE', s.scene);
    prev = s.scene; seen.push(s.scene);
    if (i < 4 || i === 9) console.log(i, JSON.stringify(s));
  }
  console.log('seen', seen.join(' '));
  const want = 'casino tents room casino tents room casino tents room casino';
  console.log(seen.join(' ') === want ? 'ORDER OK' : 'ORDER WRONG, want ' + want);
  await p.screenshot({ path: `${S}/cy_last.png` });
  await p.reload();
  await p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 90000 });
  console.log('after reload', await p.evaluate(() => [document.body.dataset.scene, localStorage.getItem('tm.look.bg')]), 'errors', errs);
  await b.close();
})();

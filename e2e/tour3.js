const { chromium, devices } = require('playwright');
const S = __dirname;
const ARGS = ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const LIST = [
  ['se', devices['iPhone SE']],

  ['pixel5', devices['Pixel 5']],
  ['ip13land', devices['iPhone 13 landscape']],


];
(async () => {
  const b = await chromium.launch({ args: ARGS });
  for (const [name, opts] of LIST) {
    const ctx = await b.newContext({ ...opts, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:4173/?bg=room');
    await p.waitForFunction(() => window.tee && tee.character, null, { timeout: 90000 });
    await p.waitForTimeout(4500);
    const r = await p.evaluate(() => {
      const rect = (id) => { const e = document.getElementById(id); const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
      return { vw: innerWidth, vh: innerHeight, say: rect('say'), side: document.getElementById('say').dataset.side, tour: rect('tour'), on: document.getElementById('tour').classList.contains('on'), sound: rect('sound'), scene: rect('scene'), rails: rect('rails') };
    });
    console.log(name, JSON.stringify(r), errs);
    await p.screenshot({ path: `${S}/t3_${name}.png` });
    await ctx.close();
  }
  await b.close();
})();

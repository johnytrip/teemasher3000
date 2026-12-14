// Zoomed in: the whole torso, in the close look and the review, phone and desk.
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [name, opts] of [['phone', { ...devices['iPhone 13'], deviceScaleFactor: 1 }], ['desk', { viewport: { width: 1440, height: 900 } }]]) {
    const p = await (await b.newContext(opts)).newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(() => localStorage.setItem('tm.tour', 'done'));
    await p.goto('http://localhost:4173/?bg=room');
    await p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 60000 });
    await p.waitForTimeout(1200);
    console.log(name, 'torso', await p.evaluate(() => { const t = tee.character.decals.front.userData.focus.torso; return t && [t.size.toFixed(3), t.width.toFixed(3), tee.character.decals.front.userData.focus.size.toFixed(3)]; }));
    await p.evaluate(() => tee.openPeek()); await p.waitForTimeout(2500);
    await p.screenshot({ path: `shots/t_${name}_peek.png` });
    await p.evaluate(() => tee.closePeek()); await p.waitForTimeout(1500);
    await p.evaluate(() => tee.review.open()); await p.waitForTimeout(2500);
    await p.screenshot({ path: `shots/t_${name}_review.png` });
    console.log(name, 'errors', errs);
    await p.close();
  }
  await b.close();
})();

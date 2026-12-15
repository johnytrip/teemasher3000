const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://localhost:4173/');
  await p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 60000 });
  await p.waitForTimeout(1000);
  const centre = () => p.evaluate(() => { const f = tee.character.decals.front.userData.focus; const v = f.center.clone().project(tee.stage.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
  const tap = (xy, dt = 0) => p.evaluate(([x, y, dt]) => tee.spin.tap(performance.now() + dt, x, y), [...xy, dt]);
  const c = await centre();
  await tap(c); await p.waitForTimeout(1200);
  console.log('peek', await p.evaluate(() => tee.peeking));
  await tap(c); await tap(c, 120); await p.waitForTimeout(1500);
  console.log('double-tap in peek → closed, no turn, no ask', await p.evaluate(() => [tee.peeking, tee.spin.facing, document.getElementById('ask').hidden, location.hash]));
  // resize while peeking: the frame follows
  await tap(c); await p.waitForTimeout(1200);
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(1500);
  console.log('landscape peek', await p.evaluate(() => [tee.peeking, innerWidth, innerHeight, document.getElementById('peek').getBoundingClientRect().top]));
  await p.screenshot({ path: `${__dirname}/p3_land.png` });
  console.log('errors', errs);
  await b.close();
})();

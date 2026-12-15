// Tap on the print: a close look while the design is unfinished (with the
// hint back to editing), the review once it is finished.
const { chromium, devices } = require('playwright');
const S = process.argv[2] || __dirname;   // where screenshots go (e2e/ by default)
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:4173/?bg=room');
  await p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  // Aim only once the camera has stopped moving: with software GL a frame
  // takes up to 0.7 s here, so the zoom back out of a close look takes
  // seconds, and a tap aimed while it moves misses the print.
  const still = async () => {
    for (let i = 0; i < 60; i++) {
      if (await p.evaluate(() => new Promise((done) => { const a = tee.stage.camera.position.clone(); requestAnimationFrame(() => requestAnimationFrame(() => done(a.distanceTo(tee.stage.camera.position) < 1e-5))); }))) return;
    }
  };
  const centre = async (s = 'front') => { await still(); return p.evaluate((s) => { const f = tee.character.decals[s].userData.focus; const v = f.center.clone().project(tee.stage.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, s); };
  const tapAt = async ([x, y]) => { await p.touchscreen.tap(x, y); await p.waitForTimeout(1600); };
  const st = () => p.evaluate(() => ({
    peeking: tee.peeking, review: tee.review.isOpen, hash: location.hash, locked: tee.spin.locked,
    hint: document.getElementById('peek').hidden ? null : document.querySelector('.peek-sub').textContent,
    body: document.body.className, rails: getComputedStyle(document.getElementById('rails')).opacity,
    scene: getComputedStyle(document.getElementById('scene')).opacity, tex: tee.prints.front.texture.image.width,
  }));
  console.log('start', await st());
  await tapAt(await centre());
  console.log('tap print (unfinished) → peek', await st());
  await p.screenshot({ path: S + '/p1_peek.png' });
  await tapAt([30, 300]);
  console.log('tap anywhere → closed', await st());
  // hint button
  await tapAt(await centre());
  await p.tap('.peek-edit'); await p.waitForTimeout(1200);
  console.log('Keep editing → closed', await st());
  // back gesture
  await tapAt(await centre());
  await p.goBack(); await p.waitForTimeout(1200);
  console.log('back gesture → closed', await st());
  // lock the upper piece, peek again: 1 of 3
  await p.evaluate(() => tee.picker.rows[tee.picker.part].pick()); await p.waitForTimeout(1500);
  await tapAt(await centre());
  console.log('after one lock', await st());
  // double-tap while peeking closes it, no turn
  const c = await centre();
  await p.touchscreen.tap(...c); await p.waitForTimeout(100); await p.touchscreen.tap(...c); await p.waitForTimeout(1500);
  console.log('double-tap → closed, not turned', await st(), await p.evaluate(() => [tee.spin.facing, document.getElementById('ask').hidden]));
  // Escape closes (desktop keyboard path)
  await tapAt(await centre());
  await p.keyboard.press('Escape'); await p.waitForTimeout(1200);
  console.log('Escape → closed', await st());
  // finish the front: lock center and bottom, skip the back → review
  await p.evaluate(() => tee.picker.rows[tee.picker.part].pick());
  await p.waitForFunction(() => tee.picker.part === 'bottom'); await p.waitForTimeout(600);
  await p.evaluate(() => tee.picker.rows[tee.picker.part].pick());
  await p.waitForFunction(() => !document.getElementById('ask').hidden, null, { timeout: 5000 }); await p.waitForTimeout(800);
  // tap on the ghost back while asking: nothing
  await tapAt(await centre('back'));
  console.log('asking, tap print → nothing', await st());
  await p.tap('.ask-skip');
  await p.waitForFunction(() => tee.review.isOpen, null, { timeout: 8000 }); await p.waitForTimeout(1500);
  await tapAt(await centre());
  console.log('review, tap print → editing', await st());
  await tapAt(await centre());
  console.log('finished, tap print → review', await st());
  await p.screenshot({ path: S + '/p2_review.png' });
  console.log('errors', errs);
  await b.close();
})();

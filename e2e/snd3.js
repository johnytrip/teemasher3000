// The audio must start on the first tap, with the browser's real rule
// (a gesture is needed), on a touch phone and with a mouse.
const { chromium, devices } = require('playwright');
const ARGS = ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=user-gesture-required'];
(async () => {
  const b = await chromium.launch({ args: ARGS });
  for (const [name, opts] of [['phone', devices['Pixel 5']], ['desk', { viewport: { width: 1280, height: 760 } }]]) {
    const ctx = await b.newContext(opts);
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => localStorage.setItem('tm.tour', 'done'));
    await p.goto('http://localhost:4173/');
    await p.waitForFunction(() => window.tee && tee.character, null, { timeout: 90000 });
    const st = () => p.evaluate(() => tee.sound.state);
    console.log(name, 'before', await st());
    if (name === 'phone') {
      const cdp = await ctx.newCDPSession(p);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 60, y: 200, id: 1 }] });
      await p.waitForTimeout(100);
      console.log(name, 'finger down', await st());
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await p.mouse.click(60, 200);
    }
    await p.waitForTimeout(400);
    console.log(name, 'after first tap', await st());
    await p.tap?.('#sound').catch(() => p.click('#sound'));
    await p.waitForTimeout(300);
    console.log(name, 'switched off', await st(), await p.evaluate(() => tee.sound.on));
    await p.click('#sound').catch(() => {});
    await p.waitForTimeout(300);
    console.log(name, 'on again', await st(), await p.evaluate(() => tee.sound.on), 'errors', errs);
    await ctx.close();
  }
  await b.close();
})();

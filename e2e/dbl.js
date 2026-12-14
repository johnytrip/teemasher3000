const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:4173/');
  await p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 90000 });
  await p.waitForTimeout(800);
  const dbl = async (x = 300, y = 200) => { await p.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    const o = { bubbles: true, clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', isPrimary: true };
    for (let i = 0; i < 2; i++) { el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new PointerEvent('pointerup', o)); }
  }, [x, y]); await p.waitForTimeout(250); };
  const tap1 = async (x, y) => { await p.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    const o = { bubbles: true, clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', isPrimary: true };
    el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new PointerEvent('pointerup', o));
  }, [x, y]); };
  const st = () => p.evaluate(() => ({ side: tee.side, back: tee.hasBack, facing: tee.spin.facing, asking: !document.getElementById('ask').hidden && document.getElementById('ask').classList.contains('on'), review: tee.review.isOpen, label: document.getElementById('rail-name').textContent }));
  const log = async (t) => console.log(t.padEnd(26), JSON.stringify(await st()));
  await dbl(); await p.waitForTimeout(900); await log('1 dbl, no back');
  await p.click('.ask-skip'); await p.waitForTimeout(1200); await log('2 skip');
  await dbl(); await p.waitForTimeout(900); await p.click('.ask-yes'); await p.waitForTimeout(1200); await log('3 dbl + add');
  await dbl(); await p.waitForTimeout(1200); await log('4 dbl (to front)');
  await dbl(); await p.waitForTimeout(1200); await log('5 dbl (to back)');
  const lock = () => p.evaluate(() => tee.picker.rows[tee.picker.part].pick());
  await p.waitForFunction(() => tee.picker.part === 'upper'); await p.waitForTimeout(400);
  await lock(); await p.waitForFunction(() => tee.picker.part === 'center'); await p.waitForTimeout(500);
  await lock(); await p.waitForFunction(() => tee.picker.part === 'bottom'); await p.waitForTimeout(500);
  await lock();
  await p.waitForFunction(() => tee.review.isOpen, null, { timeout: 20000 }); await p.waitForTimeout(1500);
  const rs = () => p.evaluate(() => document.querySelector('.review-side').textContent);
  console.log('6 review open, side btn', await rs());
  await dbl(195, 250); await p.waitForTimeout(900); console.log('7 dbl in review, side btn', await rs(), JSON.stringify(await st()));
  // remove the back in the review, then double-tap → offer, skip → review again
  await p.click('.summary'); await p.waitForTimeout(800);
  await p.click('.back-toggle'); await p.waitForTimeout(800); await log('8 back removed');
  await p.click('.summary'); await p.waitForTimeout(800);
  await dbl(195, 250); await p.waitForTimeout(1400); await log('9 dbl in review, no back');
  await p.click('.ask-skip'); await p.waitForTimeout(1400); await log('10 skip → review');
  // single tap on the print in review still returns to editing
  await tap1(195, 250); await p.waitForTimeout(1500); await log('11 single tap print');
  console.log('errors', errs);
  await b.close();
})();

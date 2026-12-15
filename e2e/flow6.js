const { chromium, devices } = require('playwright');
const S = process.argv[2] || __dirname;   // where screenshots go (e2e/ by default)
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:4173/');
  await p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 60000 });
  await p.waitForTimeout(800);
  const lock = async () => p.evaluate(() => tee.picker.rows[tee.picker.part].pick());
  const settle = () => p.waitForFunction(() => tee.spin.mode === 'rest', null, { timeout: 15000 });
  console.log('tris', await p.evaluate(() => [tee.character.decals.front.userData.triangles, tee.character.decals.back.userData.triangles]));
  // front: pick Fuzz on center, lock all three
  await lock(); await p.waitForFunction(() => tee.picker.part === 'center'); await p.waitForTimeout(500);
  await p.evaluate(() => tee.picker.rows.center.go(0)); await p.waitForTimeout(900);
  await lock(); await p.waitForFunction(() => tee.picker.part === 'bottom'); await p.waitForTimeout(500);
  await lock();
  await p.waitForFunction(() => !document.getElementById('ask').hidden, null, { timeout: 5000 });
  await settle(); await p.waitForTimeout(600);
  console.log('ask:', await p.evaluate(() => [document.querySelector('.ask-title').textContent, tee.spin.facing, tee.review.isOpen, tee.prints.back.slots]));
  await p.screenshot({ path: S + '/n1_ask.png' });
  await p.click('.ask-yes');
  await p.waitForTimeout(800);
  console.log('after add:', await p.evaluate(() => [tee.side, tee.hasBack, tee.picker.part, [...tee.picker.locked], document.getElementById('rail-name').textContent]));
  // back: rocket on upper
  await p.evaluate(() => tee.picker.rows.upper.go(2)); await p.waitForTimeout(900);
  await lock(); await p.waitForFunction(() => tee.picker.part === 'center'); await p.waitForTimeout(500);
  await lock(); await p.waitForFunction(() => tee.picker.part === 'bottom'); await p.waitForTimeout(500);
  console.log('slots', await p.evaluate(() => [tee.prints.front.slots, tee.prints.back.slots]));
  await p.screenshot({ path: S + '/n2_backedit.png' });
  await lock();
  await p.waitForFunction(() => tee.review.isOpen, null, { timeout: 30000 }); await settle(); await p.waitForTimeout(1500);
  console.log('review:', await p.evaluate(() => [tee.spin.facing, document.querySelector('.summary-sub').textContent, document.querySelector('.review-side').textContent, document.querySelector('.review-side').hidden, tee.prints.back.texture.image.width]));
  await p.screenshot({ path: S + '/n3_review_back.png' });
  await p.click('.review-side'); await settle(); await p.waitForTimeout(1500);
  console.log('side:', await p.evaluate(() => [tee.spin.facing, document.querySelector('.review-side').textContent]));
  await p.screenshot({ path: S + '/n4_review_front.png' });
  await p.click('.summary'); await p.waitForTimeout(1200);
  console.log('lines:', await p.evaluate(() => [...document.querySelectorAll('.lines li')].map(l => l.textContent).join(' | ') + ' TOTAL ' + document.querySelector('.total strong').textContent));
  await p.screenshot({ path: S + '/n5_details.png' });
  // remove the back
  await p.click('.back-toggle'); await p.waitForTimeout(1200);
  console.log('removed:', await p.evaluate(() => [tee.hasBack, document.querySelector('.total strong').textContent, document.querySelector('.review-side').hidden, document.querySelector('.back-toggle').textContent, tee.character.decals.back.visible]));
  // add it back from review
  await p.click('.back-toggle');
  await p.waitForFunction(() => !document.getElementById('ask').hidden && !tee.review.isOpen, null, { timeout: 5000 });
  await p.click('.ask-skip');
  await p.waitForFunction(() => tee.review.isOpen, null, { timeout: 5000 }); await p.waitForTimeout(1000);
  console.log('skipped:', await p.evaluate(() => [tee.hasBack, document.querySelector('.total strong').textContent]));
  console.log('errors', errs);
  await b.close();
})();

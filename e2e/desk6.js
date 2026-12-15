const { chromium } = require('playwright');
const S = process.argv[2] || __dirname;   // where screenshots go (e2e/ by default)
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:4173/');
  await p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 60000 });
  await p.waitForTimeout(800);
  for (const w of ['center', 'bottom']) { await p.keyboard.press('Enter'); await p.waitForFunction((w) => tee.picker.part === w, w); await p.waitForTimeout(500); }
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => document.getElementById('ask').classList.contains('on'));
  console.log('focus on', await p.evaluate(() => document.activeElement.className));
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
  console.log('arrow ignored while asking:', await p.evaluate(() => tee.picker.rows.bottom.index));
  await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  console.log('added:', await p.evaluate(() => [tee.hasBack, tee.side, tee.picker.part]));
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(900);
  console.log('back upper now', await p.evaluate(() => [tee.prints.back.slots.upper, tee.prints.front.slots.upper]));
  for (const w of ['center', 'bottom']) { await p.keyboard.press('Enter'); await p.waitForFunction((w) => tee.picker.part === w, w); await p.waitForTimeout(500); }
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => tee.review.isOpen); await p.waitForFunction(() => tee.spin.mode === 'rest'); await p.waitForTimeout(1500);
  await p.screenshot({ path: S + '/n6_desk_review.png' });
  console.log('side btn opacity', await p.evaluate(() => getComputedStyle(document.querySelector('.review-side')).opacity));
  // back to editing via Edit, spin to the front: strip edits the front
  await p.click('.review-back'); await p.waitForFunction(() => !tee.review.isOpen); await p.waitForTimeout(600);
  console.log('after close side', await p.evaluate(() => [tee.side, tee.spin.facing]));
  await p.evaluate(() => tee.spin.flip()); await p.waitForFunction(() => tee.spin.mode === 'rest'); await p.waitForTimeout(800);
  console.log('after flip side', await p.evaluate(() => [tee.side, tee.spin.facing, document.getElementById('rail-name').textContent, tee.picker.rows.upper.items[tee.picker.rows.upper.index].id]));
  console.log('errors', errs);
  await b.close();
})();

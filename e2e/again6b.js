const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:4173/');
  await p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 60000 });
  const lockAll = async () => { for (const w of ['center', 'bottom']) { await p.keyboard.press('Enter'); await p.waitForFunction((w) => tee.picker.part === w, w); await p.waitForTimeout(400); } await p.keyboard.press('Enter'); };
  await lockAll(); await p.waitForFunction(() => document.getElementById('ask').classList.contains('on')); await p.keyboard.press('Enter');
  await p.waitForFunction(() => tee.side === "back" && tee.spin.mode === "rest"); await p.waitForTimeout(1500); await lockAll(); await p.waitForFunction(() => tee.review.isOpen); await p.waitForTimeout(800);
  console.log('quote', await p.evaluate(() => { const q = tee.review.quote; return document.querySelector('.total strong').textContent; }));
  await p.click('.size [data-size="M"]');     // the hold waits for a size (step 16)
  await p.focus('.hold'); await p.keyboard.down('Space'); await p.waitForTimeout(3500); await p.keyboard.up('Space');
  await p.waitForFunction(() => !document.querySelector('.sheet-done').hidden);
  console.log('credits', await p.evaluate(() => localStorage.getItem('tm.credits')), 'tickets', await p.evaluate(() => document.querySelectorAll('.ticket').length));
  await p.waitForTimeout(800);
  // keep tickets until "again" is available
  for (let i = 0; i < 3; i++) { if (await p.locator('.keep').isVisible()) { await p.click('.keep'); await p.waitForTimeout(900); } }
  await p.click('.again'); await p.waitForTimeout(1200);
  console.log('after again', await p.evaluate(() => [tee.hasBack, tee.side, tee.picker.part, tee.character.decals.back.visible, tee.review.isOpen]));
  await lockAll(); await p.waitForFunction(() => document.getElementById('ask').classList.contains('on'), null, { timeout: 5000 });
  console.log('asked again: yes');
  console.log('errors', errs);
  await b.close();
})();

// The still images the page shows while the 3D view loads (step 18,
// decision 92): one per scene, Dr Gonzo as the game first draws him, made
// from the game itself so the live view fades in over the same picture.
//
// The camera keeps him the same height on every screen (stage.js, frame()),
// so one wide picture per scene, scaled to the screen's height and centred,
// lines up on a phone and a computer alike: a phone shows its middle.
//
// Run it against a build (see README, "The still images"):
//   npm run build && npx vite preview --port 4180 --strictPort
//   node scripts/stills/capture.mjs http://localhost:4180/
//   python3 scripts/stills/encode.py
// Playwright comes from e2e/node_modules (e2e/README.md).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../../e2e/', import.meta.url));
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:4180/';
const OUT = fileURLToPath(new URL('./png/', import.meta.url));
mkdirSync(OUT, { recursive: true });

// 2:1 at 1000 px high: wide enough for a laptop's screen, sharp enough for
// a phone's (whose screen shows the middle 0.4 to 0.75 of it).
const W = 2000, H = 1000;

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const scene of ['room', 'casino', 'tents']) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  // A first visit with the tour seen: the design the game starts with.
  await ctx.addInitScript(() => localStorage.setItem('tm.tour', 'done'));
  const p = await ctx.newPage();
  await p.goto(`${BASE}?bg=${scene}`);
  await p.waitForFunction(() => window.tee?.character?.tee && document.getElementById('stage').classList.contains('ready'), null, { timeout: 180000 });
  // Only the 3D view; its first frames, before a slow computer's frame-rate
  // guard (stage.js) could lower the quality.
  await p.addStyleTag({ content: 'body > :not(#stage) { visibility: hidden !important; } #stage canvas { opacity: 1 !important; transition: none !important; }' });
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const q = await p.evaluate(() => tee.stage.quality);
  await p.locator('#stage').screenshot({ path: `${OUT}${scene}.png` });
  console.log(scene, 'quality', JSON.stringify(q));
  await ctx.close();
}
await browser.close();

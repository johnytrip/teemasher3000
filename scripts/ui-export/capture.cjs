// Exports the game's UI as transparent PNGs, sorted into folders, for
// remixing in an image editor (README, "Exporting the UI").
//   node scripts/ui-export/capture.cjs [http://localhost:4180/] [ui-export]
// Run it against a build (npx vite preview). Everything is at an iPhone's
// scale: a 390 x 844 screen at 3x, so 1 CSS pixel = 3 image pixels, and one
// pixel of the kit (3 CSS pixels) = 9 image pixels.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || 'http://localhost:4180/';
const OUT = path.resolve(process.argv[3] || 'ui-export');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const W = 390, H = 844, DSF = 3;
const made = [];

const file = (rel) => { const f = path.join(OUT, rel + '.png'); fs.mkdirSync(path.dirname(f), { recursive: true }); made.push(rel); return f; };
const ready = (p) => p.waitForFunction(() => window.tee?.character?.tee && document.getElementById('stage').classList.contains('ready'), null, { timeout: 180000 });
const wait = (p, ms) => p.waitForTimeout(ms);

// Layers: 'all' (as seen), 'ui' (the controls only, on nothing), 'scene'
// (the 3D view only), 'film' (the film grain and scan lines only), 'bezel'
// (the screen's rounded corners only).
const LAYER = {
  all: '',
  ui: `html, body, #stage { background: transparent !important; }
       #stage canvas, #still, #film, .crt, .bezel { visibility: hidden !important; }`,
  scene: `body * { visibility: hidden !important; } #stage, #stage canvas { visibility: visible !important; }`,
  film: `html, body, #stage { background: transparent !important; }
         body * { visibility: hidden !important; } #film, #film *, .crt, .crt * { visibility: visible !important; }`,
  bezel: `html, body, #stage { background: transparent !important; }
          body * { visibility: hidden !important; } .bezel, .bezel * { visibility: visible !important; }`,
};
async function layer(p, name) {
  const css = name.startsWith('only:')
    ? `html, body, #stage { background: transparent !important; }
       body * { visibility: hidden !important; }
       ${name.slice(5)}, ${name.slice(5)} * { visibility: visible !important; }`
    : LAYER[name];
  await p.evaluate((css) => {
    let s = document.getElementById('x-layer');
    if (!s) { s = document.createElement('style'); s.id = 'x-layer'; document.head.appendChild(s); }
    s.textContent = css;
  }, css);
}

// A whole screen: as seen, and its controls alone.
async function screen(p, name) {
  await layer(p, 'all');
  await p.screenshot({ path: file(`04-screens/${name}`) });
  await layer(p, 'ui');
  await p.screenshot({ path: file(`05-screens-ui-only/${name}`), omitBackground: true });
  await layer(p, 'all');
}

// One control, on nothing, with a little room round it for its shadow.
async function piece(p, sel, rel, pad = 6) {
  const loc = p.locator(sel).first();
  if (!(await loc.count()) || !(await loc.isVisible())) { console.log('skip (not shown):', rel); return; }
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  // Only this piece is drawn: not the panel it sits on, nor its neighbours.
  await loc.evaluate((e) => e.setAttribute('data-x-only', ''));
  await layer(p, 'only:[data-x-only]');
  const r = await loc.boundingBox();
  const x = Math.max(0, r.x - pad), y = Math.max(0, r.y - pad);
  const clip = { x, y, width: Math.min(W - x, r.width + 2 * pad), height: Math.min(H - y, r.height + 2 * pad) };
  await p.screenshot({ path: file(rel), clip, omitBackground: true });
  await loc.evaluate((e) => e.removeAttribute('data-x-only'));
  await layer(p, 'all');
}

async function page(b, { tour = false, bg = 'room' } = {}) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await ctx.addInitScript(([tour, bg]) => {
    if (!tour) localStorage.setItem('tm.tour', 'done'); else localStorage.removeItem('tm.tour');
    localStorage.setItem('tm.look.bg', bg);
  }, [tour, bg]);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('page error:', e.message));
  return { ctx, p };
}

(async () => {
  const b = await chromium.launch({ args: GL });

  // ---------- loading ----------
  {
    const { ctx, p } = await page(b);
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#still.on', { timeout: 20000 }).catch(() => {});
    await p.screenshot({ path: file('04-screens/00-loading') });
    await ctx.close();
  }

  // ---------- the lobby ----------
  const { ctx, p } = await page(b);
  await p.goto(BASE);
  await ready(p);
  await wait(p, 2500);
  await screen(p, '01-lobby');

  // The loading bar, half full (it is gone once he has loaded).
  await p.evaluate(() => {
    const l = document.getElementById('loader');
    l.hidden = false; l.classList.remove('done');
    document.getElementById('loader-fill').style.width = '50%';
  });
  await wait(p, 300);
  await piece(p, '#loader', '02-controls/loading/loading-bar');
  await p.evaluate(() => document.getElementById('loader').classList.add('done'));

  // Overlays, each a full screen on nothing.
  for (const name of ['film', 'bezel']) {
    await layer(p, name);
    await p.screenshot({ path: file(`03-overlays/${name === 'film' ? 'film-grain-and-scanlines' : 'screen-corners'}`), omitBackground: true });
  }
  await layer(p, 'all');

  // The top buttons.
  await piece(p, '#sound', '02-controls/top-buttons/sound-on');
  await p.click('#sound'); await wait(p, 400);
  await piece(p, '#sound', '02-controls/top-buttons/sound-off');
  await p.click('#sound'); await wait(p, 400);
  await piece(p, '#help', '02-controls/top-buttons/help');

  // The strip.
  await piece(p, '#rails', '02-controls/strip/strip-whole');
  await piece(p, '.chip[aria-current]', '02-controls/strip/chip-middle-chosen');
  await piece(p, '.chip:not([aria-current])', '02-controls/strip/chip-side');
  await piece(p, '.chip-price', '02-controls/strip/price-tag', 3);
  await piece(p, '.part-dots', '02-controls/strip/part-marks');
  await p.keyboard.press('ArrowDown');
  await p.waitForSelector('#rail-name.on', { timeout: 5000 }).catch(() => {});
  await piece(p, '#rail-name', '02-controls/strip/part-name-plate');
  await p.keyboard.press('ArrowUp');
  await wait(p, 2000);

  // His news, in his bubble.
  await p.evaluate(() => tee.tell('A friend gave you a free piece. It comes off your next tee.'));
  await p.waitForFunction(() => document.getElementById('tip').classList.contains('on'), null, { timeout: 10000 });
  await wait(p, 900);
  await screen(p, '02-his-news');
  await piece(p, '#tip', '02-controls/speech-bubbles/news-bubble', 10);
  await p.waitForFunction(() => !document.getElementById('tip').classList.contains('on'), null, { timeout: 20000 }).catch(() => {});

  // Fireworks on a full set (reduced motion is off for this one).
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.evaluate(() => tee.fireworks());
  await wait(p, 700);
  await screen(p, '03-fireworks');
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await wait(p, 2500);

  // A close look at the print, not finished yet.
  await p.evaluate(() => tee.openPeek());
  await p.waitForFunction(() => document.getElementById('peek').classList.contains('on'), null, { timeout: 10000 });
  await wait(p, 1200);
  await screen(p, '04-not-finished-yet');
  await piece(p, '#peek', '02-controls/cards/not-finished-yet-card', 10);
  await p.evaluate(() => tee.closePeek());
  await wait(p, 1500);

  // Lock in all three: "Add a back?".
  for (const w of ['center', 'bottom']) {
    await p.keyboard.press('Enter');
    await p.waitForFunction((w) => tee.picker.part === w, w, { timeout: 20000 });
    await wait(p, 500);
  }
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => document.getElementById('ask').classList.contains('on'), null, { timeout: 20000 });
  await wait(p, 1200);
  await screen(p, '05-add-a-back');
  await piece(p, '#ask', '02-controls/cards/add-a-back-card', 10);
  await piece(p, '#ask .ask-yes', '02-controls/buttons/pink-button-small');
  await piece(p, '#ask .ask-skip', '02-controls/buttons/dark-button');

  // The review.
  await p.click('#ask .ask-skip');
  await p.waitForFunction(() => tee.review.isOpen, null, { timeout: 20000 });
  await wait(p, 1500);
  await screen(p, '06-review');
  await piece(p, '.review-back', '02-controls/review/back-button');
  await piece(p, '.review-side', '02-controls/review/front-back-button');
  await piece(p, '.sheet', '02-controls/review/sheet-whole', 8);
  await piece(p, '.summary', '02-controls/review/summary');
  await piece(p, '.summary-more', '02-controls/review/details-tab', 3);
  await piece(p, '.size', '02-controls/review/size-row');
  await piece(p, '.size [data-size]', '02-controls/review/size-button');
  await piece(p, '.chart-toggle', '02-controls/review/chart-button');
  await piece(p, '.hold', '02-controls/review/order-button-disabled');

  await p.click('.size [data-size="M"]');
  await wait(p, 600);
  await screen(p, '07-review-size-picked');
  await piece(p, '.size [data-size="M"]', '02-controls/review/size-button-picked');
  await piece(p, '.hold', '02-controls/review/order-button');

  await p.click('.chart-toggle');
  await wait(p, 900);
  await screen(p, '08-size-chart');
  await piece(p, '#size-chart', '02-controls/review/size-chart');
  await piece(p, '.units', '02-controls/review/cm-in-switch');
  await p.click('.chart-toggle');
  await wait(p, 600);

  await p.click('.summary');
  await wait(p, 1200);
  await screen(p, '09-details');
  await piece(p, '.lines', '02-controls/review/details-lines');
  await piece(p, '.back-toggle', '02-controls/review/add-back-button');
  await piece(p, '.region', '02-controls/review/region-switch');
  await piece(p, '.code-toggle', '02-controls/review/gift-code-link');
  await p.click('.code-toggle').catch(() => {});
  await wait(p, 600);
  await piece(p, '.code-form', '02-controls/review/gift-code-field');
  await p.evaluate(() => document.querySelector('.sheet')?.scrollTo?.(0, 0));
  await p.click('.summary');
  await wait(p, 1200);

  // Order (the prototype: two taps), then the card after ordering.
  await p.$eval('.hold', (x) => x.click());
  await wait(p, 400);
  await piece(p, '.hold', '02-controls/review/order-button-tap-again');
  await p.$eval('.hold', (x) => x.click());
  await p.waitForFunction(() => !document.querySelector('.sheet-done').hidden, null, { timeout: 20000 }).catch(() => {});
  await wait(p, 1500);
  await screen(p, '10-ordered');
  await piece(p, '.sheet', '02-controls/after-order/sheet-whole', 8);
  await piece(p, '.tickets', '02-controls/after-order/credits');
  await piece(p, '.keep', '02-controls/after-order/keep-button');
  await piece(p, '.give', '02-controls/after-order/give-button');
  await piece(p, '.gift-card', '02-controls/after-order/save-card');
  await piece(p, '.again', '02-controls/after-order/again-button');
  await ctx.close();

  // ---------- the first-visit tour ----------
  {
    const { ctx, p } = await page(b, { tour: true });
    await p.goto(BASE);
    await ready(p);
    await p.waitForSelector('#tour:not([hidden])', { timeout: 20000 }).catch(() => {});
    await wait(p, 2500);
    await screen(p, '11-tour');
    await piece(p, '#tour', '02-controls/tour/tour-bar');
    await piece(p, '.hint-track', '02-controls/tour/swipe-hint', 4);
    await piece(p, '.tour-skip', '02-controls/tour/skip-button', 3);
    await piece(p, '#say', '02-controls/speech-bubbles/tour-bubble', 10);
    await ctx.close();
  }

  // ---------- the scenes: the room, the casino, the tents ----------
  for (const bg of ['room', 'casino', 'tents']) {
    const { ctx, p } = await page(b, { bg });
    await p.goto(BASE);
    await ready(p);
    await wait(p, 2500);
    await piece(p, '#scene', `02-controls/top-buttons/scene-${bg}`);
    await layer(p, 'scene');
    await p.screenshot({ path: file(`06-backgrounds/${bg}-with-him`) });
    await p.evaluate(() => { tee.character.root.visible = false; });
    await wait(p, 2000);
    await p.screenshot({ path: file(`06-backgrounds/${bg}-empty`) });
    await ctx.close();
  }

  await b.close();
  console.log(`${made.length} files in ${OUT}`);
})();

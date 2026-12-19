// The strip, the flow and the prices follow the shop's list (step 17a).
// Each case serves the page its own designs.json, made from today's pieces:
// one graphic in all, one design of two parts, uneven rows (three with an
// empty chip, one, none), every row allowed empty, today's full 3 × 3, and
// a broken list.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const URL = process.argv[2] || 'http://localhost:4173/';
const real = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/designs/designs.json'), 'utf8'));
const SLOTS = ['upper', 'center', 'bottom'];

// A list from today's pieces: rows { slot: [design ids] }.
function list(rows, { blank = [], start = null } = {}) {
  const ids = [...new Set(Object.values(rows).flat())];
  return {
    start,
    designs: ids.map((id) => real.designs.find((d) => d.id === id)),
    slots: Object.fromEntries(SLOTS.map((s) => [s, {
      blank: blank.includes(s),
      pieces: (rows[s] || []).map((id) => real.slots[s].pieces.find((p) => p.design === id)),
    }])),
  };
}

let fails = 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(label, got, want) {
  const ok = same(got, want);
  if (!ok) fails++;
  console.log(ok ? 'ok  ' : 'FAIL', label, ok ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}

async function open(b, served) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  if (served) {
    await p.route('**/designs/designs.json', (r) => (typeof served === 'number'
      ? r.fulfill({ status: served, body: 'gone' })
      : r.fulfill({ contentType: 'application/json', body: JSON.stringify(served) })));
  }
  await p.goto(URL);
  return { ctx, p, errs };
}
const ready = (p) => p.waitForFunction(() => window.tee && tee.character && tee.character.tee, null, { timeout: 90000 });
const strip = (p) => p.evaluate(() => ({
  rows: [...document.querySelectorAll('.rail')].map((r) => [...r.querySelectorAll('.chip')].map((c) => c.getAttribute('aria-label'))),
  marks: document.querySelector('.part-dots').hidden ? 0 : document.querySelectorAll('.part-dot').length,
  part: tee.picker.part,
  slots: { ...tee.prints.front.slots },
}));
const tourCount = async (p) => {
  await p.waitForFunction(() => !document.getElementById('tour').hidden, null, { timeout: 20000 });
  return p.evaluate(() => document.querySelector('.tour-count').textContent);
};
const says = (p, text) => p.waitForFunction((t) => document.getElementById('say-live').textContent.includes(t), text, { timeout: 20000 })
  .then(() => true, () => false);
// The strip's name plate, or his news bubble (v0.12).
const label = (p, text) => p.waitForFunction((t) => ['rail-name', 'tip'].some((id) => document.getElementById(id).textContent.includes(t)), text, { timeout: 15000 })
  .then(() => true, () => false);
const lock = (p) => p.evaluate(() => tee.picker.rows[tee.picker.part].pick());
const onPart = (p, part) => p.waitForFunction((x) => tee.picker.part === x, part, { timeout: 10000 });
const asked = async (p) => {
  await p.waitForFunction(() => !document.getElementById('ask').hidden, null, { timeout: 10000 });
  return p.evaluate(() => document.querySelector('.ask-price').textContent);
};
const review = async (p) => {
  await p.click('.ask-skip');
  await p.waitForFunction(() => tee.review.isOpen, null, { timeout: 15000 });
  return p.evaluate(() => [document.querySelector('.summary-sub').textContent, document.querySelector('.total strong').textContent]);
};
const go = (p, part, i) => p.evaluate(([x, n]) => tee.picker.rows[x].go(n), [part, i]);

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

  console.log('-- one graphic in all (a center)');
  {
    const { ctx, p, errs } = await open(b, list({ center: ['trashin'] }));
    await ready(p);
    check('one row, one chip, no marks', await strip(p), { rows: [["Keep Trashin', €5"]], marks: 0, part: 'center', slots: { upper: null, center: 'trashin', bottom: null } });
    check('tour: spin, colour, lock', await tourCount(p), 'Step 1 of 3');
    await lock(p);
    check('the one lock ends the front: a back for €5', await asked(p), '+€5');
    check('review: one piece, €20 + €5 + €5', await review(p), ['Black · 1 piece · EU shipping', '€30']);
    check('errors', errs, []);
    await ctx.close();
  }

  console.log('-- one design of two parts (upper and bottom)');
  {
    const { ctx, p, errs } = await open(b, list({ upper: ['find-out'], bottom: ['find-out'] }));
    await ready(p);
    check('two rows of one chip, two marks', await strip(p), { rows: [['Fuck Around, €5'], ['Fuck Around, €5']], marks: 2, part: 'upper', slots: { upper: 'find-out', center: null, bottom: 'find-out' } });
    check('tour: no "try another piece"', await tourCount(p), 'Step 1 of 4');
    await p.evaluate(() => { tee.tour.did('spin'); });
    await p.waitForTimeout(1600);
    await p.evaluate(() => { tee.tour.did('colour'); });
    check('he says "A tee has two parts"', await says(p, 'A tee has two parts.'), true);
    await lock(p);
    await onPart(p, 'bottom');
    await lock(p);
    check('a back for two pieces: €10', await asked(p), '+€10');
    check('review: two pieces, €20 + €10 + €5', await review(p), ['Black · 2 pieces · EU shipping', '€35']);
    check('errors', errs, []);
    await ctx.close();
  }

  console.log('-- uneven rows: three and an empty chip, one, none');
  {
    const { ctx, p, errs } = await open(b, list({ upper: ['find-out', 'trashin', 'stupid'], center: ['trashin'] }, { blank: ['upper'], start: 'trashin' }));
    await ready(p);
    check('rows of 4 (empty first) and 1, no bottom', await strip(p), {
      rows: [['Empty', 'Fuck Around, €5', "Keep Trashin', €5", 'Play Stupid, €5'], ["Keep Trashin', €5"]],
      marks: 2, part: 'upper', slots: { upper: 'trashin', center: 'trashin', bottom: null },
    });
    check('tour: all five steps', await tourCount(p), 'Step 1 of 5');
    await go(p, 'upper', 0);
    check('the empty chip: "Upper · Empty"', await label(p, 'Upper · Empty'), true);
    check('upper left empty', await p.evaluate(() => tee.prints.front.slots.upper), null);
    await p.waitForTimeout(800);
    await go(p, 'upper', 2);
    check('both parts of Keep Trashin\': a full set', await label(p, "Full set! Keep Trashin'"), true);
    await go(p, 'upper', 0);
    await p.waitForFunction(() => tee.prints.front.slots.upper === null);
    await p.waitForTimeout(800);
    await lock(p);
    await onPart(p, 'center');
    await lock(p);
    check('a back for the one piece worn: €5', await asked(p), '+€5');
    check('review: one piece', await review(p), ['Black · 1 piece · EU shipping', '€30']);
    check('errors', errs, []);
    await ctx.close();
  }

  console.log('-- every row may be empty: the tee keeps one piece');
  {
    const { ctx, p, errs } = await open(b, list({ upper: ['find-out'], center: ['find-out'], bottom: ['find-out'] }, { blank: SLOTS }));
    await ready(p);
    const s = await strip(p);
    check('three rows of 2, start on the full set', [s.rows.map((r) => r.length), s.slots], [[2, 2, 2], { upper: 'find-out', center: 'find-out', bottom: 'find-out' }]);
    for (const part of SLOTS) await go(p, part, 0);
    await p.waitForFunction(() => Object.values(tee.prints.front.slots).every((v) => v === null));
    await p.waitForTimeout(800);
    await lock(p); await onPart(p, 'center'); await p.waitForTimeout(500);
    await lock(p); await onPart(p, 'bottom'); await p.waitForTimeout(500);
    await lock(p);
    check('nothing on the tee: "Pick at least one piece"', await label(p, 'Pick at least one piece'), true);
    check('…and the last part stays open', await p.evaluate(() => [tee.picker.locked.has('bottom'), document.getElementById('ask').hidden]), [false, true]);
    await go(p, 'bottom', 1);
    await p.waitForFunction(() => tee.prints.front.slots.bottom === 'find-out');
    await p.waitForTimeout(800);
    await lock(p);
    check('with a piece it locks: a back for €5', await asked(p), '+€5');
    check('errors', errs, []);
    await ctx.close();
  }

  console.log('-- today\'s list, the full 3 × 3');
  {
    const { ctx, p, errs } = await open(b, null);
    await ready(p);
    const names = ['Fuck Around, €5', "Keep Trashin', €5", 'Play Stupid, €5'];
    check('three rows of three, no empty chip', await strip(p), { rows: [names, names, names], marks: 3, part: 'upper', slots: { upper: 'trashin', center: 'trashin', bottom: 'trashin' } });
    check('tour: all five steps', await tourCount(p), 'Step 1 of 5');
    await p.evaluate(() => { tee.tour.did('spin'); });
    await p.waitForTimeout(1600);
    await p.evaluate(() => { tee.tour.did('colour'); });
    await p.waitForTimeout(1600);
    await p.evaluate(() => { tee.tour.did('piece'); });
    check('he says "A tee has three parts"', await says(p, 'A tee has three parts.'), true);
    check('errors', errs, []);
    await ctx.close();
  }

  console.log('-- a broken list');
  for (const [what, served] of [['four pieces in a slot', list({ upper: ['find-out', 'trashin', 'stupid', 'trashin'] })], ['not found', 404]]) {
    const { ctx, p, errs } = await open(b, served);
    const shown = await p.waitForFunction(() => document.getElementById('loader').textContent.includes('designs could not load'), null, { timeout: 20000 })
      .then(() => true, () => false);
    check(`${what}: the loader says so`, shown, true);
    check(`${what}: the app stops there`, [await p.evaluate(() => !!window.tee), errs.length > 0], [false, true]);
    await ctx.close();
  }

  console.log(fails ? `${fails} FAILED` : 'all ok');
  await b.close();
  process.exit(fails ? 1 : 0);
})();

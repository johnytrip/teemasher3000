// Checks the upload page's arithmetic (src/upload/layout.js). Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readList } from '../src/catalog.js';
import {
  squareOf, rectOf, boxOf, padBox, pageScale, storeScale, placesOf, listOf, messageOf, slug, PAD,
} from '../src/upload/layout.js';

const today = JSON.parse(readFileSync(new URL('../public/designs/designs.json', import.meta.url), 'utf8'));
const fresh = () => placesOf(structuredClone(today));
const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} vs ${b}`);

test("today's list reads into three rows of three places", () => {
  const st = fresh();
  for (const s of ['upper', 'center', 'bottom']) {
    assert.deepEqual(st.rows[s].places.map((g) => g.name), ['Fuck Around', "Keep Trashin'", 'Play Stupid']);
    assert.equal(st.rows[s].blank, false);
  }
  assert.equal(st.rows.center.places[1].file, '2-center.webp');
  assert.equal(st.rows.center.places[1].n, 2);
  assert.equal(st.start, "Keep Trashin'");
});

test('the square from the boxes is the one build_designs.py wrote', () => {
  const st = fresh();
  const boxes = Object.values(st.rows).flatMap((r) => r.places.map((g) => g.box));
  const sq = squareOf(boxes, st.page.width);
  near(sq.cx, today.page.centerX, 1e-9, 'centre across');
  near(sq.cy, today.page.centerY, 0.05, 'centre down');
  near(sq.side, today.page.side, 0.05, 'side');
});

test('written back unchanged, it is the same list: nothing to publish', () => {
  const r = listOf(fresh(), today);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.list, today);
  assert.equal(JSON.stringify(r.list, null, 2), JSON.stringify(today, null, 2));
  assert.deepEqual([r.add, r.remove, r.changed], [[], [], false]);
});

test('a box and its place on the print go both ways', () => {
  const sq = { cx: 1754, cy: 2300.5, side: 5062 };
  const box = [700, 400, 2800, 1000];
  const back = boxOf(rectOf(box, sq), sq);
  box.forEach((v, i) => near(back[i], v, 0.3, `edge ${i}`));
});

test('removing a graphic drops its file; the others keep their place on the page', () => {
  const st = fresh();
  const before = st.rows.upper.places.map((g) => g.box);
  st.rows.upper.places[2] = null;
  const r = listOf(st, today);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.remove, ['3-upper.webp']);
  assert.equal(r.changed, true);
  assert.equal(r.list.slots.upper.pieces.length, 2);
  const sq = { cx: r.list.page.centerX, cy: r.list.page.centerY, side: r.list.page.side };
  r.list.slots.upper.pieces.forEach((p, i) => boxOf(p.rect, sq).forEach((v, k) => near(v, before[i][k], 0.5, `box ${i}.${k}`)));
});

test('a new graphic: a new design from its name, its place from its box, its bytes to add', () => {
  const st = fresh();
  st.rows.upper.places[2] = { name: '  Moon  Child ', artist: '@ink', file: 'upper-abc.webp', box: st.rows.upper.places[0].box.slice(), bytes: new Uint8Array([1, 2]) };
  const r = listOf(st, today);
  assert.deepEqual(r.problems, []);
  const moon = r.list.designs.find((d) => d.name === 'Moon Child');
  assert.deepEqual(moon, { id: 'moon-child', name: 'Moon Child', artist: '@ink' });   // no number: not from assets-src
  assert.deepEqual(r.list.slots.upper.pieces[2], { design: 'moon-child', file: 'upper-abc.webp', rect: r.list.slots.upper.pieces[0].rect });
  assert.deepEqual(r.add.map((a) => a.file), ['upper-abc.webp']);
  assert.deepEqual(r.remove, ['3-upper.webp']);
  assert.doesNotThrow(() => readList(r.list));
});

test('renaming a design keeps its id and number; the same name joins a design', () => {
  const st = fresh();
  for (const s of ['upper', 'center', 'bottom']) st.rows[s].places[1].name = 'Keep Trashing';
  st.rows.center.places[2].name = 'keep trashing';           // case aside, the same design…
  st.rows.center.places[1].name = 'Solo';                    // …and the center it had becomes another
  const r = listOf(st, today);
  assert.deepEqual(r.problems, []);
  const kt = r.list.designs.find((d) => d.name === 'Keep Trashing');
  assert.deepEqual([kt.id, kt.n], ['trashin', 2]);
  assert.equal(r.list.slots.center.pieces[2].design, 'trashin');
  assert.equal(r.list.designs.find((d) => d.name === 'Solo').id, 'solo');
});

test('a name in other capitals joins its design without renaming it; all renamed, it is renamed', () => {
  const st = fresh();
  st.rows.upper.places[2].name = '  play   stupid ';
  let r = listOf(st, today);
  assert.deepEqual(r.list.designs.find((d) => d.id === 'stupid').name, 'Play Stupid');
  assert.equal(r.changed, false);
  for (const s of ['upper', 'center', 'bottom']) st.rows[s].places[2].name = 'Play stupid';
  r = listOf(st, today);
  assert.deepEqual(r.list.designs.find((d) => d.id === 'stupid'), { id: 'stupid', n: 3, name: 'Play stupid', artist: null });
});

test('problems: no graphic, no name, a design twice in a row', () => {
  const st = fresh();
  st.rows.upper.places[1].name = 'Fuck around';
  st.rows.center.places[0].name = ' ';
  const r = listOf(st, today);
  assert.deepEqual(r.problems.map((p) => [p.slot, p.index]), [['upper', 0], ['upper', 1], ['center', 0]]);
  assert.equal(r.problems[0].why, 'Fuck Around is in this row twice: a design has one graphic in a row.');
  assert.equal(r.problems[2].why, 'Name its design.');

  const none = fresh();
  for (const s of ['upper', 'center', 'bottom']) none.rows[s].places = [null, null, null];
  assert.deepEqual(listOf(none, today).problems, [{ why: 'Add at least one graphic.' }]);
});

test('the empty switch, the first look and the artist', () => {
  const st = fresh();
  st.rows.center.blank = true;
  st.start = 'play stupid';
  st.rows.bottom.places[2].artist = ' @pixel ';
  const r = listOf(st, today);
  assert.equal(r.list.slots.center.blank, true);
  assert.equal(r.list.start, 'stupid');
  assert.equal(r.list.designs.find((d) => d.id === 'stupid').artist, '@pixel');
  st.start = 'gone';
  assert.equal(listOf(st, today).list.start, null);
});

test('one row only: a slot with no graphics has no pieces', () => {
  const st = fresh();
  st.rows.upper.places = [null, null, null];
  st.rows.bottom.places = [null, null, null];
  const r = listOf(st, today);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(readList(r.list).parts, ['center']);
  assert.equal(r.remove.length, 6);
});

test('slugs, page shapes, padding, stored scale', () => {
  assert.equal(slug("Keep Trashin'"), 'keep-trashin');
  assert.equal(slug('Café  Noir!'), 'cafe-noir');
  assert.equal(slug('!!!'), '');
  const page = { width: 3508, height: 4961 };
  assert.equal(pageScale(3508, 4961, page), 1);
  near(pageScale(2480, 3508, page), 3508 / 2480, 1e-12, 'A4 at 300 dpi onto the bigger page');
  assert.equal(pageScale(1000, 1000, page), null);
  assert.equal(pageScale(1000, 1000, null), 1);
  assert.deepEqual(padBox([2, 10, 3506, 20], 3508, 4961), [0, 10 - PAD, 3508, 20 + PAD]);
  near(storeScale({ side: 5062 }), 1800 / 5062, 1e-12, 'stored pixels per page pixel');
});

test('the commit message says what each row offers', () => {
  const st = fresh();
  st.rows.bottom.places = [null, null, null];
  st.rows.center.blank = true;
  assert.equal(messageOf(listOf(st, today).list),
    "Designs: published from the upload page\n\nUpper: Fuck Around, Keep Trashin', Play Stupid\n"
    + "Center: Fuck Around, Keep Trashin', Play Stupid (may be left empty)\nBottom: none\n");
});

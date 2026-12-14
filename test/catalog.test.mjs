// Checks the shop's list of designs (src/catalog.js). Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readList, fullSetOf, hasPiece, SLOTS } from '../src/catalog.js';

const today = JSON.parse(readFileSync(new URL('../public/designs/designs.json', import.meta.url), 'utf8'));

// A small list: rows { slot: [design ids] }; every piece gets a file and a place.
const rect = [-0.5, -0.5, 1, 1];
function list(rows, { blank = [], start, designs } = {}) {
  const ids = [...new Set(Object.values(rows).flat())];
  return {
    start,
    designs: designs ?? ids.map((id) => ({ id, name: id.toUpperCase(), artist: null })),
    slots: Object.fromEntries(Object.entries(rows).map(([s, row]) => [s, {
      blank: blank.includes(s),
      pieces: row.map((id) => ({ design: id, file: `${id}-${s}.webp`, rect })),
    }])),
  };
}

test("today's list: three rows of three, starting on Keep Trashin'", () => {
  const l = readList(today);
  assert.deepEqual(l.parts, SLOTS);
  for (const s of SLOTS) assert.deepEqual(l.rows[s], { blank: false, ids: ['find-out', 'trashin', 'stupid'] });
  assert.deepEqual(l.start, { upper: 'trashin', center: 'trashin', bottom: 'trashin' });
  assert.deepEqual(l.designs.map((d) => [d.name, d.parts.length]), [['Fuck Around', 3], ["Keep Trashin'", 3], ['Play Stupid', 3]]);
  assert.deepEqual(l.designs[0].pieces.upper, { file: '1-upper.webp', rect: today.slots.upper.pieces[0].rect });
});

test('one graphic in all: one row, the others are not offered', () => {
  const l = readList(list({ center: ['a'] }));
  assert.deepEqual(l.parts, ['center']);
  assert.deepEqual(Object.keys(l.rows), ['center']);
  assert.deepEqual(l.start, { upper: null, center: 'a', bottom: null });
});

test('a slot with an empty list of pieces has no row', () => {
  const l = readList(list({ upper: ['a'], center: [], bottom: ['a'] }));
  assert.deepEqual(l.parts, ['upper', 'bottom']);
  assert.deepEqual(l.designs[0].parts, ['upper', 'bottom']);
});

test('uneven rows (three, one, none), in the order given', () => {
  const l = readList(list({ upper: ['c', 'a', 'b'], center: ['a'] }, { blank: ['upper'] }));
  assert.deepEqual(l.parts, ['upper', 'center']);
  assert.deepEqual(l.rows.upper, { blank: true, ids: ['c', 'a', 'b'] });
  assert.deepEqual(l.rows.center, { blank: false, ids: ['a'] });
});

test('the start: the named design; its missing rows start empty if they may', () => {
  const rows = { upper: ['a', 'b'], center: ['a', 'b'], bottom: ['b'] };
  assert.deepEqual(readList(list(rows, { start: 'a', blank: ['bottom'] })).start, { upper: 'a', center: 'a', bottom: null });
  assert.deepEqual(readList(list(rows, { start: 'a' })).start, { upper: 'a', center: 'a', bottom: 'b' });
});

test('the start without a name: the first design that fills every row', () => {
  const l = readList(list({ upper: ['a', 'b'], center: ['a', 'b'], bottom: ['b'] }));
  assert.deepEqual(l.start, { upper: 'b', center: 'b', bottom: 'b' });
  // an unknown name counts as none
  assert.deepEqual(readList(list({ upper: ['a', 'b'], bottom: ['b'] }, { start: 'zz' })).start, { upper: 'b', center: null, bottom: 'b' });
});

test('the start: else a design whose missing rows may be empty, else the first of each row', () => {
  const rows = { upper: ['a', 'b'], center: ['b'], bottom: ['a'] };
  assert.deepEqual(readList(list(rows, { blank: ['center'] })).start, { upper: 'a', center: null, bottom: 'a' });
  assert.deepEqual(readList(list(rows)).start, { upper: 'a', center: 'b', bottom: 'a' });
});

test('names and artists: a missing name is the id, an empty artist is none', () => {
  const l = readList(list({ center: ['a', 'b'] }, {
    designs: [{ id: 'a', name: '  Moon  ', artist: ' @ink ' }, { id: 'b', artist: '' }],
  }));
  assert.deepEqual(l.designs.map((d) => [d.id, d.name, d.artist]), [['a', 'Moon', '@ink'], ['b', 'b', null]]);
});

test('a design with no pieces is left out', () => {
  const l = readList(list({ center: ['a'] }, { designs: [{ id: 'a' }, { id: 'unused' }] }));
  assert.deepEqual(l.designs.map((d) => d.id), ['a']);
});

test('a broken list is refused, saying why', () => {
  const bad = (l, why) => assert.throws(() => readList(l), (e) => e.message.includes(why), why);
  bad(null, 'not a list');
  bad(list({ upper: ['a', 'b', 'c', 'd'] }), 'at most 3 pieces');
  bad(list({}), 'no pieces at all');
  bad({ ...list({ center: ['a'] }), designs: [] }, 'no design called "a"');
  bad({ ...list({ center: ['a'] }), designs: [{ id: 'a' }, { id: 'a' }] }, 'two designs called "a"');
  bad({ ...list({ center: ['a'] }), designs: [{ name: 'x' }] }, 'a design without an id');
  bad(list({ center: ['a', 'a'] }), '"a" has two pieces here');
  bad({ ...list({ center: ['a'] }), slots: { middle: { pieces: [] } } }, 'no slot called "middle"');
  const l = list({ center: ['a'] });
  l.slots.center.pieces[0].file = '';
  bad(l, 'has no file');
  for (const r of [undefined, [0, 0, 1], [0, 0, 0, 1], [0, 'x', 1, 1]]) {
    const m = list({ center: ['a'] });
    m.slots.center.pieces[0].rect = r;
    bad(m, 'has no place');
  }
});

const A = { id: 'a', parts: SLOTS };            // three parts
const B = { id: 'b', parts: ['upper', 'bottom'] };
const C = { id: 'c', parts: ['center'] };

test('a full set is every part of one design, and nothing else', () => {
  assert.equal(fullSetOf({ upper: A, center: A, bottom: A }), A);
  assert.equal(fullSetOf({ upper: A, center: A, bottom: null }), null);      // a part missing
  assert.equal(fullSetOf({ upper: B, center: null, bottom: B }), B);         // a two-part design
  assert.equal(fullSetOf({ upper: B, center: C, bottom: B }), null);         // and something else
  assert.equal(fullSetOf({ center: C }), C);                                 // a one-part design alone
  assert.equal(fullSetOf({ upper: null, center: null, bottom: null }), null);
  assert.equal(fullSetOf(null), null);
  // a design that doesn't list its parts has all three
  const old = { id: 'o' };
  assert.equal(fullSetOf({ upper: old, center: old, bottom: old }), old);
  assert.equal(fullSetOf({ upper: old, bottom: old }), null);
});

test('a side carries a piece', () => {
  assert.equal(hasPiece({ upper: null, center: C, bottom: null }), true);
  assert.equal(hasPiece({ upper: null, center: null, bottom: null }), false);
  assert.equal(hasPiece({}), false);
  assert.equal(hasPiece(null), false);
});

// The upload page's arithmetic (step 17b), after scripts/designs/build_designs.py:
// where each graphic sits on the print, and the list the site reads
// (public/designs/designs.json, described in src/catalog.js). Pure, so
// `npm test` checks it.
//
// A graphic arrives as a whole page, drawn in its place on it. Its box is
// where its art is on that page, a few pixels larger (in the list's page
// pixels). The print's square is centred across on the page's middle and
// down on all the art, and sized so the widest art takes ART_WIDTH of it; a
// graphic's place on the print (its rect, in the unit box -1..1, y down) is
// its box in that square. The square moves only when the art's outer edges
// do; then every graphic's place is worked out again from its box.
import { SLOTS, readList } from '../catalog.js';

export const UNIT_PX = 900;      // stored pixels per unit of the box: the order review's (2048 px, 6 % border)
export const PAD = 4;            // page pixels kept round each graphic's art
export const ART_WIDTH = 1.36;   // the widest art, in units of the box (2 = all of it)
export const PER_ROW = 3;        // places in a row (decision 71)
export const NAMES = { upper: 'Upper', center: 'Center', bottom: 'Bottom' };

const r4 = (v) => Math.round(v * 1e4) / 1e4;
const r2 = (v) => Math.round(v * 100) / 100;
export const clean = (s) => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ') : '');
const keyOf = (name) => clean(name).toLowerCase();

// The print's square on the page, from the graphics' boxes ([x0, y0, x1, y1]).
export function squareOf(boxes, pageWidth) {
  const cx = pageWidth / 2;
  const cy = (Math.min(...boxes.map((b) => b[1])) + Math.max(...boxes.map((b) => b[3]))) / 2;
  const reach = Math.max(...boxes.map((b) => Math.max(cx - b[0], b[2] - cx)));
  return { cx, cy, side: (2 * reach * 2) / ART_WIDTH };
}

// A box on the page → its place on the print, and back.
export function rectOf(box, sq) {
  const half = sq.side / 2;
  return [r4((box[0] - sq.cx) / half), r4((box[1] - sq.cy) / half), r4((box[2] - box[0]) / half), r4((box[3] - box[1]) / half)];
}
export function boxOf(rect, sq) {
  const half = sq.side / 2;
  const x0 = sq.cx + rect[0] * half, y0 = sq.cy + rect[1] * half;
  return [x0, y0, x0 + rect[2] * half, y0 + rect[3] * half];
}

// The art's bounding box ([x0, y0, x1, y1], x1 and y1 past the last pixel),
// PAD pixels larger, inside the page.
export const padBox = ([x0, y0, x1, y1], w, h) =>
  [Math.max(0, x0 - PAD), Math.max(0, y0 - PAD), Math.min(w, x1 + PAD), Math.min(h, y1 + PAD)];

// Stored pixels per page pixel.
export const storeScale = (sq) => (UNIT_PX * 2) / sq.side;

// A new page against the list's: the same shape (within 1 %), at any size
// (another resolution of the same page). Returns the factor to the list's
// page pixels, or null. With no list page yet, the new page is the first.
export function pageScale(w, h, page) {
  if (!page) return 1;
  const want = page.height / page.width;
  return Math.abs(h / w - want) / want < 0.01 ? page.width / w : null;
}

/**
 * The list as the upload page edits it: for each slot its three places (a
 * graphic or null) and whether buyers may leave it empty. A graphic: the
 * design it came with (id, n), its design's name and artist, its file and
 * its box on the page. Throws on a list the site would refuse.
 */
export function placesOf(list) {
  readList(list);
  if (!list.page?.width || !list.page.side) throw new Error('designs.json: no page (its "page" is missing)');
  const square = { cx: list.page.centerX, cy: list.page.centerY, side: list.page.side };
  const byId = new Map(list.designs.map((d) => [d.id, d]));
  const rows = {};
  for (const s of SLOTS) {
    const slot = list.slots?.[s];
    const places = (slot?.pieces ?? []).map((p) => {
      const d = byId.get(p.design);
      return { id: d.id, n: d.n ?? null, name: clean(d.name) || d.id, artist: clean(d.artist), file: p.file, box: boxOf(p.rect, square) };
    });
    while (places.length < PER_ROW) places.push(null);
    rows[s] = { blank: slot?.blank === true, places };
  }
  const start = byId.get(list.start);
  return { rows, start: start ? clean(start.name) || start.id : null, page: list.page, square };
}

// A design's id from its name: lower case, letters and digits, dashes.
export const slug = (name) => clean(name).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

// The print's square a publish would use: the one loaded, unless the art's
// outer edges moved (then the one from every graphic's box).
export function squareFor(state) {
  const boxes = SLOTS.flatMap((s) => state.rows[s].places.filter(Boolean).map((g) => g.box));
  if (!boxes.length) return { square: state.square, moved: false };
  const fresh = squareOf(boxes, state.page.width);
  const keep = state.square && Math.abs(fresh.cy - state.square.cy) <= 0.5 && Math.abs(fresh.side - state.square.side) <= 1;
  return keep ? { square: state.square, moved: false } : { square: fresh, moved: true };
}

/**
 * The list to publish, from the places. `old`: the list as loaded (a
 * design keeps the id and number it came with, and the files no longer
 * used are listed to remove). Graphics with the same design name (case
 * aside) form one design. Returns { list, problems, add, remove, changed }:
 * problems ({ slot, index, why }, or { why } for the whole) stop a publish;
 * add: the new graphics ({ file, bytes }), remove: file names.
 */
export function listOf(state, old = null) {
  const problems = [];
  const graphics = [];
  for (const s of SLOTS) state.rows[s].places.forEach((g, i) => { if (g) graphics.push([s, i, g]); });
  if (!graphics.length) problems.push({ why: 'Add at least one graphic.' });

  // The designs, by name.
  const groups = new Map();
  for (const [s, i, g] of graphics) {
    const name = clean(g.name);
    if (!name) { problems.push({ slot: s, index: i, why: 'Name its design.' }); continue; }
    let grp = groups.get(keyOf(name));
    if (!grp) groups.set(keyOf(name), (grp = { name, spellings: new Map(), artist: '', slots: new Map(), origins: new Map() }));
    grp.spellings.set(name, (grp.spellings.get(name) ?? 0) + 1);
    // A design twice in a row: said under both (once under the first).
    const first = grp.slots.get(s);
    if (first) {
      const why = `${grp.name} is in this row twice: a design has one graphic in a row.`;
      if (!first.told) problems.push({ slot: s, index: first.index, why });
      first.told = true;
      problems.push({ slot: s, index: i, why });
    } else grp.slots.set(s, { index: i, told: false });
    if (!grp.artist) grp.artist = clean(g.artist);
    if (g.id) grp.origins.set(g.id, (grp.origins.get(g.id) ?? 0) + 1);
  }

  // Ids: the one a design came with (most of its graphics'), else one from its name.
  const ids = new Map();
  const taken = new Set();
  for (const [k, grp] of groups) {
    const id = [...grp.origins].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (id && !taken.has(id)) { ids.set(k, id); taken.add(id); }
  }
  for (const [k, grp] of groups) {
    if (ids.has(k)) continue;
    const base = slug(grp.name) || 'design';
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    ids.set(k, id);
    taken.add(id);
  }
  const oldById = new Map((old?.designs ?? []).map((d) => [d.id, d]));
  // A design's name: the spelling most of its graphics have (on a tie, the
  // one it had), so a name typed in other capitals in one place joins it
  // without renaming it.
  for (const [k, grp] of groups) {
    const most = Math.max(...grp.spellings.values());
    const tied = [...grp.spellings].filter(([, c]) => c === most).map(([n]) => n);
    const had = clean(oldById.get(ids.get(k))?.name);
    grp.name = tied.includes(had) ? had : tied[0];
  }
  const designs = [...groups].map(([k, grp]) => {
    const id = ids.get(k);
    const n = grp.origins.has(id) ? oldById.get(id)?.n : undefined;
    return { id, ...(n != null ? { n } : {}), name: grp.name, artist: grp.artist || null };
  });

  const { square, moved } = squareFor(state);
  const page = moved
    ? { width: state.page.width, height: state.page.height, centerX: r2(square.cx), centerY: r2(square.cy), side: r2(square.side) }
    : state.page;

  const slots = {};
  const add = new Map();
  for (const s of SLOTS) {
    slots[s] = { blank: !!state.rows[s].blank, pieces: [] };
    for (const g of state.rows[s].places) {
      if (!g || !clean(g.name)) continue;
      slots[s].pieces.push({ design: ids.get(keyOf(g.name)), file: g.file, rect: rectOf(g.box, square) });
      if (g.bytes) add.set(g.file, { file: g.file, bytes: g.bytes });
    }
  }
  const startKey = state.start ? keyOf(state.start) : null;
  const list = { start: (startKey && ids.get(startKey)) || null, designs, slots, page };

  if (!problems.length) {
    try { readList(list); } catch (err) { problems.push({ why: err.message }); }
  }
  const used = new Set(SLOTS.flatMap((s) => slots[s].pieces.map((p) => p.file)));
  const before = old ? SLOTS.flatMap((s) => (old.slots?.[s]?.pieces ?? []).map((p) => p.file)) : [];
  const remove = [...new Set(before)].filter((f) => !used.has(f));
  const changed = add.size > 0 || remove.length > 0 || JSON.stringify(list) !== JSON.stringify(old);
  return { list, problems, add: [...add.values()], remove, changed };
}

// The commit message for a publish: what each row offers now.
export function messageOf(list) {
  const name = new Map(list.designs.map((d) => [d.id, d.name]));
  const rows = SLOTS.map((s) => {
    const slot = list.slots[s];
    const names = slot.pieces.map((p) => name.get(p.design)).join(', ') || 'none';
    return `${NAMES[s]}: ${names}${slot.pieces.length && slot.blank ? ' (may be left empty)' : ''}`;
  });
  return `Designs: published from the upload page\n\n${rows.join('\n')}\n`;
}

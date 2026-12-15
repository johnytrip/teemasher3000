// The shop's list of designs (public/designs/designs.json), read and
// checked. Pure: no page, no images, so `npm test` checks it.
//
// Three fixed slots, top to bottom: Upper, Center, Bottom (decision 71).
// Each slot holds none to three pieces, in the order the strip shows them.
// A piece belongs to a design (a name, and an artist once known), and a
// design has a piece in one, two or all three slots, at most one in each.
// A slot with no pieces isn't offered: the strip has no row for it. A slot
// marked "blank" lets the buyer leave it empty (decision 75). "start" names
// the design the first look shows.
//
//   { "start": "trashin",
//     "designs": [{ "id": "trashin", "name": "Keep Trashin'", "artist": null }, …],
//     "slots": { "upper": { "blank": false, "pieces": [
//       { "design": "trashin", "file": "2-upper.webp", "rect": [x, y, w, h] }, …] }, … } }
//
// A piece's rect is its place in the print's unit box (-1..1, y down).
// Other fields (a design's "n", the "page") are for scripts/designs/ and
// are left alone here.

export const SLOTS = ['upper', 'center', 'bottom'];
export const SLOT_NAMES = { upper: 'Upper', center: 'Center', bottom: 'Bottom' };
export const MAX_PER_SLOT = 3;

const fail = (why) => { throw new Error(`designs.json: ${why}`); };
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const isRect = (r) => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite) && r[2] > 0 && r[3] > 0;

/**
 * @returns {{
 *   parts: string[],                 the slots that have pieces, top to bottom
 *   designs: object[],               [{ id, name, artist, parts, pieces: { slot: { file, rect } } }]
 *   rows: object,                    { slot: { blank, ids } } for each of `parts`
 *   start: object,                   { upper, center, bottom }: a design id, or null for empty
 * }}
 */
export function readList(list) {
  if (!list || typeof list !== 'object') fail('not a list');
  const byId = new Map();
  for (const d of Array.isArray(list.designs) ? list.designs : []) {
    const id = text(d?.id);
    if (!id) fail('a design without an id');
    if (byId.has(id)) fail(`two designs called "${id}"`);
    byId.set(id, { id, name: text(d.name) ?? id, artist: text(d.artist), parts: [], pieces: {} });
  }
  const slots = list.slots && typeof list.slots === 'object' ? list.slots : {};
  for (const k of Object.keys(slots)) if (!SLOTS.includes(k)) fail(`no slot called "${k}"`);

  const rows = {};
  for (const slot of SLOTS) {
    const pieces = slots[slot]?.pieces ?? [];
    if (!Array.isArray(pieces)) fail(`${slot}: "pieces" must be a list`);
    if (pieces.length > MAX_PER_SLOT) fail(`${slot}: at most ${MAX_PER_SLOT} pieces, not ${pieces.length}`);
    const ids = [];
    for (const p of pieces) {
      const d = byId.get(p?.design);
      if (!d) fail(`${slot}: no design called "${p?.design}"`);
      if (d.pieces[slot]) fail(`${slot}: "${d.id}" has two pieces here`);
      if (!text(p.file)) fail(`${slot}: "${d.id}" has no file`);
      if (!isRect(p.rect)) fail(`${slot}: "${d.id}" has no place (rect)`);
      d.pieces[slot] = { file: text(p.file), rect: p.rect.slice() };
      d.parts.push(slot);                 // in SLOTS order, as the slots are read in order
      ids.push(d.id);
    }
    if (ids.length) rows[slot] = { blank: slots[slot].blank === true, ids };
  }
  const parts = SLOTS.filter((s) => rows[s]);
  if (!parts.length) fail('no pieces at all');
  const designs = [...byId.values()].filter((d) => d.parts.length);

  // The first look, a full set if there is one: the start design, else the
  // first that fills every row, else the first whose missing rows may be
  // left empty. A row it has no piece for starts empty if it may, else on
  // its first piece. With no full set, every row starts on its first piece.
  const named = byId.get(list.start);
  const first = (named?.parts.length && named)
    || designs.find((d) => parts.every((p) => d.pieces[p]))
    || designs.find((d) => parts.every((p) => d.pieces[p] || rows[p].blank));
  const start = Object.fromEntries(SLOTS.map((s) => [s, null]));
  for (const p of parts) {
    start[p] = first?.pieces[p] ? first.id : first && rows[p].blank ? null : rows[p].ids[0];
  }

  return { parts, designs, rows, start };
}

// A full set: the pieces worn are every part of one design and nothing
// else (a two-part design's full set is its two parts). `worn`: { upper,
// center, bottom } → a design ({ id, parts }) or null; a design that doesn't
// list its parts has all three. Returns the design, or null.
export function fullSetOf(worn) {
  const on = SLOTS.filter((s) => worn?.[s]);
  if (!on.length) return null;
  const d = worn[on[0]];
  if (!on.every((s) => worn[s].id === d.id)) return null;
  return (d.parts ?? SLOTS).every((s) => worn[s]) ? d : null;
}

// Does this side carry at least one piece? (A tee always does: decision 75.)
export const hasPiece = (worn) => SLOTS.some((s) => worn?.[s]);

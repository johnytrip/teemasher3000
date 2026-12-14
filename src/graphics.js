// The designs, in the spirit of the "exquisite corpse" drawing game: a tee
// has up to three parts, Upper, Center and Bottom, and any piece can be worn
// with any other.
//
// What the shop offers is one list, designs/designs.json (decision 71; read
// and checked by catalog.js): each slot holds none to three pieces, and a
// design has a piece in one, two or all three slots. A slot with no pieces
// isn't offered. Every piece is a layer drawn in its place on one shared
// page (the artwork as delivered, see scripts/designs/build_designs.py): a
// picture in the middle, a line of text arching over it, a line under it.
// So a mix lines up when the layers are simply stacked: the picture first,
// the two lines over it. Places are in the print's unit box, -1..1, y down.
import { readList } from './catalog.js';

const DIR = `${import.meta.env.BASE_URL}designs/`;

// The list comes before anything else: the strip, the print and the flow are
// built from it. (A top-level await: every module that imports this one
// waits for it. index.html preloads the list, so it is usually there.)
async function loadList() {
  const r = await fetch(`${DIR}designs.json`);
  if (!r.ok) throw new Error(`designs.json: HTTP ${r.status}`);
  return readList(await r.json());
}
let list;
try {
  list = await loadList();
} catch (err) {
  const loader = document.getElementById('loader');
  if (loader) loader.textContent = 'The designs could not load. Reload to try again.';
  throw err;
}

export const PART_NAMES = { upper: 'Upper', center: 'Center', bottom: 'Bottom' };
export const PARTS = list.parts;          // the slots on offer, top to bottom
export const ROWS = list.rows;            // { slot: { blank, ids } }: each row's pieces, by design
export const DESIGNS = list.designs;      // { id, name, artist, parts, pieces }; an artist shows as "by …"
export const START = list.start;          // the first look: { slot: design id or null }
const STACK = ['center', 'upper', 'bottom'];      // drawing order, bottom layer first

export const designById = (id) => DESIGNS.find((d) => d.id === id) || null;
// The designs worn on a print: { slot: design id or null } → { slot: design or null }.
export const designsOf = (slots) => Object.fromEntries(PARTS.map((p) => [p, designById(slots[p])]));

for (const d of DESIGNS) {
  for (const part of d.parts) {
    const img = new Image();
    img.decoding = 'async';
    img.src = DIR + d.pieces[part].file;
    d.pieces[part].img = img;
  }
}

// At most nine, all small (about half a megabyte together): they load at once.
let loaded = false;
export const designsReady = Promise.all(
  DESIGNS.flatMap((d) => d.parts.map((p) => d.pieces[p].img.decode().catch(() => {}))),
).then(() => { loaded = true; });

// The box a part's pieces take, across every design: for the outline that
// shows which part is being chosen.
export const PART_BOX = Object.fromEntries(PARTS.map((part) => {
  const rs = ROWS[part].ids.map((id) => designById(id).pieces[part].rect);
  const x0 = Math.min(...rs.map((r) => r[0])), y0 = Math.min(...rs.map((r) => r[1]));
  const x1 = Math.max(...rs.map((r) => r[0] + r[2])), y1 = Math.max(...rs.map((r) => r[1] + r[3]));
  return [part, [x0, y0, x1 - x0, y1 - y0]];
}));

export const pieceRect = (id, part) => designById(id)?.pieces[part]?.rect || PART_BOX[part];

// The box the worn pieces take together (for the review's close-up).
export function artBox(slots) {
  const rs = PARTS.map((part) => (slots[part] ? pieceRect(slots[part], part) : null)).filter(Boolean);
  if (!rs.length) return [-1, -1, 2, 2];
  const x0 = Math.min(...rs.map((r) => r[0])), y0 = Math.min(...rs.map((r) => r[1]));
  const x1 = Math.max(...rs.map((r) => r[0] + r[2])), y1 = Math.max(...rs.map((r) => r[1] + r[3]));
  return [x0, y0, x1 - x0, y1 - y0];
}

// Pieces in drawing order, from slots ({upper, center, bottom} → id or null).
export const stacked = (slots) => STACK.filter((part) => slots[part]);

// Draws one piece into the unit box (the context is scaled to it).
export function drawPiece(c, id, part) {
  const piece = designById(id)?.pieces[part];
  if (!piece?.img.naturalWidth) return;
  const [x, y, w, h] = piece.rect;
  c.imageSmoothingQuality = 'high';
  c.drawImage(piece.img, x, y, w, h);
}

// A chip thumbnail of one piece: the piece alone, fitted to the round chip.
// Dark artwork, which would vanish on the dark chip, sits on a cream disc
// (the cream tee). Drawn again once the artwork has loaded.
const CREAM = '#e9e1c8';
export function pieceThumbnail(id, part, cssSize) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.round(cssSize * dpr);
  const draw = () => {
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cv.width, cv.height);
    const [x, y, w, h] = pieceRect(id, part);
    // A line of text spans the chip, a picture nearly fills it.
    const k = cv.width / Math.min(Math.hypot(w, h), Math.max(w, h) * 1.25);
    c.setTransform(k, 0, 0, k, cv.width / 2 - (x + w / 2) * k, cv.height / 2 - (y + h / 2) * k);
    drawPiece(c, id, part);
    if (isDark(c, cv.width)) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'destination-over';
      c.fillStyle = CREAM;
      c.fillRect(0, 0, cv.width, cv.height);
      c.globalCompositeOperation = 'source-over';
    }
  };
  if (loaded) draw();
  else designsReady.then(draw);
  return cv;
}

// The chip for leaving a slot empty (decision 75): a ring with a slash
// through it, drawn on the chip's own grid of 14 x 14 kit pixels so it is as
// crisp as the kit's pieces.
export function emptyThumbnail(cssSize) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.round(cssSize * dpr);
  const c = cv.getContext('2d');
  const n = 14, px = cv.width / n, mid = (n - 1) / 2;
  c.fillStyle = CREAM;
  c.globalAlpha = 0.75;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(x - mid, y - mid);
      const ring = Math.abs(r - 4.6) < 0.62;
      const slash = Math.abs(x - (n - 1 - y)) < 0.6 && r < 4.6;
      if (ring || slash) c.fillRect(Math.round(x * px), Math.round(y * px), Math.ceil(px), Math.ceil(px));
    }
  }
  return cv;
}

// Is the artwork drawn on this canvas mostly dark? (Its mean lightness,
// weighted by coverage.)
function isDark(c, n) {
  const px = c.getImageData(0, 0, n, n).data;
  let lum = 0, cover = 0;
  for (let i = 0; i < px.length; i += 16) {          // every 4th pixel is plenty
    const a = px[i + 3];
    lum += a * (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]);
    cover += a;
  }
  return cover > 0 && lum / cover < 90;
}

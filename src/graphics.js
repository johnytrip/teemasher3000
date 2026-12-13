// The designs, in the spirit of the "exquisite corpse" drawing game: each
// comes in three pieces, Upper, Center and Bottom, and any piece can be worn
// with any other.
//
// Every piece is a layer drawn in its place on one shared page (the artwork
// as delivered, see scripts/designs/build_designs.py): a picture in the
// middle, a line of text arching over it, a line under it. So a mix lines up
// when the layers are simply stacked: the picture first, the two lines over
// it. Places are in the print's unit box, -1..1 with y down
// (src/designs/layers.json).
import layout from './designs/layers.json';

const files = import.meta.glob('./designs/*.webp', { eager: true, query: '?url', import: 'default' });

export const PARTS = ['upper', 'center', 'bottom'];
export const PART_NAMES = { upper: 'Upper', center: 'Center', bottom: 'Bottom' };
const STACK = ['center', 'upper', 'bottom'];      // drawing order, bottom layer first

// Every part offers exactly these three designs (no empty option), so every
// tee carries a full three-part print. `n` is the number in the artwork's
// file names (upper_graphic1.png …). An artist, once known, shows as "by …".
export const DESIGNS = [
  { id: 'find-out', n: 1, name: 'Fuck Around', artist: null },
  { id: 'trashin', n: 2, name: "Keep Trashin'", artist: null },
  { id: 'stupid', n: 3, name: 'Play Stupid', artist: null },
];
export const designById = (id) => DESIGNS.find((d) => d.id === id) || null;

for (const d of DESIGNS) {
  d.pieces = {};
  for (const part of PARTS) {
    const { file, rect } = layout.designs[d.n][part];
    const img = new Image();
    img.decoding = 'async';
    img.src = files[`./designs/${file}`];
    d.pieces[part] = { img, rect };
  }
}

// All nine are small (about half a megabyte together) and load at once.
let loaded = false;
export const designsReady = Promise.all(
  DESIGNS.flatMap((d) => PARTS.map((p) => d.pieces[p].img.decode().catch(() => {}))),
).then(() => { loaded = true; });

// The box a part's pieces take, across every design: for the outline that
// shows which part is being chosen.
export const PART_BOX = Object.fromEntries(PARTS.map((part) => {
  const rs = DESIGNS.map((d) => d.pieces[part].rect);
  const x0 = Math.min(...rs.map((r) => r[0])), y0 = Math.min(...rs.map((r) => r[1]));
  const x1 = Math.max(...rs.map((r) => r[0] + r[2])), y1 = Math.max(...rs.map((r) => r[1] + r[3]));
  return [part, [x0, y0, x1 - x0, y1 - y0]];
}));

export const pieceRect = (id, part) => designById(id)?.pieces[part].rect || PART_BOX[part];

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

// A chip thumbnail of one piece: the piece alone, fitted to the chip.
// Drawn again once the artwork has loaded.
export function pieceThumbnail(id, part, cssSize) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.round(cssSize * dpr);
  const draw = () => {
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cv.width, cv.height);
    const [x, y, w, h] = pieceRect(id, part);
    const k = cv.width / Math.max(w, h);               // the longer side fills the chip
    c.setTransform(k, 0, 0, k, cv.width / 2 - (x + w / 2) * k, cv.height / 2 - (y + h / 2) * k);
    drawPiece(c, id, part);
  };
  if (loaded) draw();
  else designsReady.then(draw);
  return cv;
}

// Three-part designs, in the spirit of the "exquisite corpse" drawing game.
//
// Every design is one picture in a unit box from -1 to 1 (y down), cut into
// three bands: Upper, Center and Bottom. So that any piece lines up with any
// other, every design keeps the same connection rule at the seams:
//
//   upper seam (y = -1/3): a "neck"  exactly NECK  wide, from y -0.45 to -0.22
//   lower seam (y = +1/3): a "waist" exactly WAIST wide, from y  0.22 to  0.45
//
// Real artists' designs will follow the same rule. These four are placeholders.

export const PARTS = ['upper', 'center', 'bottom'];
export const PART_NAMES = { upper: 'Upper', center: 'Center', bottom: 'Bottom' };
export const SEAMS = [-1 / 3, 1 / 3];
export const BANDS = { upper: [-1, SEAMS[0]], center: [SEAMS[0], SEAMS[1]], bottom: [SEAMS[1], 1] };

const NECK = 0.36, WAIST = 0.68;
const INK = '#111', PINK = '#ff5c8a', BLUE = '#2f5bff', YELLOW = '#ffd23f', TEAL = '#2ec4b6';
const STEEL = '#c9d3e6', CREAM = '#f2f0ea', ORANGE = '#ff6b3d', SKIN = '#e9a77b', DENIM = '#3a5fa8';

// ---------- drawing helpers ----------
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
function paint(c, fill) {
  c.fillStyle = fill;
  c.fill();
  c.stroke();
}
function circle(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
}
function ellipse(c, x, y, rx, ry, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}
function poly(c, pts) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}
// The two connectors every design shares.
function neck(c, fill) { rr(c, -NECK / 2, -0.45, NECK, 0.23, 0.02); paint(c, fill); }
function waist(c, fill) { rr(c, -WAIST / 2, 0.22, WAIST, 0.23, 0.03); paint(c, fill); }

// ---------- the designs ----------
const robot = (c) => {
  // upper: antenna, head, visor, neck
  c.beginPath(); c.moveTo(0, -0.93); c.lineTo(0, -0.8); c.stroke();
  circle(c, 0, -0.93, 0.055); paint(c, YELLOW);
  rr(c, -0.5, -0.7, 0.1, 0.16, 0.03); paint(c, STEEL);
  rr(c, 0.4, -0.7, 0.1, 0.16, 0.03); paint(c, STEEL);
  neck(c, STEEL);
  rr(c, -0.42, -0.82, 0.84, 0.4, 0.08); paint(c, BLUE);
  rr(c, -0.3, -0.72, 0.6, 0.17, 0.085); paint(c, INK);
  circle(c, -0.13, -0.635, 0.045); c.fillStyle = TEAL; c.fill();
  circle(c, 0.13, -0.635, 0.045); c.fillStyle = TEAL; c.fill();
  // center: arms, torso, panel with lights, waist
  rr(c, -0.74, -0.2, 0.2, 0.36, 0.08); paint(c, STEEL);
  rr(c, 0.54, -0.2, 0.2, 0.36, 0.08); paint(c, STEEL);
  waist(c, STEEL);
  rr(c, -0.54, -0.25, 1.08, 0.5, 0.1); paint(c, BLUE);
  rr(c, -0.27, -0.15, 0.54, 0.27, 0.05); paint(c, INK);
  [[-0.14, YELLOW], [0, PINK], [0.14, TEAL]].forEach(([x, col]) => {
    circle(c, x, -0.015, 0.045); c.fillStyle = col; c.fill();
  });
  // bottom: hips, legs, feet
  rr(c, -0.3, 0.55, 0.18, 0.3, 0.04); paint(c, STEEL);
  rr(c, 0.12, 0.55, 0.18, 0.3, 0.04); paint(c, STEEL);
  rr(c, -0.42, 0.42, 0.84, 0.15, 0.05); paint(c, BLUE);
  rr(c, -0.4, 0.82, 0.32, 0.12, 0.05); paint(c, BLUE);
  rr(c, 0.08, 0.82, 0.32, 0.12, 0.05); paint(c, BLUE);
};

const monster = (c) => {
  // upper: horns, head, one eye, grin, neck
  poly(c, [[-0.3, -0.72], [-0.46, -0.97], [-0.16, -0.8]]); paint(c, YELLOW);
  poly(c, [[0.3, -0.72], [0.46, -0.97], [0.16, -0.8]]); paint(c, YELLOW);
  neck(c, '#e0457a');
  ellipse(c, 0, -0.62, 0.47, 0.29); paint(c, PINK);
  circle(c, 0, -0.68, 0.15); paint(c, '#fff');
  circle(c, 0.03, -0.67, 0.065); c.fillStyle = INK; c.fill();
  c.beginPath(); c.moveTo(-0.24, -0.5); c.quadraticCurveTo(0, -0.38, 0.24, -0.5); c.stroke();
  poly(c, [[-0.1, -0.46], [-0.06, -0.41], [-0.02, -0.455]]); paint(c, '#fff');
  poly(c, [[0.02, -0.455], [0.06, -0.41], [0.1, -0.46]]); paint(c, '#fff');
  // center: stubby arms, furry body, belly, waist
  ellipse(c, -0.6, 0.02, 0.13, 0.22, 0.5); paint(c, PINK);
  ellipse(c, 0.6, 0.02, 0.13, 0.22, -0.5); paint(c, PINK);
  waist(c, '#e0457a');
  ellipse(c, 0, 0, 0.56, 0.3); paint(c, PINK);
  ellipse(c, 0, 0.03, 0.3, 0.18); paint(c, '#ffc2d4');
  // bottom: legs, claws
  ellipse(c, -0.2, 0.64, 0.16, 0.22); paint(c, PINK);
  ellipse(c, 0.2, 0.64, 0.16, 0.22); paint(c, PINK);
  for (const fx of [-0.2, 0.2]) {
    for (const dx of [-0.09, 0, 0.09]) {
      poly(c, [[fx + dx - 0.035, 0.83], [fx + dx, 0.95], [fx + dx + 0.035, 0.83]]); paint(c, '#fff');
    }
  }
};

const rocket = (c) => {
  // upper: nose cone, ring, neck
  neck(c, CREAM);
  c.beginPath(); c.moveTo(0, -0.97);
  c.quadraticCurveTo(0.34, -0.72, 0.3, -0.52); c.lineTo(-0.3, -0.52);
  c.quadraticCurveTo(-0.34, -0.72, 0, -0.97); c.closePath(); paint(c, ORANGE);
  rr(c, -0.34, -0.55, 0.68, 0.1, 0.03); paint(c, STEEL);
  // center: fuselage, porthole, stripe, waist
  waist(c, STEEL);
  rr(c, -0.42, -0.26, 0.84, 0.52, 0.12); paint(c, CREAM);
  c.fillStyle = ORANGE; c.fillRect(-0.41, 0.12, 0.82, 0.07);
  circle(c, 0, -0.05, 0.16); paint(c, STEEL);
  circle(c, 0, -0.05, 0.11); paint(c, BLUE);
  // bottom: fins, nozzle, flame
  poly(c, [[-0.34, 0.42], [-0.68, 0.8], [-0.34, 0.7]]); paint(c, ORANGE);
  poly(c, [[0.34, 0.42], [0.68, 0.8], [0.34, 0.7]]); paint(c, ORANGE);
  c.beginPath(); c.moveTo(-0.2, 0.62); c.quadraticCurveTo(0, 1.05, 0.2, 0.62); c.closePath(); paint(c, YELLOW);
  c.beginPath(); c.moveTo(-0.1, 0.62); c.quadraticCurveTo(0, 0.86, 0.1, 0.62); c.closePath();
  c.fillStyle = ORANGE; c.fill();
  rr(c, -0.24, 0.43, 0.48, 0.2, 0.04); paint(c, STEEL);
};

const skater = (c) => {
  // upper: head, cap, shades, neck
  neck(c, SKIN);
  circle(c, 0, -0.62, 0.25); paint(c, SKIN);
  c.beginPath(); c.arc(0, -0.66, 0.26, Math.PI, 0); c.closePath(); paint(c, TEAL);
  rr(c, 0.12, -0.7, 0.3, 0.07, 0.035); paint(c, TEAL);
  rr(c, -0.2, -0.62, 0.4, 0.09, 0.03); paint(c, INK);
  c.beginPath(); c.moveTo(-0.08, -0.47); c.quadraticCurveTo(0, -0.43, 0.08, -0.47); c.stroke();
  // center: sleeves, hoodie, strings, pocket, waist
  rr(c, -0.72, -0.2, 0.22, 0.34, 0.09); paint(c, TEAL);
  rr(c, 0.5, -0.2, 0.22, 0.34, 0.09); paint(c, TEAL);
  circle(c, -0.61, 0.18, 0.07); paint(c, SKIN);
  circle(c, 0.61, 0.18, 0.07); paint(c, SKIN);
  waist(c, DENIM);
  rr(c, -0.52, -0.25, 1.04, 0.5, 0.14); paint(c, TEAL);
  c.beginPath(); c.moveTo(-0.07, -0.25); c.lineTo(-0.09, -0.08); c.moveTo(0.07, -0.25); c.lineTo(0.09, -0.08); c.stroke();
  rr(c, -0.24, 0.02, 0.48, 0.15, 0.05); paint(c, '#22a598');
  // bottom: jeans, shoes, board
  rr(c, -0.32, 0.42, 0.28, 0.36, 0.05); paint(c, DENIM);
  rr(c, 0.04, 0.42, 0.28, 0.36, 0.05); paint(c, DENIM);
  rr(c, -0.38, 0.76, 0.34, 0.1, 0.05); paint(c, '#fff');
  rr(c, 0.04, 0.76, 0.34, 0.1, 0.05); paint(c, '#fff');
  rr(c, -0.62, 0.87, 1.24, 0.06, 0.03); paint(c, '#c98b4a');
  circle(c, -0.42, 0.96, 0.035); paint(c, YELLOW);
  circle(c, 0.42, 0.96, 0.035); paint(c, YELLOW);
};

export const DESIGNS = [
  { id: 'robot', name: 'Bolt-Bot', artist: '@pixelhex', draw: robot },
  { id: 'monster', name: 'Fuzz', artist: '@ayame.draws', draw: monster },
  { id: 'rocket', name: 'Moonshot', artist: '@nova.ink', draw: rocket },
  { id: 'skater', name: 'Kickflip', artist: '@ghostline', draw: skater },
];
export const designById = (id) => DESIGNS.find((d) => d.id === id) || null;

// Draws the whole picture of a design into a unit box (-1..1).
export function drawDesign(c, id) {
  const d = designById(id);
  if (!d) return;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.lineWidth = 0.045;
  c.strokeStyle = INK;
  d.draw(c);
}

// Draws one band of a design, clipped to that band.
// The picture is drawn whole on a scratch layer first and the layer is then
// clipped once: clipping each shape on its own softens the clip edge again
// for every shape, and an outline over its fill turns lighter there.
// The lower piece also reaches a hair over the seam, so the two soft edges
// that meet there never let the background show through as a thin line.
const SEAM_OVERLAP = 0.006;
let layer = null;

export function drawPiece(c, id, part) {
  const [y0, y1] = BANDS[part];
  const top = part === PARTS[0] ? y0 : y0 - SEAM_OVERLAP;
  const { width: W, height: H } = c.canvas;
  if (!layer || layer.width !== W || layer.height !== H) {
    layer = document.createElement('canvas');
    layer.width = W; layer.height = H;
  }
  const l = layer.getContext('2d');
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.clearRect(0, 0, W, H);
  l.setTransform(c.getTransform());
  drawDesign(l, id);

  c.save();
  c.beginPath();
  c.rect(-1.05, top, 2.1, y1 - top);
  c.clip();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(layer, 0, 0);
  c.restore();
}

// A round chip thumbnail of one piece (or of the blank option).
export function pieceThumbnail(id, part, cssSize) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.round(cssSize * dpr);
  const c = cv.getContext('2d');
  const half = cv.width / 2;
  c.translate(half, half);
  if (id) {
    const [y0, y1] = BANDS[part];
    const k = half * 1.55;              // zoom so the piece fills the chip
    c.scale(k, k);
    c.translate(0, -(y0 + y1) / 2);
    drawPiece(c, id, part);
  } else {
    c.strokeStyle = 'rgba(18,21,28,.35)';
    c.lineWidth = cv.width * 0.045;
    c.beginPath(); c.arc(0, 0, half * 0.62, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(-half * 0.44, half * 0.44); c.lineTo(half * 0.44, -half * 0.44); c.stroke();
  }
  return cv;
}

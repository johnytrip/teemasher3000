// The artist graphics. Each one draws itself in a unit box from -1 to 1,
// so it can be drawn at any size: on the shirt print or in a thumbnail.
// Placeholders from the first prototype until real artwork arrives.

const INK = '#111', PINK = '#ff5c8a', BLUE = '#2f5bff', YELLOW = '#ffd23f', TEAL = '#2ec4b6';

export const GRAPHICS = [
  { k: null, name: 'Blank' },
  { k: 'sun', name: 'Sunset', artist: '@nova.ink' },
  { k: 'wave', name: 'Waves', artist: '@ghostline' },
  { k: 'dots', name: 'Halftone', artist: '@dotwork' },
  { k: 'bolt', name: 'Bolt', artist: '@pixelhex' },
  { k: 'star', name: 'Star', artist: '@ayame.draws' },
  { k: 'heart', name: 'Heart', artist: '@dotwork' },
];

export function drawGraphic(c, k) {
  c.lineJoin = 'round';
  c.lineWidth = 0.08;
  c.strokeStyle = INK;
  if (k === 'sun') {
    const g = c.createLinearGradient(0, -1, 0, 1);
    g.addColorStop(0, YELLOW);
    g.addColorStop(1, PINK);
    c.fillStyle = g;
    c.beginPath(); c.arc(0, 0, 0.9, 0, Math.PI * 2); c.fill();
    c.save();
    c.beginPath(); c.arc(0, 0, 0.9, 0, Math.PI * 2); c.clip();
    c.fillStyle = INK;
    for (const y of [0.1, 0.3, 0.5, 0.7]) c.fillRect(-1, y, 2, 0.07);
    c.restore();
  } else if (k === 'wave') {
    for (const [col, y] of [[BLUE, -0.4], [PINK, 0], [TEAL, 0.4]]) {
      c.strokeStyle = col; c.lineWidth = 0.22; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-0.9, y);
      c.quadraticCurveTo(-0.45, y - 0.35, 0, y);
      c.quadraticCurveTo(0.45, y + 0.35, 0.9, y);
      c.stroke();
    }
  } else if (k === 'dots') {
    c.save();
    c.beginPath(); c.arc(0, 0, 0.95, 0, Math.PI * 2); c.clip();
    c.fillStyle = INK;
    for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) {
      const x = i * 0.15, y = j * 0.15, r = Math.max(0.01, 0.075 * (1.2 - Math.hypot(x, y)));
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  } else if (k === 'bolt') {
    const p = [[0.25, -1], [-0.5, 0.1], [-0.02, 0.1], [-0.25, 1], [0.5, -0.15], [0.02, -0.15]];
    c.beginPath();
    p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = YELLOW; c.fill(); c.stroke();
  } else if (k === 'star') {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.42 : 1, a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.closePath();
    c.fillStyle = PINK; c.fill(); c.stroke();
  } else if (k === 'heart') {
    c.beginPath(); c.moveTo(0, 0.85);
    c.bezierCurveTo(-1.3, -0.1, -0.6, -1.1, 0, -0.42);
    c.bezierCurveTo(0.6, -1.1, 1.3, -0.1, 0, 0.85);
    c.fillStyle = TEAL; c.fill(); c.stroke();
  }
}

// A small round thumbnail for the carousel, drawn at the screen's pixel density.
export function thumbnail(k, cssSize) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.round(cssSize * dpr);
  const c = cv.getContext('2d');
  const half = cv.width / 2;
  c.translate(half, half);
  if (k) {
    c.scale(half * 0.82, half * 0.82);
    drawGraphic(c, k);
  } else {
    // Blank tee: a thin crossed-out ring.
    c.strokeStyle = 'rgba(18,21,28,.35)';
    c.lineWidth = cv.width * 0.045;
    c.beginPath(); c.arc(0, 0, half * 0.62, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(-half * 0.44, half * 0.44); c.lineTo(half * 0.44, -half * 0.44); c.stroke();
  }
  return cv;
}

// Fireworks for a full set: chunky pixel bursts (the kit's burst-* sheets,
// four frames side by side) popping round the print on his chest, one after
// another, for about a second and a half. Flat, over the 3D view; nothing
// with reduced motion.
//
// at: the print's centre on the screen and its half-size, in CSS pixels.

const KINDS = ['hot', 'mint', 'cream'];
const FRAME = 17;                     // kit pixels a frame
// Where the bursts go round the print (in half-sizes from its centre), when
// (ms), and how big (CSS px a kit pixel).
const SHOTS = [
  { x: -1.05, y: -0.75, t: 0, px: 6 },
  { x: 1.1, y: -0.35, t: 220, px: 4 },
  { x: -0.85, y: 0.7, t: 440, px: 4 },
  { x: 0.95, y: 0.85, t: 620, px: 6 },
  { x: 0.05, y: -1.25, t: 820, px: 3 },
];

export function createFireworks(layer) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  return {
    pop({ x, y, r }) {
      if (still.matches) return;
      const vw = innerWidth, vh = innerHeight;
      SHOTS.forEach((s, i) => {
        setTimeout(() => {
          const el = document.createElement('div');
          const size = FRAME * s.px;
          el.className = `burst burst-${KINDS[i % KINDS.length]}`;
          el.style.setProperty('--px', s.px);
          const cx = Math.min(Math.max(x + s.x * r, size / 2), vw - size / 2);
          const cy = Math.min(Math.max(y + s.y * r, size / 2), vh - size / 2);
          el.style.left = `${Math.round(cx - size / 2)}px`;
          el.style.top = `${Math.round(cy - size / 2)}px`;
          el.addEventListener('animationend', () => el.remove());
          layer.append(el);
        }, s.t);
      });
    },
  };
}

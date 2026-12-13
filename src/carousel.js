// Bottom carousel of graphics, in the thumb zone.
//
// A native horizontal scroller with snap points, so it has the phone's own
// momentum. The chip closest to the centre is the one being worn, and it
// changes live while you swipe, like turning a dial. Chips grow as they near
// the centre. Tap a chip to bring it to the centre.
import { thumbnail } from './graphics.js';

const CHIP = 60;   // px, chip diameter at rest
const GAP = 16;    // px between chips
const STEP = CHIP + GAP;

export function createCarousel(rail, items, { start = 0, onChange, onSettle } = {}) {
  rail.style.setProperty('--chip', `${CHIP}px`);
  rail.style.setProperty('--gap', `${GAP}px`);
  rail.innerHTML = '';
  const chips = items.map((it, i) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.type = 'button';
    b.setAttribute('aria-label', it.name);
    b.append(thumbnail(it.k, CHIP * 0.78));
    b.addEventListener('click', () => go(i));
    rail.append(b);
    return b;
  });

  let current = -1;
  let frame = 0;
  let settleTimer = 0;

  const indexAt = () => Math.max(0, Math.min(items.length - 1, Math.round(rail.scrollLeft / STEP)));

  function paint() {
    frame = 0;
    const pos = rail.scrollLeft / STEP;
    chips.forEach((c, i) => {
      const d = Math.min(1, Math.abs(i - pos));
      c.style.transform = `scale(${(1.22 - 0.3 * d).toFixed(3)})`;
      c.style.opacity = (1 - 0.35 * d).toFixed(3);
    });
    const i = indexAt();
    if (i !== current) {
      if (current >= 0) chips[current].removeAttribute('aria-current');
      chips[i].setAttribute('aria-current', 'true');
      current = i;
      onChange?.(i, items[i]);
    }
  }

  function go(i, smooth = true) {
    i = Math.max(0, Math.min(items.length - 1, i));
    rail.scrollTo({ left: i * STEP, behavior: smooth ? 'smooth' : 'instant' });
  }

  rail.addEventListener('scroll', () => {
    if (!frame) frame = requestAnimationFrame(paint);
    // 'scrollend' is not everywhere yet; a short quiet spell does the same.
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => onSettle?.(current, items[current]), 140);
  }, { passive: true });

  // Desktop: the mouse wheel scrolls sideways; arrow keys step.
  rail.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      rail.scrollLeft += e.deltaY;
    }
  }, { passive: false });
  rail.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(current + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(current - 1); }
  });

  go(start, false);
  paint();
  return { go, get index() { return current; } };
}

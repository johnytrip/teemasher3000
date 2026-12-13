// One row of the bottom strip, in the thumb zone. Each item brings its own
// thumbnail: { name, render(cssSize) → canvas }.
//
// A native horizontal scroller with snap points, so it has the phone's own
// momentum. The chip closest to the centre is the one being worn, and it
// changes live while you swipe, like turning a dial. Chips grow as they near
// the centre. Tap a chip to bring it to the centre; tap the centre chip (or
// press Enter) to pick it for good (onPick). An item with a `price` shows it
// as a small tag on its chip.
//
// With a mouse the strip can also be dragged sideways, like a finger does;
// a quick drag carries on and snaps to the nearest chip.

const CHIP = 60;   // px, chip diameter at rest
const GAP = 16;    // px between chips
const STEP = CHIP + GAP;

export function createCarousel(rail, items, { start = 0, onChange, onSettle, onPick, onKey } = {}) {
  rail.style.setProperty('--chip', `${CHIP}px`);
  rail.style.setProperty('--gap', `${GAP}px`);
  rail.innerHTML = '';
  const chips = items.map((it, i) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.type = 'button';
    b.setAttribute('aria-label', it.name);
    b.append(it.render(CHIP * 0.78));
    if (it.price) {
      const tag = document.createElement('span');
      tag.className = 'chip-price';
      tag.textContent = it.price;
      b.append(tag);
      b.setAttribute('aria-label', `${it.name}, ${it.price}`);
    }
    b.addEventListener('click', () => {
      if (dragged) return;            // the end of a mouse drag, not a tap
      if (i === current && !anim) onPick?.(i, items[i]);
      else go(i);
    });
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

  // Scrolls by its own animation: some browsers (Safari) ignore or undo a
  // smooth scrollTo() on a snapping scroller. Snap is off while it runs.
  let anim = 0;
  function stopAnim() {
    if (!anim) return;
    cancelAnimationFrame(anim);
    anim = 0;
    rail.style.scrollSnapType = '';
  }
  function go(i, smooth = true) {
    i = Math.max(0, Math.min(items.length - 1, i));
    stopAnim();
    const from = rail.scrollLeft, to = i * STEP;
    if (!smooth || from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      rail.scrollLeft = to;
      rail.style.scrollSnapType = '';
      return;
    }
    rail.style.scrollSnapType = 'none';
    const start = performance.now(), ms = Math.min(420, 160 + Math.abs(to - from) * 0.6);
    const stepAnim = (now) => {
      const t = Math.min(1, (now - start) / ms);
      rail.scrollLeft = from + (to - from) * (1 - (1 - t) ** 3);
      if (t < 1) anim = requestAnimationFrame(stepAnim);
      else { anim = 0; rail.style.scrollSnapType = ''; }
    };
    anim = requestAnimationFrame(stepAnim);
  }
  // A finger or wheel takes over from the animation at once.
  for (const ev of ['pointerdown', 'touchstart', 'wheel']) {
    rail.addEventListener(ev, stopAnim, { passive: true });
  }

  rail.addEventListener('scroll', () => {
    if (!frame) frame = requestAnimationFrame(paint);
    // 'scrollend' is not everywhere yet; a short quiet spell does the same.
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => onSettle?.(current, items[current]), 140);
  }, { passive: true });

  // Mouse drag. Touch already scrolls natively; a mouse needs this.
  let md = null;
  let dragged = false;
  rail.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    md = { id: e.pointerId, x: e.clientX, y: e.clientY, left: rail.scrollLeft, moved: false, samples: [] };
  });
  rail.addEventListener('pointermove', (e) => {
    if (!md || e.pointerId !== md.id) return;
    const dx = e.clientX - md.x, dy = e.clientY - md.y;
    if (!md.moved) {
      if (Math.abs(dy) > 6 && Math.abs(dy) > Math.abs(dx)) { md = null; return; }   // vertical: switches part
      if (Math.abs(dx) < 6) return;
      md.moved = true;
      stopAnim();
      rail.style.scrollSnapType = 'none';
      try { rail.setPointerCapture(e.pointerId); } catch {}
      rail.classList.add('grabbing');
    }
    rail.scrollLeft = md.left - dx;
    md.samples.push({ x: e.clientX, t: e.timeStamp });
    while (md.samples.length > 2 && e.timeStamp - md.samples[0].t > 100) md.samples.shift();
  });
  const mouseUp = (e) => {
    if (!md || e.pointerId !== md.id) return;
    const d = md;
    md = null;
    if (!d.moved) return;
    rail.classList.remove('grabbing');
    dragged = true;                   // swallow the click that follows
    setTimeout(() => { dragged = false; }, 0);
    const a = d.samples[0], b = d.samples[d.samples.length - 1];
    const v = a && b && b.t > a.t && e.timeStamp - b.t < 80 ? (b.x - a.x) / (b.t - a.t) : 0;   // px/ms
    go(Math.round((rail.scrollLeft - v * 180) / STEP));
  };
  rail.addEventListener('pointerup', mouseUp);
  rail.addEventListener('pointercancel', mouseUp);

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
    if (e.key === 'Enter' && e.target === rail) { e.preventDefault(); onPick?.(current, items[current]); }
    onKey?.(e);
  });

  go(start, false);
  paint();
  return {
    go, el: rail, items,
    pick() { onPick?.(current, items[current]); },
    get index() { return current; }, get item() { return items[current]; },
  };
}

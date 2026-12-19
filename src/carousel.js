// One row of the bottom strip, in the thumb zone. Each item brings its own
// thumbnail: { name, render(cssSize) → canvas }.
//
// A native horizontal scroller with snap points, so it has the phone's own
// momentum. The chip closest to the centre is the one being worn, and it
// changes live while you swipe, like turning a dial; it lights up, and the
// others fade with distance. Tap a chip to bring it to the centre; tap the centre chip (or
// press Enter) to pick it for good (onPick). An item with a `price` shows it
// as a small tag on its chip.
//
// A finger scrolls it natively. A mouse drags it, and a wheel or a
// trackpad (two fingers, either way) scrolls it, both moved here, not by
// the browser: on a snapping scroller Safari and Chrome snap every small
// step of a trackpad back to where it was, so the strip seemed stuck on a
// Mac. Snapping is off while they move it; then it settles on the next
// chip the way it went (one notch of a wheel, one chip), or further for a
// long or quick move.

const CHIP = 75;   // px, chip diameter (the round slot, style.css)
const INSIDE = 51; // px, the picture inside the slot
const GAP = 21;    // px between chips
const STEP = CHIP + GAP;
const NUDGE = 8;   // px: a move shorter than this goes back to its chip

export function createCarousel(rail, items, { start = 0, onChange, onSettle, onPick, onKey } = {}) {
  rail.style.setProperty('--chip', `${CHIP}px`);
  rail.style.setProperty('--gap', `${GAP}px`);
  rail.innerHTML = '';
  const chips = items.map((it, i) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.type = 'button';
    b.setAttribute('aria-label', it.name);
    b.append(it.render(INSIDE));
    if (it.price) {
      const tag = document.createElement('span');
      tag.className = 'chip-price';
      tag.textContent = it.price;
      b.append(tag);
      b.setAttribute('aria-label', `${it.name}, ${it.price}`);
    }
    b.addEventListener('click', (e) => {
      if (dragged) return;            // the end of a mouse drag, not a tap
      if (i === current && !anim) onPick?.(i, items[i]);
      else {
        go(i);
        // Enter or Space on a chip (a click with no pointer, detail 0): the
        // chip is chosen, so it's locked in once it's in the middle. A tap
        // or a click only brings it there, as before.
        if (e.detail === 0) pickThere = i;
      }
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
    // The slot fades with distance (style.css: --fade); its price tag
    // stays sharp, and goes once the chip is out in the strip's faded edge.
    chips.forEach((c, i) => {
      const d = Math.abs(i - pos);
      c.style.setProperty('--fade', (1 - 0.35 * Math.min(1, d)).toFixed(3));
      c.classList.toggle('far', d > 1.4);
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
  let pickThere = -1;                 // a chip chosen by key, locked in when it lands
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
  // Where a drag or a wheel gesture lands: back on its chip after a nudge,
  // else at least the next chip the way it went (fling: px still to come).
  function landing(from, fling = 0, nudge = NUDGE) {
    const start = Math.round(from / STEP), moved = rail.scrollLeft - from;
    if (!moved || Math.abs(moved) < nudge) return start;
    const far = Math.abs(moved + fling);
    return start + Math.sign(moved) * Math.max(1, Math.round(far / STEP));
  }
  // A finger or wheel takes over from the animation at once.
  for (const ev of ['pointerdown', 'touchstart', 'wheel']) {
    rail.addEventListener(ev, () => { stopAnim(); pickThere = -1; }, { passive: true });
  }

  rail.addEventListener('scroll', () => {
    if (!frame) frame = requestAnimationFrame(paint);
    // 'scrollend' is not everywhere yet; a short quiet spell does the same.
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      onSettle?.(current, items[current]);
      if (pickThere === current && !anim) { pickThere = -1; onPick?.(current, items[current]); }
    }, 140);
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
    go(landing(d.left, -v * 180));
  };
  rail.addEventListener('pointerup', mouseUp);
  rail.addEventListener('pointercancel', mouseUp);

  // Wheel and trackpad: the larger of the two directions moves the strip
  // sideways while the events come (a trackpad's glide too); 130 ms after
  // the last one it settles. One or two events on their own are a wheel's
  // notches, a few pixels each on a Mac: any of them moves a chip. A
  // trackpad sends a stream, and only a nudge of it goes back. Pinch-zoom
  // (ctrl) is left alone.
  let wheel = null;
  rail.addEventListener('wheel', (e) => {
    if (e.ctrlKey) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rail.clientWidth : 1;   // lines, pages
    const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * unit;
    if (!d) return;
    if (!wheel) {
      stopAnim();
      rail.style.scrollSnapType = 'none';
      wheel = { from: rail.scrollLeft, at: rail.scrollLeft, timer: 0, n: 0 };
    }
    wheel.n++;
    // kept here as well: some browsers round scrollLeft to whole pixels
    wheel.at = Math.max(0, Math.min(rail.scrollWidth - rail.clientWidth, wheel.at + d));
    rail.scrollLeft = wheel.at;
    clearTimeout(wheel.timer);
    wheel.timer = setTimeout(() => {
      const { from, n } = wheel;
      wheel = null;
      go(landing(from, 0, n <= 2 ? 1 : NUDGE));
    }, 130);
  }, { passive: false });
  // Arrow keys step.
  rail.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); pickThere = -1; go(current + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); pickThere = -1; go(current - 1); }
    if (e.key === 'Enter' && e.target === rail) { e.preventDefault(); onPick?.(current, items[current]); }
    onKey?.(e);
  });

  go(start, false);
  paint();
  return {
    go, el: rail, items,
    pick() { onPick?.(current, items[current]); },
    get index() { return current; },
  };
}

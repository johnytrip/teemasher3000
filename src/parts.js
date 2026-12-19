// The bottom strip: a row for each part the shop offers (Upper, Center,
// Bottom; a part with no pieces in the list has no row).
//
// Only one row shows at a time. Swipe sideways to browse that row's pieces;
// swipe up or down on the strip to switch rows. It moves like scrolling a
// list: swipe up to go down the list (Upper → Center → Bottom), swipe down
// to go back up. Small marks at the left edge, one a row, show where you
// are and can be clicked on a laptop. Arrow up/down keys switch rows too.
// A row the list lets the buyer leave empty starts with an empty chip.
//
// Guided order: start on the first row; tapping the middle chip locks that
// piece in and moves on to the next part (onLock). Marks of locked parts
// fill in. The last part locks only if canLock agrees (a tee keeps at least
// one piece).
import { createCarousel } from './carousel.js';
import { PARTS, PART_NAMES, ROWS, designById, pieceThumbnail, emptyThumbnail } from './graphics.js';
import { PRICES } from './pricing.js';

// The chip that leaves a slot empty: free, so no price tag.
const EMPTY = { id: null, name: 'Empty', design: null, render: (size) => emptyThumbnail(size) };

const SWITCH_DISTANCE = 26;   // px of vertical travel that switches a row
const VERTICAL_BIAS = 1.3;    // how much more vertical than sideways it must be

export function createPartPicker(host, { initial, startPart = PARTS[0], onPiece, onPart, onSettle, onLock, canLock }) {
  host.innerHTML = '';
  document.getElementById('part-dots')?.remove();
  const dots = document.createElement('div');
  dots.className = 'part-dots';
  dots.id = 'part-dots';

  const rows = {};
  for (const part of PARTS) {
    const rail = document.createElement('nav');
    rail.className = 'rail';
    rail.tabIndex = 0;
    rail.setAttribute('aria-label', `${PART_NAMES[part]} pieces. Swipe sideways to choose, tap the middle one to lock it in, swipe up or down for another part.`);
    host.append(rail);
    const items = [
      ...(ROWS[part].blank ? [EMPTY] : []),
      ...ROWS[part].ids.map((id) => {
        const d = designById(id);
        return {
          id, name: d.name, design: d, price: `€${PRICES.part}`,
          render: (size) => pieceThumbnail(id, part, size),
        };
      }),
    ];
    const start = Math.max(0, items.findIndex((it) => it.id === initial[part]));
    rows[part] = createCarousel(rail, items, {
      start,
      onChange: (i, it) => onPiece?.(part, it),
      onSettle: () => { if (part === active) onSettle?.(); },
      onPick: (i, it) => {
        if (part !== active) return;
        const last = PARTS.indexOf(part) === PARTS.length - 1;
        if (canLock && !canLock(part, it, last)) { bump(0); return; }
        locked.add(part);
        dots.children[PARTS.indexOf(part)].classList.add('done');
        onLock?.(part, it, last);
      },
      onKey: (e) => {
        if (e.key === 'ArrowUp') { e.preventDefault(); step(-1, { focus: true }); }
        if (e.key === 'ArrowDown') { e.preventDefault(); step(1, { focus: true }); }
      },
    });

    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'part-dot';
    dot.setAttribute('aria-label', `${PART_NAMES[part]} part`);
    dot.addEventListener('click', () => show(part));
    dots.append(dot);
  }
  // Beside him, so not in the strip: in it, a browser can take the strip
  // to reach up to them, and hand a swipe on him in between to the page.
  host.after(dots);
  dots.hidden = PARTS.length < 2;     // one row: nothing to switch to

  let active = null;
  const locked = new Set();
  function show(part, { quiet = false, focus = false } = {}) {
    if (part === active) return;
    const from = PARTS.indexOf(active), to = PARTS.indexOf(part);
    PARTS.forEach((p, i) => {
      const el = rows[p].el;
      el.classList.toggle('above', i < to);
      el.classList.toggle('below', i > to);
      el.inert = p !== part;
      dots.children[i].classList.toggle('on', p === part);
      dots.children[i].setAttribute('aria-pressed', String(p === part));
    });
    active = part;
    // Move keyboard focus along only when the keyboard did the switching:
    // focusing after a touch swipe would draw a focus ring on phones.
    if (focus) rows[part].el.focus({ preventScroll: true });
    if (!quiet) onPart?.(part, to > from ? 1 : -1);
  }
  function step(dir, opts) {
    const i = PARTS.indexOf(active) + dir;
    if (i >= 0 && i < PARTS.length) show(PARTS[i], opts);
    else bump(dir);                   // the end of the list
  }
  // A small bump: up or down at the end of the list, sideways for a "no".
  function bump(dir) {
    const to = dir ? `0 ${-dir * 6}px` : '6px 0';
    host.animate?.([{ translate: '0 0' }, { translate: to }, { translate: '0 0' }], { duration: 220, easing: 'ease-out' });
  }

  // Vertical swipe on the strip. The browser keeps sideways pans for the
  // scroller (touch-action: pan-x) and cancels our pointer when it takes one;
  // a mostly vertical move stays ours.
  let g = null;
  host.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.part-dots')) return;
    g = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false };
  });
  host.addEventListener('pointermove', (e) => {
    if (!g || g.done || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) { g = null; return; }  // sideways: the scroller's
    if (Math.abs(dy) >= SWITCH_DISTANCE && Math.abs(dy) > Math.abs(dx) * VERTICAL_BIAS) {
      g.done = true;
      step(dy < 0 ? 1 : -1);
    }
  });
  const end = (e) => { if (g && e.pointerId === g.id) g = null; };
  host.addEventListener('pointerup', end);
  host.addEventListener('pointercancel', end);
  // A vertical drag with a mouse would also select chip text; stop that.
  host.addEventListener('dragstart', (e) => e.preventDefault());

  show(startPart, { quiet: true });

  return {
    show,
    step,
    get part() { return active; },
    rows,
    get locked() { return new Set(locked); },
    // Every part locked in: an order back from the payment page.
    lockAll() {
      for (const part of PARTS) locked.add(part);
      for (const d of dots.children) d.classList.add('done');
    },
    // Start the guided order again (after an order).
    restart() {
      locked.clear();
      for (const d of dots.children) d.classList.remove('done');
      show(PARTS[0]);
    },
    // Show another selection (the other side of the shirt) without moving
    // through the pieces in between. onPiece still fires for the rows that
    // change.
    setSelection(sel) {
      for (const part of PARTS) {
        const i = rows[part].items.findIndex((it) => it.id === sel[part]);
        if (i >= 0 && i !== rows[part].index) rows[part].go(i, false);
      }
    },
  };
}

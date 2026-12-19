// The character's speech bubble: the first-visit tour's lines (tour.js),
// typed out letter by letter beside his head, framed in the colour of his
// mood. One line at a time; a new one replaces the last.
//
// (Until v0.9 he also made up his own lines about each choice, through a
// small AI server. That is gone: he says the tour's lines only.)

const TYPE_MS = 26;       // per letter, typed out
const MARGIN = 14;        // px from the screen's edges
const TAIL = 9;           // px the bubble's tail reaches out of it
const MAX_W = 276;        // px, the bubble at its widest
const MIN_W = 104;        // px: narrower than this beside his head, it goes above

export function createVoice(el, live, { onType, clearTop = () => MARGIN }) {
  const text = el.querySelector('.say-text');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let showing = false, size = null, timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const clear = () => { timers.forEach(clearTimeout); timers = []; };

  // The whole line is laid out from the start (the rest of it invisible),
  // so the bubble keeps one size while it types.
  function show(line, mood) {
    text.replaceChildren();
    el.className = `say on mood-${MOODS.includes(mood) ? mood : 'cool'}`;
    const shown = document.createElement('span');
    const rest = document.createElement('span');
    rest.className = 'say-rest';
    text.append(shown, rest);
    let n = still.matches ? line.length : 0;
    const type = () => {
      shown.textContent = line.slice(0, n);
      rest.textContent = line.slice(n);
      if (n % 2 && line[n - 1] !== ' ') onType?.();      // a blip every other letter
      if (n++ < line.length) later(type, TYPE_MS);
    };
    type();
    size = null;
    showing = true;
  }

  // A line. It stays up until the next say() or hush(), unless `hold` is
  // false: then it goes after the reading time.
  function say(line, mood = 'cool', { hold = true } = {}) {
    clear();
    show(line, mood);
    live.textContent = line;                 // read out once, whole
    if (!hold) {
      const typing = still.matches ? 0 : line.length * TYPE_MS;
      later(hush, typing + Math.min(7000, 2400 + line.length * 45));
    }
  }
  function hush() {
    clear();
    el.classList.remove('on');
    showing = false;
  }

  // Beside his head when there is room, the tail pointing at his face (on
  // a phone his head is near the top of the screen, so above it would cover
  // it); else above his head; else, when his head is off the screen (as in
  // the review), at the top with no tail. (x, y): the middle of his face,
  // r: the head's radius, in CSS pixels.
  let side = '', maxW = 0, lastAt = '', lastTail = '';
  function place(x, y, r) {
    if (!showing) return;
    const vw = innerWidth, vh = innerHeight;
    const top = document.body.classList.contains('reviewing') ? 62 : clearTop();   // below Edit, or the top buttons
    const roomL = x - r - TAIL - MARGIN, roomR = vw - x - r - TAIL - MARGIN;
    const where = !(x > 0 && x < vw && y > 0 && y < vh) ? 'top'          // his face is off screen
      : roomL >= MIN_W && roomL >= roomR - 40 ? 'left'
      : roomR >= MIN_W ? 'right' : 'above';
    const w = Math.floor(where === 'left' ? Math.min(MAX_W, roomL) : where === 'right' ? Math.min(MAX_W, roomR)
      : Math.min(where === 'top' ? 420 : MAX_W, vw - 2 * MARGIN));     // at the top: wide and short
    if (where !== side) { side = where; el.dataset.side = where; size = null; }
    if (w !== maxW) { maxW = w; el.style.maxWidth = `${w}px`; size = null; }
    size ??= { w: el.offsetWidth, h: el.offsetHeight };

    const clampY = (t) => Math.min(Math.max(t, top), vh - size.h - MARGIN);
    let left, tp, tail;
    if (where === 'left' || where === 'right') {
      left = where === 'left' ? x - r - TAIL - size.w : x + r + TAIL;
      tp = clampY(y - size.h / 2);
      tail = y - tp;
    } else if (where === 'above') {
      left = Math.min(Math.max(x - size.w / 2, MARGIN), vw - size.w - MARGIN);
      tp = Math.max(y - 1.4 * r - TAIL - size.h, top);
      tail = x - left;
    } else {
      left = (vw - size.w) / 2;
      tp = top;
      tail = 0;
    }
    const along = where === 'above' ? size.w : size.h;
    const at = `${Math.round(left)}px ${Math.round(tp)}px`;
    const t = `${Math.round(Math.min(Math.max(tail, 21), along - 21))}px`;
    if (at !== lastAt) { el.style.translate = at; lastAt = at; }     // only when it moved
    if (t !== lastTail) { el.style.setProperty('--tail', t); lastTail = t; }
  }

  return {
    say, hush, place,
    get showing() { return showing; },
  };
}

const MOODS = ['cool', 'hyped', 'amused', 'unsure', 'news'];   // news: main.js's tell()

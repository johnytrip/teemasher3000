// The character's voice (step 8): a short line, new every time, when the
// player locks a piece in, completes a set, changes the colour, adds a back
// or orders. The lines come from a small server that holds the AI key
// (worker/, see its README). Without VITE_AI_URL at build time he makes no
// lines of his own.
//
// He can also say fixed lines (say, for the first-visit tour, tour.js),
// with or without the server: while one is up, his own lines wait.
//
// One line at a time. While a line is on its way or showing, the next event
// waits (a bigger moment replaces a smaller one) and old news is dropped, so
// fast picking never builds a queue. His recent lines go with each request,
// so he never says one twice.

const SAID_KEY = 'tm.voice.said';
const WEIGHT = { hello: 0, colour: 1, again: 1, piece: 2, back: 3, set: 4, order: 5 };
const GAP = 900;          // ms of quiet after a line before the next
const STALE = 7000;       // an event that waited longer than this is dropped
const DOTS_AFTER = 500;   // "…" when a line takes longer than this
const TIMEOUT = 15000;
const TYPE_MS = 26;       // per letter, typed out
const MARGIN = 14;        // px from the screen's edges
const TAIL = 9;           // px the bubble's tail reaches out of it
const MAX_W = 276;        // px, the bubble at its widest
const MIN_W = 130;        // px: narrower than this beside his head, it goes above

export function createVoice(el, live, { url, store, look, onLine, onType, clearTop = () => MARGIN }) {
  const text = el.querySelector('.say-text');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let said = load();
  let busy = false, waiting = null, showing = false, quietUntil = 0;
  let scripted = false;            // a fixed line is up (say)
  let size = null, timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const clear = () => { timers.forEach(clearTimeout); timers = []; };

  function react(kind, detail = {}) {
    if (!url || scripted || !(kind in WEIGHT)) return;
    const now = performance.now();
    if (!waiting || now - waiting.at > STALE || WEIGHT[kind] >= WEIGHT[waiting.kind]) waiting = { kind, ...detail, at: now };
    pump();
  }

  // Send the waiting event once he is free and the short quiet is over.
  let pumpTimer = 0;
  function pump() {
    if (busy || scripted || !waiting || pumpTimer) return;
    const wait = quietUntil - performance.now();
    if (wait > 0) {
      pumpTimer = setTimeout(() => { pumpTimer = 0; pump(); }, wait);
      return;
    }
    const next = waiting;
    waiting = null;
    if (performance.now() - next.at < STALE) send(next);
  }

  async function send({ at, ...event }) {
    busy = true;
    later(() => show(null, 'cool'), DOTS_AFTER);
    let reply = null;
    try {
      // text/plain: a "simple" request, so the browser sends it straight
      // away (no CORS preflight first).
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ event, look: look(), said }),
        signal: AbortSignal.timeout(TIMEOUT),
      });
      if (res.status === 200) reply = await res.json();
    } catch { /* offline, slow or refused: he just says nothing */ }
    if (scripted) { busy = false; return; }    // a fixed line took over meanwhile
    clear();
    if (typeof reply?.line === 'string' && reply.line) speak(reply);
    else done();
  }

  function speak({ line, mood, puff }) {
    said = [...said, line].slice(-12);
    store.set(SAID_KEY, JSON.stringify(said));
    onLine?.({ line, mood, puff });
    // A drag on the cigarette first, then the words.
    later(() => {
      show(line, mood);
      live.textContent = line;                 // read out once, whole
      const typing = still.matches ? 0 : line.length * TYPE_MS;
      later(done, typing + Math.min(7000, 2400 + line.length * 45));
    }, puff ? 700 : 0);
  }

  // The bubble: "…" while waiting (line null), then the line typed out. The
  // whole line is laid out from the start (the rest of it invisible), so the
  // bubble keeps one size while it types.
  function show(line, mood) {
    text.replaceChildren();
    el.className = `say on mood-${MOODS.includes(mood) ? mood : 'cool'}${line ? '' : ' dots'}`;
    if (!line) {
      for (let i = 0; i < 3; i++) text.append(Object.assign(document.createElement('i'), { textContent: '.' }));
    } else {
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
    }
    size = null;
    showing = true;
  }

  // A fixed line, typed out like his own. It stays up until the next say()
  // or hush(), unless `hold` is false: then it goes after the reading time.
  function say(line, mood = 'cool', { hold = true } = {}) {
    clear();
    waiting = null;
    scripted = true;
    show(line, mood);
    live.textContent = line;
    if (!hold) {
      const typing = still.matches ? 0 : line.length * TYPE_MS;
      later(hush, typing + Math.min(7000, 2400 + line.length * 45));
    }
  }
  function hush() {
    if (!scripted) return;
    scripted = false;
    done();
  }

  function done() {
    clear();
    el.classList.remove('on');
    showing = false;
    busy = false;
    quietUntil = performance.now() + GAP;
    pump();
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

  function load() {
    try {
      const list = JSON.parse(store.get(SAID_KEY) || '[]');
      return Array.isArray(list) ? list.filter((s) => typeof s === 'string').slice(-12) : [];
    } catch {
      return [];
    }
  }

  return {
    enabled: !!url, react, say, hush, place,
    get showing() { return showing; }, get said() { return said; },
  };
}

const MOODS = ['cool', 'hyped', 'amused', 'unsure'];

// The first visit: he talks you through it. Each step is a line in his
// speech bubble (fixed lines, no AI needed), and the tour waits until you
// have done it: spin him, change the tee's colour, try another piece,
// switch part, lock a piece in. Something done early counts: its step is
// passed over. A bar under him shows the step and a Skip button.
//
// Shown once per device (tm.tour); the Tutorial button (top right) or ?tour
// in the address shows it again, from the first step. It steps aside while
// a question or the review is up.
//
// The steps follow the shop's list (designs.json): "try another piece" only
// if a row has more than one chip, "switch part" only if there is more than
// one row, and the lines count the parts there are.
const KEY = 'tm.tour';
const AT_KEY = 'tm.tour.at';      // the step it was closed on (toggle())
const MIN_SHOW = 1400;      // ms a line stays up, at least, before the next

// What he says, for touch screens and for a mouse and keyboard.
const ALL_STEPS = [
  { id: 'spin', mood: 'cool',
    touch: 'Hey there. Spin me round: swipe sideways on me.',
    mouse: 'Hey there. Spin me round: drag me sideways.' },
  { id: 'colour', mood: 'amused',
    touch: 'Now swipe up or down on me. New tee colour.',
    mouse: 'Now drag up or down on me. New tee colour.' },
  { id: 'piece', mood: 'cool',
    touch: 'See the chips down there? Swipe them for other pieces.',
    mouse: 'See the chips down there? Drag them, or use the arrow keys.' },
  { id: 'part', mood: 'cool',
    touch: (n) => `A tee has ${COUNT[n]} parts. Swipe the chips up or down to switch.`,
    mouse: (n) => `A tee has ${COUNT[n]} parts. Drag the chips up or down to switch.` },
  { id: 'lock', mood: 'hyped',
    touch: 'Found one you like? Tap the middle chip to lock it in.',
    mouse: 'Found one you like? Click the middle chip, or press Enter.' },
];
const COUNT = { 2: 'two', 3: 'three' };
const LAST = {
  mood: 'hyped',
  line: (n) => `That's it. Lock in ${n === 1 ? 'your piece' : n === 2 ? 'both parts' : `all ${COUNT[n]} parts`} and the tee is yours.`,
};
// Doing one thing shows you know another: a lock means you found the chips
// (and it moves on to the next part by itself).
const IMPLIES = { lock: ['piece', 'part'] };

// parts: how many rows the strip has; choices: whether any row has more than one chip.
export function createTour(bar, { voice, store, onEnd, parts = 3, choices = true }) {
  const STEPS = ALL_STEPS.filter((s) => (s.id !== 'piece' || choices) && (s.id !== 'part' || parts > 1));
  const line = (s) => {
    const l = mouse ? s.mouse : s.touch;
    return typeof l === 'function' ? l(parts) : l;
  };
  const q = new URLSearchParams(location.search);
  if (q.has('tour')) {
    store.set(KEY, '');
    const url = new URL(location.href);
    url.searchParams.delete('tour');
    history.replaceState(history.state, '', url);
  }
  const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const count = bar.querySelector('.tour-count');
  const done = new Set();
  let at = -1, active = false, paused = false, shownAt = 0, timer = 0;

  bar.querySelector('.tour-skip').addEventListener('click', () => end());

  function start() {
    if (active || store.get(KEY) === 'done') return;
    active = true;
    bar.hidden = false;
    requestAnimationFrame(() => bar.classList.add('on'));
    next();
  }

  // On to the first step not yet done.
  function next() {
    clearTimeout(timer);
    do at++; while (at < STEPS.length && done.has(STEPS[at].id));
    if (at >= STEPS.length) { finish(); return; }
    const s = STEPS[at];
    count.textContent = `Step ${at + 1} of ${STEPS.length}`;
    bar.dataset.step = s.id;
    shownAt = performance.now();
    if (!paused) voice.say(line(s), s.mood);
  }

  function finish() {
    store.set(AT_KEY, '');               // all done: the button starts over
    bar.classList.remove('on');
    voice.say(LAST.line(parts), LAST.mood, { hold: false });
    close();
  }

  // Skip, or the Tutorial button while it's on: closed where it was.
  function end() {
    if (at >= 0 && at < STEPS.length) store.set(AT_KEY, String(at));
    voice.hush();
    bar.classList.remove('on');
    close();
  }

  function close() {
    active = false;
    store.set(KEY, 'done');
    clearTimeout(timer);
    setTimeout(() => { if (!active) bar.hidden = true; }, 400);
    onEnd?.();
  }

  // Something the player did: 'spin', 'colour', 'piece', 'part' or 'lock'.
  function did(id) {
    if (!active) return;
    const now = [id, ...(IMPLIES[id] ?? [])];
    for (const d of now) done.add(d);
    if (!now.includes(STEPS[at]?.id)) return;
    // Leave the line up long enough to read before the next.
    clearTimeout(timer);
    timer = setTimeout(next, Math.max(500, MIN_SHOW - (performance.now() - shownAt)));
  }

  // From the first step again, whatever was done before (a running tour
  // starts over too).
  function restart() { resume(0); }

  // From step i (counted from 0); the steps after it count as not done.
  function resume(i) {
    clearTimeout(timer);
    done.clear();
    at = i - 1;
    paused = false;
    store.set(KEY, '');
    if (!active) { start(); return; }
    bar.classList.add('on');
    next();
  }

  // The Tutorial button (decision 99): on, it closes the tour where it is;
  // off, it opens it again at the step it was closed on, or from the first
  // step once it has been seen to the end.
  function toggle() {
    if (active) { end(); return; }
    const saved = Number(store.get(AT_KEY) || 0);
    resume(Number.isInteger(saved) && saved > 0 && saved < STEPS.length ? saved : 0);
  }

  // While a question or the review is up, the tour steps aside.
  function pause(on) {
    if (!active || on === paused) return;
    paused = on;
    bar.classList.toggle('on', !on);
    if (on) voice.hush();
    else if (STEPS[at]) { shownAt = performance.now(); voice.say(line(STEPS[at]), STEPS[at].mood); }
  }

  return {
    start, restart, toggle, did, pause, end,
    get active() { return active; },
    get seen() { return store.get(KEY) === 'done'; },
  };
}

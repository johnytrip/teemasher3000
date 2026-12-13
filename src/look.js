// Test switch, to compare looks on the phone:
//   ui: 'clean' (the minimal style) or 'arcade' (pixel art from the UI kit, see arcade.css)
//   bg: 'room' (the 3D room after the mood photo, see room.js) or 'plain'
// Set with the small Test button in the lobby, or in the address:
// ?ui=arcade, ?bg=plain. The choice is remembered on the device. The first
// value of each is the default. (A live background, the design zoomed in and
// inverted, was tried in step 7 and dropped.)
export const LOOKS = { ui: ['clean', 'arcade'], bg: ['room', 'plain'] };
const KEY = { ui: 'tm.look.ui', bg: 'tm.look.bg' };
const THEME = { room: '#07100b', arcade: '#141d2b', clean: '#eceef2' };

export function createLook(el, { store, onChange }) {
  const q = new URLSearchParams(location.search);
  const state = {};
  for (const k of Object.keys(LOOKS)) {
    const asked = q.get(k);
    if (LOOKS[k].includes(asked)) store.set(KEY[k], asked);
    const v = store.get(KEY[k]);
    state[k] = LOOKS[k].includes(v) ? v : LOOKS[k][0];
  }
  const asked = Object.keys(LOOKS).filter((k) => q.has(k));
  if (asked.length) {
    const url = new URL(location.href);
    for (const k of asked) url.searchParams.delete(k);
    history.replaceState(history.state, '', url);
  }

  const toggle = el.querySelector('.look-toggle');
  const panel = el.querySelector('.look-panel');
  const buttons = [...el.querySelectorAll('[data-look]')];

  function apply() {
    for (const [k, values] of Object.entries(LOOKS)) {
      for (const v of values) document.body.classList.toggle(`${k}-${v}`, state[k] === v);
    }
    for (const b of buttons) b.setAttribute('aria-pressed', String(state[b.dataset.look] === b.dataset.value));
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', THEME[state.bg === 'room' ? 'room' : state.ui]);
    onChange?.({ ...state });
  }

  function open(on) {
    panel.hidden = !on;
    toggle.setAttribute('aria-expanded', String(on));
  }
  toggle.addEventListener('click', () => open(panel.hidden));
  for (const b of buttons) {
    b.addEventListener('click', () => {
      state[b.dataset.look] = b.dataset.value;
      store.set(KEY[b.dataset.look], b.dataset.value);
      apply();
    });
  }
  // A tap anywhere else closes the panel.
  addEventListener('pointerdown', (e) => { if (!panel.hidden && !el.contains(e.target)) open(false); }, true);
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { open(false); toggle.focus(); } });

  apply();
  return { get state() { return { ...state }; }, open };
}

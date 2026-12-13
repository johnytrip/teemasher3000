// Step 7 test switch, to compare looks on the phone:
//   ui: 'clean' (the minimal style) or 'arcade' (pixel art from the UI kit, see arcade.css)
// Set with the small Test button in the lobby, or in the address: ?ui=arcade.
// The choice is remembered on the device. (A live background, the design
// zoomed in and inverted, was tried here and dropped.)
export const LOOKS = { ui: ['clean', 'arcade'] };
const KEY = { ui: 'tm.look.ui' };

export function createLook(el, { store, onChange }) {
  const q = new URLSearchParams(location.search);
  const state = {};
  for (const k of Object.keys(LOOKS)) {
    const asked = q.get(k);
    if (LOOKS[k].includes(asked)) store.set(KEY[k], asked);
    const v = store.get(KEY[k]);
    state[k] = LOOKS[k].includes(v) ? v : LOOKS[k][0];
  }
  if (q.has('ui')) {
    const url = new URL(location.href);
    url.searchParams.delete('ui');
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
      ?.setAttribute('content', state.ui === 'arcade' ? '#141d2b' : '#eceef2');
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

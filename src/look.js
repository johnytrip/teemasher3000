// The background: the 3D room after the mood photo (room.js), or a plain
// dark green. Switched by the small Room button at the top right of the
// lobby, or in the address: ?bg=plain, ?bg=room. The choice is remembered
// on the device; the room is the default. The body gets bg-room or
// bg-plain.
const KEY = 'tm.look.bg';
const THEME = { room: '#07100b', plain: '#0b1f17' };   // the browser bar, as style.css

export function createLook(button, { store, onChange }) {
  const q = new URLSearchParams(location.search);
  const asked = q.get('bg');
  if (asked === 'room' || asked === 'plain') store.set(KEY, asked);
  if (q.has('bg')) {
    const url = new URL(location.href);
    url.searchParams.delete('bg');
    history.replaceState(history.state, '', url);
  }
  let bg = store.get(KEY) === 'plain' ? 'plain' : 'room';

  function apply() {
    document.body.classList.toggle('bg-room', bg === 'room');
    document.body.classList.toggle('bg-plain', bg === 'plain');
    button.setAttribute('aria-pressed', String(bg === 'room'));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME[bg]);
    onChange?.({ bg });
  }
  button.addEventListener('click', () => {
    bg = bg === 'room' ? 'plain' : 'room';
    store.set(KEY, bg);
    apply();
  });

  apply();
  return { get bg() { return bg; } };
}

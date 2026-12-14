// The scene behind the character: the 3D room after the mood photo
// (room.js), the casino (casino.js), tent city (tents.js), or a plain dark
// green. The Scene button at the top right of the lobby names the scene
// and moves on to the next, round in this order. Also in the address:
// ?bg=room, ?bg=casino, ?bg=tents, ?bg=plain. The choice is remembered on
// the device; the room is the default.
//
// The body gets bg-<scene> (the UI kit's colours follow it, see
// ui/kit.css) and scene-3d for the three built scenes.
const KEY = 'tm.look.bg';
export const SCENES = [
  { id: 'room', name: 'Room', theme: '#07100b' },
  { id: 'casino', name: 'Casino', theme: '#12040a' },
  { id: 'tents', name: 'Tent city', theme: '#05071c' },
  { id: 'plain', name: 'Plain', theme: '#0b1f17' },
];
const byId = (id) => SCENES.find((s) => s.id === id);

export function createLook(button, { store, onChange }) {
  const q = new URLSearchParams(location.search);
  if (byId(q.get('bg'))) store.set(KEY, q.get('bg'));
  if (q.has('bg')) {
    const url = new URL(location.href);
    url.searchParams.delete('bg');
    history.replaceState(history.state, '', url);
  }
  let scene = byId(store.get(KEY)) || SCENES[0];

  function apply() {
    const next = SCENES[(SCENES.indexOf(scene) + 1) % SCENES.length];
    for (const s of SCENES) document.body.classList.toggle(`bg-${s.id}`, s === scene);
    document.body.classList.toggle('scene-3d', scene.id !== 'plain');
    button.textContent = scene.name;
    button.setAttribute('aria-label', `Scene: ${scene.name}. Next: ${next.name}`);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', scene.theme);
    onChange?.({ bg: scene.id });
  }
  button.addEventListener('click', () => {
    scene = SCENES[(SCENES.indexOf(scene) + 1) % SCENES.length];
    store.set(KEY, scene.id);
    apply();
  });

  apply();
  return { get bg() { return scene.id; } };
}

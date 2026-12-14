// The scene behind the character: the 3D room after the mood photo
// (room.js), the casino (casino.js), tent city (tents.js), or a plain dark
// green. The Scene button at the top right of the lobby is a round plate
// with a pictogram of the scene that is up (a window, the casino's neon 7,
// a tent under a red sun, a plain swatch: style.css, after the body's
// data-scene); a tap picks another one at random (never the same twice in
// a row). Also
// in the address: ?bg=room, ?bg=casino, ?bg=tents, ?bg=plain. The choice is
// remembered on the device; the room is the default.
//
// Every scene keeps the room's colours for the controls. The body's
// data-scene says which scene is up (the plain one sets the page's colour),
// and scene-3d marks the three built scenes.
const KEY = 'tm.look.bg';
const SCENES = [
  { id: 'room', name: 'Room', theme: '#07100b' },
  { id: 'casino', name: 'Casino', theme: '#07100b' },
  { id: 'tents', name: 'Tent city', theme: '#07100b' },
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
    document.body.dataset.scene = scene.id;
    document.body.classList.toggle('scene-3d', scene.id !== 'plain');
    button.title = `Scene: ${scene.name}`;
    button.setAttribute('aria-label', `Scene: ${scene.name}. Tap for another scene, at random.`);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', scene.theme);
    onChange?.({ bg: scene.id });
  }
  button.addEventListener('click', () => {
    const others = SCENES.filter((s) => s !== scene);
    scene = others[Math.floor(Math.random() * others.length)];
    store.set(KEY, scene.id);
    apply();
  });

  apply();
  return { get bg() { return scene.id; } };
}

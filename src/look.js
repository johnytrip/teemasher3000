// The scene behind the character: the 3D room after the mood photo
// (room.js), the casino (casino.js) or tent city (tents.js). The Scene
// button at the top right of the lobby is a round plate with a pictogram
// of the scene that is up (a window, the casino's neon 7, a tent under a
// red sun: style.css, after the body's data-scene); a tap moves on to the
// next, in a fixed order: Room → Casino → Tent city → Room. Also in the
// address: ?bg=room, ?bg=casino, ?bg=tents. The choice is remembered on
// the device; the room is the default (also for the plain background that
// was dropped in v0.9).
//
// Every scene keeps the room's colours for the controls.
const KEY = 'tm.look.bg';
const SCENES = [
  { id: 'room', name: 'Room' },
  { id: 'casino', name: 'Casino' },
  { id: 'tents', name: 'Tent city' },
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
    button.title = `Scene: ${scene.name}`;
    button.setAttribute('aria-label', `Scene: ${scene.name}. Tap for the next scene.`);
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

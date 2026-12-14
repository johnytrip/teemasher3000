// The lobby: renderer, camera, light, and either a floor that only shows
// shadow on the page's plain colour, or a 3D scene: the room (room.js), the
// casino (casino.js) or tent city (tents.js). The room comes with the page;
// the other two load the first time they're asked for.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createRoom } from './room.js';
import { createLens } from './lens.js';

const BUILD = {
  room: async () => createRoom,
  casino: async () => (await import('./casino.js')).createCasino,
  tents: async () => (await import('./tents.js')).createTents,
};

// Where the character sits on screen, as fractions of the height from the
// top. The bottom ~30 % stays free for the thumb-zone controls of step 2.
export const FRAME = { head: 0.08, feet: 0.70 };

export function createStage(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studio = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = studio;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);

  const hemi = new THREE.HemisphereLight(0xffffff, 0xb8c0cc, 0.9);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-1.6, 4.2, 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 2.2, bottom: -0.6, near: 1, far: 10 });
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xdfe9ff, 1.4);
  rim.position.set(2.2, 2.6, -3);
  scene.add(rim);
  // A second rim from the other side.
  const rim2 = new THREE.DirectionalLight(0xff2f86, 1.6);
  rim2.position.set(-2.4, 2.2, -2.6);
  scene.add(rim2);

  // Floor: invisible except for the cast shadow and a soft contact blob.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.ShadowMaterial({ opacity: 0.13 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(1.25, 1.25),
    new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.002;
  blob.renderOrder = -1;
  scene.add(blob);

  // Two camera views: the lobby (the whole character) and a close-up of the
  // print, for the order review. The camera blends between them.
  // It glides from wherever it is to the current target, so a move can start
  // mid-move (the review sheet growing while the camera still flies in).
  const lobby = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const close = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const from = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const look = new THREE.Vector3();          // where the camera looks now
  let focus = null;          // { center, size, top, bottom }
  let lit = 0, litFrom = 0;  // the light, 0 = lobby, 1 = review (a scene brightens the print)
  let blend = 1, blendStart = 0;             // 0 = at `from`, 1 = at the target
  const BLEND_MS = 650;
  const target = () => (focus ? close : lobby);

  let height = 1.8;
  let sizeW = 0, sizeH = 0;
  let onResize = null;
  // Fits the drawing buffer and the camera to the stage's size. Phones report
  // the new size late on rotation (the resize event can fire before layout),
  // so a stale size would stretch the picture: the size is measured, and
  // checked again every frame, not taken from the event.
  function frame() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    const resized = w !== sizeW || h !== sizeH;
    sizeW = w; sizeH = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;

    // Distance so the character's height spans head→feet of the screen.
    const span = FRAME.feet - FRAME.head;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let dist = height / (span * 2 * tan);
    // On narrow-and-tall or very wide screens keep the shoulders in view too.
    const minWidth = 1.1;                       // metres that must fit across
    dist = Math.max(dist, minWidth / (2 * tan * camera.aspect));
    const visible = 2 * dist * tan;
    const mid = (FRAME.head + FRAME.feet) / 2;
    const lookY = height / 2 - (0.5 - mid) * visible;

    lobby.pos.set(0, lookY + 0.22, dist);
    lobby.look.set(0, lookY, 0);
    if (focus) frameClose(tan);
    camera.updateProjectionMatrix();
    if (blend >= 1) place();
    if (resized) onResize?.();
  }

  // The print, straight on, filling the band of the screen between `top`
  // and `bottom` (fractions of the height from the top).
  function frameClose(tan) {
    const { center, size, top, bottom } = focus;
    const want = size * 1.12;                            // a little air around it
    let visible = want / (bottom - top);                 // world height on screen
    visible = Math.max(visible, want / (camera.aspect * 0.92));   // and it fits across
    const dist = visible / (2 * tan);
    const lookY = center.y - (0.5 - (top + bottom) / 2) * visible;
    close.pos.set(center.x, lookY, center.z + dist);
    close.look.set(center.x, lookY, center.z);
  }

  function place() {
    const e = blend * blend * (3 - 2 * blend);
    const t = target();
    camera.position.lerpVectors(from.pos, t.pos, e);
    camera.lookAt(look.lerpVectors(from.look, t.look, e));
    lit = litFrom + ((focus ? 1 : 0) - litFrom) * e;
    current?.setLevel(lit);
  }

  // ---------- the background: a 3D scene, or a plain colour (look.js).
  // On the plain colour, rim lights in the room's mint and magenta keep
  // the character apart from it; a scene brings its own light ----------
  const made = {};            // id -> the scene, or a promise while it loads
  let current = null, wanted = 'plain', lens = null;
  rim.color.set(0x3ddc8f);
  rim.intensity = 3;
  hemi.groundColor.set(0x2a6b4e);
  floor.material.opacity = 0.3;
  function show(sc) {
    for (const s of Object.values(made)) if (s.group) s.group.visible = s === sc;
    current = sc;
    const on = !!sc;
    // A scene brings its whole light rig, and its floor takes the shadows.
    for (const o of [hemi, key, rim, rim2, floor]) o.visible = !on;
    scene.fog = on ? sc.fog : null;
    scene.background = on ? sc.background : null;
    scene.environment = on && sc.env ? sc.env : studio;
    scene.environmentIntensity = on ? sc.envIntensity ?? 0.35 : 0.55;
    if (on) sc.setLevel(lit);
  }
  function setLook(next) {
    const id = next.bg ?? wanted;
    wanted = id;
    if (!BUILD[id]) { show(null); return; }
    lens ??= createLens(renderer);
    if (made[id]?.group) { show(made[id]); return; }
    if (made[id]) return;                          // still loading: shown when it's in
    made[id] = BUILD[id]().then((create) => {
      const sc = create(renderer, {
        onEnv: (env) => { if (current === sc) scene.environment = env; },
      });
      scene.add(sc.group);
      made[id] = sc;
      if (wanted === id) show(sc);
      else sc.group.visible = false;
    }).catch((err) => {
      delete made[id];
      console.error(`The ${id} scene didn't load`, err);
    });
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  new ResizeObserver(frame).observe(host);
  frame();

  // A frame-rate guard: a phone that can't keep up (a scene and its lens
  // cost the most) draws fewer pixels. When most frames of the last ~2 s
  // took longer than 24 ms, the pixel ratio steps down (2 → 1.5 → 1.25 → 1).
  // It never steps back up, so it can't flicker between two; a reload
  // starts from the top again. The first seconds (loading) don't count.
  const STEPS = [2, 1.5, 1.25, 1];
  let ratio = renderer.getPixelRatio();
  let last = 0, frames = 0, slow = 0, warm = 0;
  function pace(now) {
    const ms = now - last;
    last = now;
    if (ms <= 0 || ms > 1000) return;           // a hidden tab, or a long hitch
    if ((warm += ms) < 3000) return;
    frames++;
    if (ms > 24) slow++;
    if (frames < 90) return;
    const lower = STEPS.find((r) => r < ratio);
    if (slow > frames * 0.6 && lower) {
      ratio = lower;
      renderer.setPixelRatio(ratio);
      frame();
    }
    frames = slow = 0;
  }

  return {
    renderer, scene, camera,
    setCharacterHeight(h) { height = h; frame(); },
    // { bg: 'room' | 'casino' | 'tents' | 'plain' } (see look.js)
    setLook,
    get scene3d() { return current; },
    // Called after the stage changed size (the review reframes then).
    set onResize(fn) { onResize = fn; },
    // Move the camera to the print (pass its focus info and the screen band
    // it should fill), or back to the lobby (null).
    focusOn(f) {
      from.pos.copy(camera.position);
      from.look.copy(look);
      litFrom = lit;
      focus = f || null;
      blend = 0;
      blendStart = performance.now();
      frame();
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { blend = 1; place(); }
    },
    // Draws a frame. In a scene, through the lens (lens.js): the scene goes
    // soft behind what the camera looks at (the character, or the print,
    // plus the character's depth), and the colours fringe at the edges.
    render() {
      if (current) lens.render(scene, camera, camera.position.distanceTo(look) + 0.25);
      else renderer.render(scene, camera);
    },
    get pixelRatio() { return ratio; },
    update(now) {
      pace(now);
      // the scene's bulbs, neon and reels; held still for reduced motion
      if (!still.matches) current?.update?.(now);
      if (host.clientWidth !== sizeW || host.clientHeight !== sizeH) frame();
      if (blend >= 1) return;
      blend = Math.min(1, (now - blendStart) / BLEND_MS);
      place();
    },
  };
}

function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(18,21,28,.32)');
  r.addColorStop(0.45, 'rgba(18,21,28,.12)');
  r.addColorStop(1, 'rgba(18,21,28,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

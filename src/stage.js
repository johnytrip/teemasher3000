// The lobby: renderer, camera, light, and a 3D scene: the room (room.js),
// the casino (casino.js) or tent city (tents.js). The room comes with the
// page; the other two load the first time they're asked for. Until one is
// in (or if it fails to load), he stands on a plain dark green, his own
// lights on him and a floor that only shows his shadow.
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
// top: about the middle, between the top buttons and the strip. On a short
// screen (a phone on its side) his feet stay above the strip instead
// (setBottomFree: the pixels the strip takes).
const FRAME = { head: 0.12, feet: 0.72 };

export function createStage(host) {
  // No multisampling on the screen itself: every frame is drawn through the
  // lens, whose buffer has its own (lens.js), and the screen's would only
  // cost memory and time.
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  // Reading a shader's log back waits for the graphics process (Firefox runs
  // WebGL in one of its own): only while developing.
  renderer.debug.checkShaderErrors = !import.meta.env.PROD;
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
  let bottomFree = () => 0;     // px at the bottom the strip takes (main.js)
  // Fits the drawing buffer and the camera to the stage's size. Phones report
  // the new size late on rotation (the resize event can fire before layout),
  // so a stale size would stretch the picture: the size is measured, and
  // checked again every frame, not taken from the event.
  function frame() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    const resized = w !== sizeW || h !== sizeH;
    sizeW = w; sizeH = h;
    const ratio = pixelRatio(w, h);
    if (ratio !== renderer.getPixelRatio()) renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;

    // Distance so the character's height spans head→feet of the screen.
    const feet = Math.max(FRAME.head + 0.45, Math.min(FRAME.feet, 1 - bottomFree() / h));
    const span = feet - FRAME.head;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let dist = height / (span * 2 * tan);
    // On narrow-and-tall or very wide screens keep the shoulders in view too.
    const minWidth = 1.1;                       // metres that must fit across
    dist = Math.max(dist, minWidth / (2 * tan * camera.aspect));
    const visible = 2 * dist * tan;
    const mid = (FRAME.head + feet) / 2;
    const lookY = height / 2 - (0.5 - mid) * visible;

    lobby.pos.set(0, lookY + 0.22, dist);
    lobby.look.set(0, lookY, 0);
    if (focus) frameClose(tan);
    camera.updateProjectionMatrix();
    if (blend >= 1) place();
    if (resized) onResize?.();
  }

  // The print (or the torso), straight on, filling the band of the screen
  // between `top` and `bottom` (fractions of the height from the top):
  // `size` high and `width` across (as high, if not given).
  function frameClose(tan) {
    const { center, size, width = size, top, bottom } = focus;
    const want = size * 1.12;                            // a little air around it
    let visible = want / (bottom - top);                 // world height on screen
    visible = Math.max(visible, (width * 1.12) / (camera.aspect * 0.92));   // and it fits across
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

  // ---------- the background: a 3D scene (look.js). Without one (still
  // loading, or it failed), rim lights in the room's mint and magenta keep
  // him apart from a plain green; a scene brings its own light ----------
  const made = {};            // id -> the scene, or a promise while it loads
  let current = null, wanted = 'room';
  const lens = createLens(renderer);
  const plain = new THREE.Color(0x0b1f17);   // a plain dark green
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
    scene.background = on ? sc.background : plain;
    scene.environment = on && sc.env ? sc.env : studio;
    scene.environmentIntensity = on ? sc.envIntensity ?? 0.35 : 0.55;
    if (on) sc.setLevel(lit);
  }
  function setLook(next) {
    wait = Math.max(wait, 1500);                   // building a scene stalls a few frames: not a slow phone
    const id = next.bg ?? wanted;
    wanted = id;
    if (!BUILD[id]) { show(null); return; }
    if (made[id]?.group) { show(made[id]); return; }
    if (made[id]) return;                          // still loading: shown when it's in
    made[id] = BUILD[id]().then((create) => {
      const sc = create(renderer, {
        onEnv: (env) => { if (current === sc) scene.environment = env; },
      });
      scene.add(sc.group);
      made[id] = sc;
      wait = Math.max(wait, 1500);
      if (wanted === id) show(sc);
      else sc.group.visible = false;
    }).catch((err) => {
      delete made[id];
      console.error(`The ${id} scene didn't load`, err);
    });
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- a frame-rate guard ----------
  // A phone that can't keep up steps down, a step a second while most
  // frames take longer than 24 ms (two steps when they take over 45):
  // fewer pixels first, then the lens without its blur and multisampling,
  // then no shadows. It never steps back up, so it can't flicker between
  // two (a reload starts again from the top), and it stops when a step
  // doesn't help: then the screen itself holds the pace (an iPhone in Low
  // Power Mode draws 30 frames a second, however little there is to draw),
  // and that step is undone (when fewer pixels didn't help, the lens
  // without its blur is tried first). The first seconds (loading) don't
  // count, and neither does one frame over a second (a tab coming back).
  const LADDER = [
    { ratio: 2, blur: true, samples: 4, shadows: true },
    { ratio: 1.5, blur: true, samples: 4, shadows: true },
    { ratio: 1.25, blur: true, samples: 4, shadows: true },
    { ratio: 1, blur: true, samples: 4, shadows: true },
    { ratio: 1, blur: false, samples: 0, shadows: true },
    { ratio: 1, blur: false, samples: 0, shadows: false },
  ];
  let level = LADDER.findIndex((l) => l.ratio <= (window.devicePixelRatio || 1));
  if (level < 0) level = 3;     // a screen under 1x (a zoomed-out page): 1x
  // A big sharp screen (a laptop's, a tablet's) has more pixels than the
  // eye gets from them through the lens's blur and grain: a step's ratio is
  // lowered until the picture is under MAX_PIXELS (but never under 1x).
  const MAX_PIXELS = 2.4e6;
  const pixelRatio = (w, h, i = level) => {
    const r = LADDER[i].ratio;
    return Math.max(Math.min(r, Math.sqrt(MAX_PIXELS / (w * h))), Math.min(r, 1));
  };
  // The next step down that changes anything (on a capped screen the first
  // ratios can all come out the same).
  const below = (i, steps) => {
    let n = Math.min(LADDER.length - 1, i + steps);
    const same = (a, b) => pixelRatio(sizeW, sizeH, a) === pixelRatio(sizeW, sizeH, b)
      && LADDER[a].samples === LADDER[b].samples && LADDER[a].shadows === LADDER[b].shadows;
    while (n < LADDER.length - 1 && same(n, i)) n++;
    return n;
  };
  let last = 0, frames = 0, slow = 0, slower = 0, spent = 0, windowStart = 0;
  let long = false;             // the last frame took over a second
  let wait = 2500;              // ms before measuring (loading, a new step settling)
  let before = 0, prev = 0;     // the mean frame time and level before the last step
  let jumped = false;           // tried the lens without blur after fewer pixels didn't help
  let settled = false;
  function useLevel(i) {
    level = i;
    const l = LADDER[i];
    lens.setQuality(l);
    renderer.shadowMap.enabled = l.shadows;
    document.body.classList.toggle('lite', !l.blur);   // style.css: fewer layers
    frame();
  }
  function pace(now) {
    const ms = now - last;
    last = now;
    if (settled || ms <= 0) return;
    // A frame over a second is a hidden tab coming back, or one long hitch,
    // unless the one before was as long: then the device is that slow.
    const hitch = ms > 1000 && !long;
    long = ms > 1000;
    if (hitch) return;
    if (wait > 0) { wait -= ms; windowStart = now; return; }
    frames++;
    spent += ms;
    if (ms > 24) slow++;
    if (ms > 45) slower++;
    if (now - windowStart < 1000) return;
    const mean = spent / frames;
    const steps = slower > frames * 0.6 ? 2 : slow > frames * 0.6 ? 1 : 0;
    const lite = LADDER.findIndex((l) => !l.blur);
    if (before && mean > before * 0.92) {           // the last step didn't help
      // If it only took pixels away, the lens's blur and multisampling may be
      // what costs: they go once, measured against the same frames as the
      // step; if that doesn't help either, back to where it was.
      if (steps && !jumped && level < lite) {
        jumped = true;
        useLevel(lite);
        wait = 600;
      } else {
        useLevel(prev);
        settled = true;
      }
    } else if (!steps) {
      before = 0;
    } else if (level < LADDER.length - 1) {
      before = mean;
      prev = level;
      useLevel(below(level, steps));
      wait = 600;                                   // new shaders build, the first frames stall
    } else {
      settled = true;                               // as low as it goes
    }
    frames = slow = slower = spent = 0;
    windowStart = now;
  }

  new ResizeObserver(frame).observe(host);
  useLevel(level);

  return {
    renderer, scene, camera,
    setCharacterHeight(h) { height = h; frame(); },
    setBottomFree(fn) { bottomFree = fn; frame(); },
    // { bg: 'room' | 'casino' | 'tents' } (see look.js)
    setLook,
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
      lens.render(scene, camera, camera.position.distanceTo(look) + 0.25, !!current);
    },
    // Builds the shaders for what the scene holds, before the loader
    // goes: browsers that can build them in the background do, the rest
    // (Firefox) stall here rather than in the first frames you see.
    // `hidden` is drawn from then on (kept out of the frames until its
    // shaders are built, so a frame doesn't wait for them).
    async warm(hidden) {
      if (renderer.extensions.has('KHR_parallel_shader_compile')) {
        await renderer.compileAsync(scene, camera).catch(() => {});   // the first frame builds them
      }
      hidden.visible = true;
      this.render();
    },
    get quality() { return { level, ...LADDER[level], settled }; },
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

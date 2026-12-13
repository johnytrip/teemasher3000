// The editor's backdrop: a small dim room after the mood photo
// (assets-src/room/reference.png). Green light through a window at the top
// left washes the walls; a teal leather bench, a little table with a
// typewriter, tiles on the right; a pool of magenta light on the floor where
// the character stands. Built from simple shapes and canvas textures; the
// photo itself lights the scene as its environment map (src/room/env.jpg,
// see scripts/room/build_env.py), so reflections carry its greens and pinks.
//
// Layout, in metres: the character stands at the origin facing +z, the
// camera is about 5.8 m out on +z with a narrow lens, so a portrait phone
// sees only about ±0.85 m of the back wall: the window, the end of the bench
// and the typewriter sit close behind the character to stay in frame.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import envUrl from './room/env.jpg';

const R = { left: -2.4, right: 2.4, back: -2.0, front: 9, ceiling: 2.55 };

// Light levels for the lobby (0) and the order review (1): in the review the
// white key comes up and the colours step back, so the print reads true.
const LEVELS = {
  key: [1.55, 2.9],
  rimG: [2.6, 1.6],
  rimP: [1.8, 1.0],
  pink: [12, 6],
  wash: [7, 4.5],
  hemi: [0.26, 0.5],
};

export function createRoom(renderer, { onEnv } = {}) {
  const group = new THREE.Group();
  group.name = 'room';
  const rand = rng(7);
  const W = R.right - R.left, D = R.front - R.back, H = R.ceiling;

  // ---------- surfaces ----------
  const plaster = canvasTexture(512, (g, s) => plasterPaint(g, s, rand));
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x75857b, map: plaster, roughness: 0.94 });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0x2c3430, map: plaster, roughness: 1 });
  const carpet = canvasTexture(256, (g, s) => carpetPaint(g, s, rand));
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x8e8689, map: carpet, roughness: 0.96 });

  const floor = slab(W, D, floorMat, 1.2);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, (R.back + R.front) / 2);
  group.add(floor);

  const back = slab(W, H, wallMat, 1.6);
  back.position.set(0, H / 2, R.back);
  group.add(back);
  const left = slab(D, H, wallMat, 1.6);
  left.rotation.y = Math.PI / 2;
  left.position.set(R.left, H / 2, (R.back + R.front) / 2);
  group.add(left);
  const right = slab(D, H, wallMat, 1.6);
  right.rotation.y = -Math.PI / 2;
  right.position.set(R.right, H / 2, (R.back + R.front) / 2);
  group.add(right);
  const ceiling = slab(W, D, ceilMat, 1.6);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, H, (R.back + R.front) / 2);
  group.add(ceiling);

  // Skirting along the back and side walls.
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x1c2621, roughness: 0.6 });
  group.add(box(W, 0.09, 0.02, skirtMat, 0, 0.045, R.back + 0.01));
  for (const x of [R.left + 0.01, R.right - 0.01]) {
    group.add(box(0.02, 0.09, D, skirtMat, x, 0.045, (R.back + R.front) / 2));
  }

  // Tiles: the right part of the back wall and along the right wall.
  const tiles = canvasTexture(512, (g, s) => tilePaint(g, s, rand));
  const tileMat = new THREE.MeshStandardMaterial({ color: 0x8fa397, map: tiles, roughness: 0.28, metalness: 0 });
  const tb = slab(R.right - 1.15, 1.85, tileMat, 0.6);
  tb.position.set((R.right + 1.15) / 2, 1.85 / 2, R.back + 0.012);
  group.add(tb);
  const tr = slab(2.6, 1.85, tileMat, 0.6);
  tr.rotation.y = -Math.PI / 2;
  tr.position.set(R.right - 0.012, 1.85 / 2, R.back + 1.3);
  group.add(tr);

  // ---------- the window, top left ----------
  const win = new THREE.Group();
  win.position.set(-0.68, 1.98, R.back);
  const paneMat = new THREE.MeshBasicMaterial({ color: 0xeafff2 });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.9), paneMat);
  pane.position.z = 0.004;
  win.add(pane);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x24362c, roughness: 0.7 });
  for (const [w, h, x, y] of [
    [0.7, 0.05, 0, 0.475], [0.7, 0.05, 0, -0.475], [0.05, 1.0, -0.325, 0], [0.05, 1.0, 0.325, 0],
    [0.6, 0.022, 0, 0.08], [0.022, 0.9, 0, 0],
  ]) win.add(box(w, h, 0.05, frameMat, x, y, 0.025));
  win.add(box(0.76, 0.045, 0.12, frameMat, 0, -0.51, 0.05));         // the sill
  // The glow round it: the photo's window blows out into the wall.
  const glowTex = glowTexture();
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 3.2),
    new THREE.MeshBasicMaterial({
      map: glowTex, color: 0x6bffb0, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }),
  );
  glow.position.z = 0.03;
  glow.renderOrder = 2;
  win.add(glow);
  group.add(win);

  // ---------- the ceiling light, a tube in a housing on two rods ----------
  const fixture = new THREE.Group();
  fixture.position.set(0.3, 2.2, -1.0);
  fixture.rotation.y = 0.12;
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x8fa497, roughness: 0.5, metalness: 0.3 });
  fixture.add(box(1.25, 0.07, 0.16, housingMat, 0, 0, 0));
  const tube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 1.15, 12),
    new THREE.MeshBasicMaterial({ color: 0xc8ffd9 }),
  );
  tube.rotation.z = Math.PI / 2;
  tube.position.y = -0.05;
  fixture.add(tube);
  for (const x of [-0.5, 0.5]) fixture.add(box(0.012, H - 2.2, 0.012, housingMat, x, (H - 2.2) / 2, 0));
  group.add(fixture);

  // ---------- the bench, left: dark teal leather ----------
  const leather = new THREE.MeshPhysicalMaterial({
    color: 0x0f4446, roughness: 0.34, clearcoat: 0.9, clearcoatRoughness: 0.22, sheen: 0.3, sheenColor: 0x2f8a80,
  });
  const plinth = new THREE.MeshStandardMaterial({ color: 0x0c1513, roughness: 0.8 });
  const bench = new THREE.Group();
  bench.position.set(-1.16, 0, -1.42);
  bench.add(box(1.3, 0.22, 0.5, plinth, 0, 0.11, 0));
  const seat = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.21, 0.58, 4, 0.06), leather);
  seat.position.y = 0.32;
  bench.add(seat);
  // A seam across the cushion, as in the photo.
  bench.add(box(0.012, 0.012, 0.56, plinth, -0.02, 0.425, 0));
  const backrest = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.44, 0.17, 4, 0.06), leather);
  backrest.position.set(0, 0.64, -0.3);
  backrest.rotation.x = -0.1;
  bench.add(backrest);
  group.add(bench);

  // ---------- the table and the typewriter, right ----------
  const table = new THREE.Group();
  table.position.set(0.7, 0, -1.12);
  table.rotation.y = -0.08;
  const wood = new THREE.MeshStandardMaterial({ color: 0xd8c4ae, roughness: 0.55 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0xcdb9a8, roughness: 0.4, metalness: 0.2 });
  table.add(box(0.64, 0.03, 0.46, wood, 0, 0.72, 0));
  const leg = new THREE.CylinderGeometry(0.011, 0.009, 0.71, 8);
  for (const [x, z] of [[-0.29, -0.2], [0.29, -0.2], [-0.29, 0.2], [0.29, 0.2]]) {
    const l = new THREE.Mesh(leg, legMat);
    l.position.set(x, 0.355, z);
    table.add(l);
  }
  table.add(typewriter());
  group.add(table);

  // Everything solid casts and takes shadow (the walls and floor take it).
  // The photo's light (the environment map) only shows in glossy things:
  // on matte walls and carpet it would lift the darks to a flat grey.
  const glossy = new Set([leather, tileMat]);
  group.traverse((o) => {
    if (!o.isMesh || o.material.blending === THREE.AdditiveBlending || o.material.isMeshBasicMaterial) return;
    if (!glossy.has(o.material)) o.material.envMapIntensity = 0.12;
    o.receiveShadow = true;
    o.castShadow = o !== floor && o !== back && o !== left && o !== right && o !== ceiling && o !== tb && o !== tr;
  });

  // ---------- light ----------
  // Ambient: green from above, magenta bounce from the floor.
  const hemi = new THREE.HemisphereLight(0x2f9a66, 0x7a1048, LEVELS.hemi[0]);
  group.add(hemi);

  // The window's light, washing the back wall and the character's back.
  const wash = new THREE.PointLight(0x3dff8e, LEVELS.wash[0], 0, 2);
  wash.position.set(-0.6, 1.8, R.back + 0.6);
  group.add(wash);

  // The magenta pool: from high up and a little behind, so it lights the
  // floor in front of the feet, throws the character's shadow forward
  // across it, and stays off the print (it only touches heads and shoulders).
  // No falloff, so the pool is even and the hat doesn't blow out.
  const pink = new THREE.SpotLight(0xff2a7c, LEVELS.pink[0], 0, 0.3, 0.75, 0);
  pink.position.set(0.15, 5.6, -1.2);
  pink.target.position.set(0, 0, 0.85);
  pink.castShadow = true;
  pink.shadow.mapSize.set(1024, 1024);
  pink.shadow.bias = -0.0006;
  pink.shadow.normalBias = 0.02;
  pink.shadow.radius = 4;
  pink.shadow.camera.near = 2;
  pink.shadow.camera.far = 9;
  group.add(pink, pink.target);

  // The character's own light: spots aimed at it alone, so the room around
  // stays dark (the stage's directional lights would flood the floor and
  // walls; it switches them off in the room). No falloff: like the stage's.
  const aim = new THREE.Vector3(0, 0.95, 0);
  const spot = (color, level, [x, y, z], angle, penumbra = 0.6) => {
    const l = new THREE.SpotLight(color, level[0], 0, angle, penumbra, 0);
    l.position.set(x, y, z);
    l.target.position.copy(aim);
    group.add(l, l.target);
    return l;
  };
  const key = spot(0xffffff, LEVELS.key, [-2.6, 6.8, 5.2], 0.16, 0.4);    // white, front left
  const rimG = spot(0x4dffb8, LEVELS.rimG, [3.4, 4.0, -4.6], 0.2);        // green, behind right
  const rimP = spot(0xff3d8a, LEVELS.rimP, [-3.6, 3.4, -4.0], 0.2);       // magenta, behind left

  const fog = new THREE.Fog(0x040c08, 6.6, 15);
  const background = new THREE.Color(0x050b08);

  // The photo, as light: loaded after the room, so it never holds up the start.
  let env = null;
  new THREE.TextureLoader().load(envUrl, (t) => {
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    env = pmrem.fromEquirectangular(t).texture;
    pmrem.dispose();
    t.dispose();
    onEnv?.(env);
  });

  return {
    group, fog, background,
    get env() { return env; },
    // 0 = lobby light, 1 = review light (or anything between, mid-move).
    setLevel(k) {
      key.intensity = mix(LEVELS.key, k);
      rimG.intensity = mix(LEVELS.rimG, k);
      rimP.intensity = mix(LEVELS.rimP, k);
      pink.intensity = mix(LEVELS.pink, k);
      wash.intensity = mix(LEVELS.wash, k);
      hemi.intensity = mix(LEVELS.hemi, k);
    },
  };

  function typewriter() {
    const t = new THREE.Group();
    t.position.set(-0.02, 0.735, 0.02);
    const shell = new THREE.MeshStandardMaterial({ color: 0x9aa79d, roughness: 0.42, metalness: 0.25 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1d2522, roughness: 0.5, metalness: 0.2 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x111513, roughness: 0.7 });
    t.add(box(0.44, 0.07, 0.34, shell, 0, 0.035, 0));                 // the body
    const deck = box(0.42, 0.03, 0.18, dark, 0, 0.075, 0.07);          // keyboard deck, sloping
    deck.rotation.x = 0.22;
    t.add(deck);
    t.add(box(0.44, 0.1, 0.12, shell, 0, 0.1, -0.11));                 // the back hump
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 16), rubber);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(0, 0.17, -0.12);
    t.add(roller);
    for (const x of [-0.26, 0.26]) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 12), dark);
      knob.rotation.z = Math.PI / 2;
      knob.position.set(x, 0.17, -0.12);
      t.add(knob);
    }
    // A sheet of paper standing out of the roller.
    const paper = new THREE.Mesh(
      new THREE.PlaneGeometry(0.21, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xb9b7ad, roughness: 0.9, side: THREE.DoubleSide }),
    );
    paper.position.set(0, 0.28, -0.15);
    paper.rotation.x = -0.18;
    t.add(paper);
    // Keys: four staggered rows on the deck.
    const keyGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.014, 10);
    const keyMat = new THREE.MeshStandardMaterial({ color: 0xe8e6dc, roughness: 0.4 });
    const rows = [11, 11, 10, 9];
    const keys = new THREE.InstancedMesh(keyGeo, keyMat, rows.reduce((a, b) => a + b, 0));
    const m = new THREE.Matrix4();
    let i = 0;
    rows.forEach((n, r) => {
      for (let k = 0; k < n; k++) {
        const x = (k - (n - 1) / 2) * 0.034 + r * 0.008;
        const z = 0.13 - r * 0.033;
        m.makeTranslation(x, 0.07 + (0.13 - z) * 0.23 + 0.016, z);
        keys.setMatrixAt(i++, m);
      }
    });
    t.add(keys);
    const bar = box(0.2, 0.012, 0.03, keyMat, 0, 0.085, 0.165);       // the space bar
    t.add(bar);
    return t;
  }
}

const mix = ([a, b], k) => a + (b - a) * k;

// A plane whose texture repeats every `tile` metres.
function slab(w, h, mat, tile) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile);
  return new THREE.Mesh(g, mat);
}

function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

// ---------- canvas textures (seeded, so the room looks the same each visit) ----------

function canvasTexture(size, paint) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// Old plaster: mottled, with stains and a few runs, tiling seamlessly.
function plasterPaint(g, s, rand) {
  g.fillStyle = '#c9c9c4';
  g.fillRect(0, 0, s, s);
  const wrap = (fn) => { for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) fn(dx, dy); };
  for (let i = 0; i < 140; i++) {
    const x = rand() * s, y = rand() * s, r = 12 + rand() * 90;
    const dark = rand() < 0.62;
    const a = 0.02 + rand() * 0.045;
    wrap((dx, dy) => {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      gr.addColorStop(0, dark ? `rgba(40,44,38,${a})` : `rgba(255,255,250,${a})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
    });
  }
  for (let i = 0; i < 18; i++) {                      // runs
    const x = rand() * s, y = rand() * s, len = 40 + rand() * 160;
    const gr = g.createLinearGradient(0, y, 0, y + len);
    gr.addColorStop(0, 'rgba(50,56,46,.10)');
    gr.addColorStop(1, 'rgba(50,56,46,0)');
    g.fillStyle = gr;
    wrap((dx, dy) => g.fillRect(x + dx, y + dy, 1.5 + rand() * 2.5, len));
  }
  grain(g, s, rand, 14);
}

function carpetPaint(g, s, rand) {
  g.fillStyle = '#c8c4c6';
  g.fillRect(0, 0, s, s);
  grain(g, s, rand, 34);
}

// Square tiles, each a little different, in dark grout.
function tilePaint(g, s, rand) {
  const n = 4, t = s / n;
  g.fillStyle = '#2b3530';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const v = 200 + Math.floor(rand() * 40);
      g.fillStyle = `rgb(${v - 12},${v},${v - 6})`;
      g.fillRect(i * t + 4, j * t + 4, t - 8, t - 8);
      const gr = g.createLinearGradient(i * t, j * t, i * t + t, j * t + t);
      gr.addColorStop(0, 'rgba(255,255,255,.18)');
      gr.addColorStop(1, 'rgba(0,0,0,.12)');
      g.fillStyle = gr;
      g.fillRect(i * t + 4, j * t + 4, t - 8, t - 8);
    }
  }
  grain(g, s, rand, 10);
}

function grain(g, s, rand, amount) {
  const img = g.getImageData(0, 0, s, s);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.18, 'rgba(255,255,255,.55)');
  r.addColorStop(0.45, 'rgba(255,255,255,.16)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

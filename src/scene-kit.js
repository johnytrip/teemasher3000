// What the 3D scenes (room.js, casino.js, tents.js) build with: simple
// shapes, seeded canvas textures, strings of light bulbs, a dot font for
// bulb and neon signs, and a light probe taken from the scene itself.
//
// Every scene is { group, fog, background, env, envIntensity, setLevel(k),
// update(now) }: setLevel blends its lights between the lobby (0) and the
// order review (1), where the print must read true; update animates what
// moves. envIntensity is how much its light probe lights the character (a
// probe full of bright bulbs lifts a black tee to grey).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const mix = ([a, b], k) => a + (b - a) * k;

// A plane whose texture repeats every `tile` metres.
export function slab(w, h, mat, tile) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile);
  return new THREE.Mesh(g, mat);
}

export function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

export function canvasTexture(size, paint) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  // read back by grain(): a canvas kept off the GPU reads back without a stall
  paint(c.getContext('2d', { willReadFrequently: true }), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export function grain(g, s, rand, amount) {
  const img = g.getImageData(0, 0, s, s);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}

// A soft white disc, fading out: glows and smoke. One for every use.
let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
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
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

// Fewer draw calls: the meshes of a built scene that share a material and
// never move are joined into one mesh per material (their shapes copied
// into the group's space). Meshes in `keep` (animated ones) stay apart.
export function mergeStatic(group, keep = new Set()) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map();
  group.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || keep.has(o) || !o.geometry.index) return;
    let anc = o.parent, moving = false;
    for (; anc && anc !== group; anc = anc.parent) if (keep.has(anc)) moving = true;
    if (moving) return;
    const key = o.material;
    const sig = Object.keys(o.geometry.attributes).sort().join();
    const k = byMat.get(key) || byMat.set(key, new Map()).get(key);
    (k.get(sig) || k.set(sig, []).get(sig)).push(o);
  });
  const m = new THREE.Matrix4();
  for (const [mat, sigs] of byMat) {
    for (const list of sigs.values()) {
      if (list.length < 2) continue;
      const geos = list.map((o) => o.geometry.clone().applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)));
      const merged = new THREE.Mesh(mergeGeometries(geos), mat);
      merged.castShadow = list[0].castShadow;
      merged.receiveShadow = list[0].receiveShadow;
      for (const o of list) o.removeFromParent();
      for (const g of geos) g.dispose();
      group.add(merged);
    }
  }
}

export function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A texture painted once on a canvas of w x h pixels, not repeating.
export function paintedTexture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d', { willReadFrequently: true }), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------- light bulbs ----------

// A soft dot with a hot white middle: a lit bulb and its glow.
let bulbTex = null;
function bulbTexture() {
  if (bulbTex) return bulbTex;
  bulbTex = paintedTexture(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.16, 'rgba(255,255,255,1)');
    r.addColorStop(0.3, 'rgba(255,255,255,.45)');
    r.addColorStop(0.6, 'rgba(255,255,255,.1)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  });
  return bulbTex;
}

// Bulbs at the given points, each in its own colour, drawn as glowing dots
// that keep their size in metres (`size`). They are brighter than white
// (`glow`: the scene is drawn in high range, see lens.js), so a bulb
// behind the focus still shines once the lens has softened it. Returns
// { points, set(i, k) }: set dims bulb i to k (0 = off, 1 = full); call
// commit() after a round of sets.
export function bulbs(positions, colors, size = 0.12, glow = 3) {
  const n = positions.length;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), base = new Float32Array(n * 3);
  const c = new THREE.Color();
  positions.forEach((p, i) => {
    pos.set([p.x, p.y, p.z], i * 3);
    c.set(colors[i % colors.length]);
    base.set([c.r, c.g, c.b], i * 3);
  });
  col.set(base);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    size, map: bulbTexture(), vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false, color: new THREE.Color().setScalar(glow),
  }));
  points.frustumCulled = false;
  return {
    points,
    count: n,
    set(i, k) {
      col[i * 3] = base[i * 3] * k;
      col[i * 3 + 1] = base[i * 3 + 1] * k;
      col[i * 3 + 2] = base[i * 3 + 2] * k;
    },
    commit() { geo.attributes.color.needsUpdate = true; },
  };
}

// n points along a hanging string from a to b, sagging `sag` metres in the
// middle.
export function garland(a, b, n, sag) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    p.y -= sag * 4 * t * (1 - t);
    out.push(p);
  }
  return out;
}

// ---------- a dot font, 5 x 7, for bulb signs and neon ----------

const GLYPHS = {
  A: '.###.#...##...#######...##...##...#',
  C: '.###.#...##....#....#....#...#.###.',
  E: '######....#....####.#....#....#####',
  I: '.###...#....#....#....#....#...###.',
  K: '#...##..#.#.#..##...#.#..#..#.#...#',
  L: '#....#....#....#....#....#....#####',
  N: '#...###..##.#.##..###...##...##...#',
  O: '.###.#...##...##...##...##...#.###.',
  T: '#####..#....#....#....#....#....#..',
  U: '#...##...##...##...##...##...#.###.',
  Y: '#...##...#.#.#...#....#....#....#..',
  7: '#####....#...#...#...#....#....#...',
  ' ': '.'.repeat(35),
};

// The lit dots of `text`, as [column, row] (row 0 at the top), and its size
// in dots. Letters are 5 x 7 with a gap of 1, side by side, or stacked
// (a blade sign) when `down`.
export function dotText(text, down = false) {
  const dots = [];
  const n = text.length;
  [...text.toUpperCase()].forEach((ch, k) => {
    const g = GLYPHS[ch] || GLYPHS[' '];
    for (let i = 0; i < 35; i++) {
      if (g[i] !== '#') continue;
      const x = i % 5, y = Math.floor(i / 5);
      dots.push(down ? [x, k * 8 + y] : [k * 6 + x, y]);
    }
  });
  return down ? { dots, cols: 5, rows: n * 8 - 1 } : { dots, cols: n * 6 - 1, rows: 7 };
}

// Neon tubes along the dots of a dotText: each dot joined to its lit
// neighbours, in `color` with a glow round it. A plane `w` metres wide to
// hang on a wall; it adds its light to what is behind it.
export function neon({ dots, cols, rows }, color, w) {
  const cell = 32, pad = cell;
  const lit = new Set(dots.map(([x, y]) => `${x},${y}`));
  const has = (x, y) => lit.has(`${x},${y}`);
  const tex = paintedTexture(cols * cell + pad * 2, rows * cell + pad * 2, (g) => {
    const at = (v) => pad + (v + 0.5) * cell;
    const tubes = () => {
      g.beginPath();
      for (const [x, y] of dots) {
        g.moveTo(at(x), at(y));
        g.lineTo(at(x) + 0.01, at(y));          // a lone dot still shows
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
          if (!has(x + dx, y + dy)) continue;
          // a diagonal only where no straight path joins the two
          if (dx && dy && (has(x + dx, y) || has(x, y + dy))) continue;
          g.moveTo(at(x), at(y));
          g.lineTo(at(x + dx), at(y + dy));
        }
      }
      g.stroke();
    };
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = color;
    g.shadowColor = color;
    g.lineWidth = cell * 0.42;
    g.shadowBlur = cell * 0.9;
    tubes();
    tubes();
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(255,255,255,.75)';
    g.lineWidth = cell * 0.14;
    tubes();
  });
  const h = (w * (rows * cell + pad * 2)) / (cols * cell + pad * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    color: new THREE.Color().setScalar(2),     // brighter than white, as the bulbs
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.userData.height = h;
  return mesh;
}

// ---------- the light probe ----------

// Reflections and soft light from the scene itself: once it is built, its
// surroundings are rendered from `at` (about chest height where the
// character stands) into an environment map. Done after the first frames,
// so it never holds up the start. The group is lent to a scene of its own
// for the shot, then given back.
export function probe(renderer, group, background, at, done) {
  setTimeout(() => {
    const parent = group.parent;
    const visible = group.visible;
    const shot = new THREE.Scene();
    shot.background = background;
    shot.add(group);
    group.visible = true;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(shot, 0.02, 0.1, 60, { size: 128, position: at }).texture;
    pmrem.dispose();
    group.visible = visible;
    parent?.add(group);
    done(env);
  }, 400);
}

// The casino: a corner of a gaming floor at night. Wine-red damask walls
// over dark wood, a busy patterned carpet, slot machines with chasing
// bulbs whose reels spin now and then, a high table with chip stacks and a
// pair of dice, and two neon signs: a blade reading LUCKY on the left and a
// big 7 on the right, either side of the character's head. All drawn here
// from simple shapes and canvas textures (nothing copied from a real
// casino or game).
//
// The same camera as the room (room.js): a portrait phone sees about
// ±0.85 m of the back wall, so the neon and the nearest machines sit close
// behind the character, beside his head and shoulders; a wide screen sees
// the rest of the row.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  box, bulbs, canvasTexture, dotText, grain, mix, neon, paintedTexture, probe, rng, slab,
} from './scene-kit.js';

const R = { left: -3.4, right: 3.4, back: -2.2, front: 9, ceiling: 3.0 };

// Lobby (0) and order review (1): in the review the white key comes up and
// the colours step back, so the print reads true.
const LEVELS = {
  key: [4.4, 2.9],       // bright on him in the lobby too, so the tee's colour shows
  rimR: [2.4, 1.3],
  rimG: [2.2, 1.2],
  pool: [7, 4],
  wash: [3.2, 2.4],
  hemi: [0.14, 0.4],
};

const BULB_COLOURS = ['#ffd36b', '#fff3cf', '#ff5a6e'];

export function createCasino(renderer, { onEnv } = {}) {
  const group = new THREE.Group();
  group.name = 'casino';
  const rand = rng(21);
  const W = R.right - R.left, D = R.front - R.back, H = R.ceiling;
  const midZ = (R.back + R.front) / 2;
  const anim = [];            // (now) => void, every frame

  // ---------- surfaces ----------
  const carpet = canvasTexture(512, (g, s) => carpetPaint(g, s, rand));
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x8a7478, map: carpet, roughness: 0.97 });
  const floor = slab(W, D, floorMat, 1.6);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, midZ);
  group.add(floor);

  const damask = canvasTexture(256, (g, s) => damaskPaint(g, s, rand));
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xc06a72, map: damask, roughness: 0.9 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3a1a12, roughness: 0.45 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.3, metalness: 0.9 });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0x1a0a0c, roughness: 1 });
  const DADO = 0.95;          // the wood panelling's height

  const walls = [];
  const wall = (w, x, z, ry) => {
    const paper = slab(w, H - DADO, wallMat, 0.9);
    paper.position.set(x, DADO + (H - DADO) / 2, z);
    paper.rotation.y = ry;
    const panel = slab(w, DADO, woodMat, 1);
    panel.position.set(x, DADO / 2, z);
    panel.rotation.y = ry;
    group.add(paper, panel);
    walls.push(paper, panel);
  };
  wall(W, 0, R.back, 0);
  wall(D, R.left, midZ, Math.PI / 2);
  wall(D, R.right, midZ, -Math.PI / 2);
  // The gold rail on top of the panelling, and a dark skirting.
  group.add(box(W, 0.04, 0.04, goldMat, 0, DADO, R.back + 0.02));
  group.add(box(W, 0.1, 0.025, woodMat, 0, 0.05, R.back + 0.012));
  for (const x of [R.left + 0.02, R.right - 0.02]) group.add(box(0.04, 0.04, D, goldMat, x, DADO, midZ));
  // Panel mouldings on the back wall: thin gold frames.
  for (let x = R.left + 0.45; x < R.right - 0.3; x += 0.9) {
    for (const [w, h, dx, dy] of [[0.6, 0.015, 0, 0.32], [0.6, 0.015, 0, -0.32], [0.015, 0.65, -0.3, 0], [0.015, 0.65, 0.3, 0]]) {
      group.add(box(w, h, 0.012, goldMat, x + dx, DADO / 2 + dy, R.back + 0.01));
    }
  }
  const ceiling = slab(W, D, ceilMat, 2);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, H, midZ);
  group.add(ceiling);

  // ---------- the neon: LUCKY down a blade on the left, a 7 on the right ----------
  const lucky = neonSign(dotText('LUCKY', true), '#ff3f8e', 0.22);
  lucky.position.set(-0.5, 1.62, R.back + 0.06);
  group.add(lucky);
  const seven = neonSign(dotText('7'), '#ffc23a', 0.42);
  seven.position.set(0.58, 1.9, R.back + 0.06);
  group.add(seven);

  // A neon sign on a dark backing board with a gold edge. It flickers now
  // and then, as old neon does.
  function neonSign(text, colour, w) {
    const sign = new THREE.Group();
    const tubes = neon(text, colour, w);
    const h = tubes.userData.height;
    const board = new THREE.MeshStandardMaterial({ color: 0x120608, roughness: 0.6 });
    sign.add(box(w * 0.9, h * 0.94, 0.04, board, 0, 0, -0.03));
    sign.add(box(w * 0.9 + 0.02, 0.012, 0.05, goldMat, 0, h * 0.47, -0.03));
    sign.add(box(w * 0.9 + 0.02, 0.012, 0.05, goldMat, 0, -h * 0.47, -0.03));
    tubes.position.z = 0.002;
    sign.add(tubes);
    const glow = new THREE.PointLight(new THREE.Color(colour), 1.2, 2.2, 2);
    glow.position.set(0, 0, 0.3);
    sign.add(glow);
    let next = 2000 + rand() * 6000, until = 0;
    anim.push((now) => {
      if (now > next) { until = now + 140 + rand() * 260; next = now + 4000 + rand() * 9000; }
      const k = now < until ? (Math.floor(now / 45) % 3 === 0 ? 0.25 : 1) : 1;
      tubes.material.color.setScalar(2 * k);
      glow.intensity = 1.2 * k;
    });
    return sign;
  }

  // ---------- slot machines ----------
  const reels = reelStrip();
  const machines = [
    [-1.02, -1.55, 0.42], [1.12, -1.75, -0.36],     // either side of him
    [-1.78, -1.8, 0.22], [1.9, -1.85, -0.2],        // and further along, for a wide screen
    [-2.55, -1.85, 0.12], [2.65, -1.9, -0.1],
  ].map(([x, z, ry], i) => {
    const m = slotMachine(reels, i);
    m.group.position.set(x, 0, z);
    m.group.rotation.y = ry;
    group.add(m.group);
    return m;
  });

  // ---------- the high table, right: green felt, chip stacks, dice ----------
  const table = new THREE.Group();
  table.position.set(0.9, 0, -0.95);
  const felt = new THREE.MeshStandardMaterial({ color: 0x0f5a3a, roughness: 0.95 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 40), felt);
  top.position.y = 0.97;
  table.add(top);
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.018, 8, 48), woodMat);
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = 0.985;
  table.add(rimRing);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 12), goldMat);
  stem.position.y = 0.475;
  table.add(stem);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.04, 24), goldMat);
  foot.position.y = 0.02;
  table.add(foot);
  const chipColours = ['#c8102e', '#111111', '#0b7a3e', '#1d4fb8', '#f2efe6'];
  [[-0.12, -0.06, 9], [-0.03, -0.13, 14], [0.07, -0.05, 6], [-0.1, 0.08, 11], [0.03, 0.06, 4]].forEach(([x, z, n], i) => {
    table.add(chipStack(chipColours[i % chipColours.length], n, x, 0.985, z));
  });
  const dice = diceMaterials();
  [[0.17, 0.1, 0.4], [0.22, 0.02, -0.5]].forEach(([x, z, r]) => {
    const d = new THREE.Mesh(new RoundedBoxGeometry(0.045, 0.045, 0.045, 2, 0.006), dice);
    d.position.set(x, 0.985 + 0.0225, z);
    d.rotation.y = r;
    table.add(d);
  });
  group.add(table);

  // Brass wall lamps along the back wall, for a wide screen.
  const lampAt = [];
  for (const x of [-2.15, -1.35, 1.45, 2.25]) {
    group.add(box(0.06, 0.12, 0.05, goldMat, x, 1.95, R.back + 0.03));
    lampAt.push(new THREE.Vector3(x, 2.04, R.back + 0.08));
  }
  const lamps = bulbs(lampAt, ['#ffcf8a'], 0.3);
  group.add(lamps.points);

  // Shadows and the light probe: glossy things show the room's reflection;
  // on matte walls and carpet it would only lift the darks.
  const glossy = new Set([goldMat, ...machines.map((m) => m.chrome)]);
  group.traverse((o) => {
    if (!o.isMesh || o.material.blending === THREE.AdditiveBlending || o.material.isMeshBasicMaterial) return;
    if (!glossy.has(o.material)) o.material.envMapIntensity = 0.15;
    o.receiveShadow = true;
    o.castShadow = o !== floor && o !== ceiling && !walls.includes(o);
  });

  // ---------- light ----------
  const hemi = new THREE.HemisphereLight(0xff9a80, 0x45000f, LEVELS.hemi[0]);
  group.add(hemi);
  // Warm light washing the back wall and the signs.
  const wash = new THREE.PointLight(0xff5a52, LEVELS.wash[0], 0, 2);
  wash.position.set(0, 2.5, R.back + 0.9);
  group.add(wash);
  // A gold pool on the carpet round his feet, from high up and a little
  // behind; it throws his shadow forward.
  const pool = new THREE.SpotLight(0xffc98a, LEVELS.pool[0], 0, 0.3, 0.75, 0);
  pool.position.set(0.15, 5.6, -1.2);
  pool.target.position.set(0, 0, 0.85);
  pool.castShadow = true;
  pool.shadow.mapSize.set(1024, 1024);
  pool.shadow.bias = -0.0006;
  pool.shadow.normalBias = 0.02;
  pool.shadow.radius = 4;
  pool.shadow.camera.near = 2;
  pool.shadow.camera.far = 9;
  group.add(pool, pool.target);
  // His own light: aimed at him alone, so the room stays dark.
  const aim = new THREE.Vector3(0, 0.95, 0);
  const spot = (color, level, [x, y, z], angle, penumbra = 0.6) => {
    const l = new THREE.SpotLight(color, level[0], 0, angle, penumbra, 0);
    l.position.set(x, y, z);
    l.target.position.copy(aim);
    group.add(l, l.target);
    return l;
  };
  const key = spot(0xffffff, LEVELS.key, [-2.6, 6.8, 5.2], 0.16, 0.4);
  const rimR = spot(0xff2f4f, LEVELS.rimR, [-3.6, 3.4, -4.0], 0.2);      // cherry red, behind left
  const rimG = spot(0xffc04a, LEVELS.rimG, [3.4, 4.0, -4.6], 0.2);       // gold, behind right

  const fog = new THREE.Fog(0x0d0306, 6.6, 15);
  const background = new THREE.Color(0x0a0205);

  let env = null;
  probe(renderer, group, background, new THREE.Vector3(0, 1.3, 0.6), (e) => { env = e; onEnv?.(env); });

  return {
    group, fog, background, envIntensity: 0.12,
    get env() { return env; },
    setLevel(k) {
      key.intensity = mix(LEVELS.key, k);
      rimR.intensity = mix(LEVELS.rimR, k);
      rimG.intensity = mix(LEVELS.rimG, k);
      pool.intensity = mix(LEVELS.pool, k);
      wash.intensity = mix(LEVELS.wash, k);
      hemi.intensity = mix(LEVELS.hemi, k);
    },
    update(now) {
      for (const f of anim) f(now);
    },
  };

  // One slot machine, about 0.62 m wide and 1.7 m tall, facing +z: a red
  // cabinet with chrome trim, three reels behind a gold bezel, a deck of
  // lit buttons, a coin tray, a lever on its right, and a topper with three
  // 7s framed in chasing bulbs. Every so often it spins, the reels stopping
  // one after another; on three of a kind its bulbs flash.
  function slotMachine(strip, seed) {
    const g = new THREE.Group();
    const r = rng(100 + seed);
    const body = new THREE.MeshStandardMaterial({ color: 0x8c0f22, roughness: 0.35, metalness: 0.45 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xdadde6, roughness: 0.18, metalness: 1 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x14080a, roughness: 0.5 });
    const Wd = 0.62;
    const lower = new THREE.Mesh(new RoundedBoxGeometry(Wd, 0.78, 0.52, 3, 0.03), body);
    lower.position.set(0, 0.39, 0);
    const upper = new THREE.Mesh(new RoundedBoxGeometry(Wd, 0.6, 0.4, 3, 0.03), body);
    upper.position.set(0, 1.08, -0.05);
    g.add(lower, upper);
    // chrome up the front corners and round the waist
    for (const x of [-Wd / 2 + 0.01, Wd / 2 - 0.01]) g.add(box(0.025, 0.72, 0.025, chrome, x, 0.39, 0.25));
    g.add(box(Wd + 0.02, 0.03, 0.54, chrome, 0, 0.78, 0));
    // the button deck, sloping up towards the reels
    const deck = box(Wd - 0.04, 0.05, 0.2, dark, 0, 0.82, 0.16);
    deck.rotation.x = -0.35;
    g.add(deck);
    const btnColours = [0xff3040, 0xffd040, 0x40ff80, 0xffffff];
    btnColours.forEach((c, i) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 12), new THREE.MeshBasicMaterial({ color: c }));
      b.position.set(-0.18 + i * 0.12, 0.855, 0.18);
      b.rotation.x = -0.35;
      g.add(b);
    });
    // the coin tray
    g.add(box(0.34, 0.08, 0.12, chrome, 0, 0.22, 0.29));
    g.add(box(0.3, 0.06, 0.1, dark, 0, 0.24, 0.3));
    // the reels: three windows onto one strip of symbols, each turned on its own
    // A reel's place is counted in symbols: at a whole number, that symbol
    // sits on the pay line. Spinning counts down, so the symbols run down.
    const { n, show } = strip;
    const showAt = (s) => { s.t.offset.y = (((1 - (s.at + 0.5) / n - show / (2 * n)) % 1) + 1) % 1; };
    const reelsAt = [];
    for (let k = 0; k < 3; k++) {
      const t = strip.texture.clone();
      t.repeat.set(1, show / n);
      const reel = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.25), new THREE.MeshBasicMaterial({ map: t, color: 0xd8d2c4 }));
      reel.position.set((k - 1) * 0.145, 1.1, 0.152);
      g.add(reel);
      const s = { t, at: Math.floor(r() * n), from: 0, to: 0, start: 0, stop: 0 };
      showAt(s);
      reelsAt.push(s);
    }
    // a shade over the reels, dark at the top and bottom, so they look round
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.25), new THREE.MeshBasicMaterial({
      map: strip.shade, transparent: true, depthWrite: false,
    }));
    shade.position.set(0, 1.1, 0.154);
    g.add(shade);
    // the gold bezel round them, and the pay line
    for (const [w, h, x, y] of [[0.5, 0.03, 0, 1.24], [0.5, 0.03, 0, 0.96], [0.03, 0.31, -0.235, 1.1], [0.03, 0.31, 0.235, 1.1]]) {
      g.add(box(w, h, 0.02, goldMat, x, y, 0.158));
    }
    g.add(box(0.44, 0.004, 0.004, new THREE.MeshBasicMaterial({ color: 0xff2040 }), 0, 1.1, 0.16));
    // the lever, on the right
    const lever = new THREE.Group();
    lever.position.set(Wd / 2 + 0.03, 0.95, 0.02);
    lever.add(box(0.04, 0.12, 0.08, chrome, 0, 0, 0));
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 10), chrome);
    rod.position.set(0.035, 0.2, 0);
    lever.add(rod);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), new THREE.MeshStandardMaterial({ color: 0xd0102a, roughness: 0.25 }));
    knob.position.set(0.035, 0.43, 0);
    lever.add(knob);
    g.add(lever);
    // the topper: a lit sign with bulbs round its face
    const topper = new THREE.Mesh(new RoundedBoxGeometry(Wd, 0.32, 0.3, 3, 0.03), body);
    topper.position.set(0, 1.56, -0.06);
    g.add(topper);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(Wd - 0.08, 0.24), new THREE.MeshBasicMaterial({ map: strip.topper, color: 0xcfc6c0 }));
    face.position.set(0, 1.56, 0.092);
    g.add(face);
    const ring = [];
    const fw = Wd - 0.04, fh = 0.28, step = 0.045;
    for (let x = -fw / 2; x <= fw / 2 + 1e-6; x += step) ring.push([x, fh / 2], [x, -fh / 2]);
    for (let y = -fh / 2 + step; y < fh / 2 - 1e-6; y += step) ring.push([-fw / 2, y], [fw / 2, y]);
    // in order round the frame, so the chase runs round it
    ring.sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
    const lights = bulbs(ring.map(([x, y]) => new THREE.Vector3(x, 1.56 + y, 0.1)), BULB_COLOURS, 0.07, 2.5);
    g.add(lights.points);

    let next = 1500 + r() * 6000, win = 0;
    anim.push((now) => {
      // a spin: the reels run, and stop one after another
      if (now > next) {
        next = now + 7000 + r() * 9000;
        const lucky = r() < 0.2;
        const same = Math.floor(r() * n);
        reelsAt.forEach((s, k) => {
          const land = lucky ? same : Math.floor(r() * n);
          // a few whole turns, then on down to the symbol it lands on
          const base = s.at - (3 + k) * n;
          s.from = s.at;
          s.to = base - ((((base - land) % n) + n) % n);
          s.start = now;
          s.stop = now + 1100 + k * 420;
        });
        if (lucky) win = now + 1100 + 2 * 420;
      }
      for (const s of reelsAt) {
        if (!s.stop) continue;
        const t = Math.min(1, (now - s.start) / (s.stop - s.start));
        s.at = s.from + (s.to - s.from) * (1 - (1 - t) ** 3);   // fast, then easing to a stop
        if (t >= 1) { s.stop = 0; s.at = s.to; }
        showAt(s);
      }
      // the bulbs: a chase round the frame, quicker while it spins,
      // all flashing for a while after three of a kind
      const spinning = reelsAt.some((s) => s.stop);
      const flashing = win && now > win && now < win + 3000;
      const beat = Math.floor(now / (spinning ? 70 : 160));
      for (let i = 0; i < lights.count; i++) {
        lights.set(i, flashing ? (beat % 2 ? 1 : 0.15) : ((i + beat) % 3 === 0 ? 1 : 0.28));
      }
      lights.commit();
    });
    return { group: g, chrome };
  }
}

// ---------- textures ----------

// The reels' strip: cherry, bell, 7, BAR, lemon, star, each in a cream
// cell, top to bottom; three show at a time. Also the shade that rounds the
// reels, and the topper's face.
function reelStrip() {
  const n = 6, cell = 128;
  const texture = paintedTexture(cell, cell * n, (g) => {
    const symbols = [cherry, bell, seven, bar, lemon, star];
    symbols.forEach((draw, i) => {
      // canvas y runs down, texture v up: the first symbol at the top
      const y = i * cell;
      g.fillStyle = '#f6efdc';
      g.fillRect(0, y, cell, cell);
      g.fillStyle = 'rgba(0,0,0,.08)';
      g.fillRect(0, y + cell - 3, cell, 3);
      g.save();
      g.translate(cell / 2, y + cell / 2);
      draw(g);
      g.restore();
    });
  });
  texture.wrapT = THREE.RepeatWrapping;
  const shade = paintedTexture(8, 128, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(0,0,0,.85)');
    gr.addColorStop(0.3, 'rgba(0,0,0,0)');
    gr.addColorStop(0.7, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,.85)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 8, 128);
  });
  const topper = paintedTexture(512, 192, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#5b0a1a');
    gr.addColorStop(1, '#1e0207');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f2c25a';
    g.lineWidth = 10;
    g.strokeRect(10, 10, w - 20, h - 20);
    // rays behind the 7s
    g.save();
    g.translate(w / 2, h * 0.58);
    for (let i = 0; i < 18; i++) {
      g.rotate(Math.PI / 9);
      g.fillStyle = i % 2 ? 'rgba(255,200,90,.16)' : 'rgba(255,90,120,.1)';
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(300, -26);
      g.lineTo(300, 26);
      g.fill();
    }
    g.restore();
    g.font = '900 132px Impact, "Arial Black", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let k = 0; k < 3; k++) {
      const x = w / 2 + (k - 1) * 130;
      g.lineWidth = 14;
      g.strokeStyle = '#2a0006';
      g.strokeText('7', x, h * 0.56);
      g.fillStyle = '#ffcf4a';
      g.fillText('7', x, h * 0.56);
      g.fillStyle = '#e0142e';
      g.fillText('7', x - 4, h * 0.56 - 4);
    }
  });
  return { texture, n, show: 0.25 / 0.13, shade, topper };   // a reel window is 0.13 x 0.25 m
}

function cherry(g) {
  g.strokeStyle = '#2f7d2a';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(-18, 18); g.quadraticCurveTo(-8, -20, 14, -38);
  g.moveTo(20, 22); g.quadraticCurveTo(18, -10, 14, -38);
  g.stroke();
  g.fillStyle = '#3aa335';
  g.beginPath(); g.ellipse(26, -36, 16, 8, -0.4, 0, Math.PI * 2); g.fill();
  for (const [x, y] of [[-20, 26], [20, 30]]) {
    g.fillStyle = '#c8102e';
    g.beginPath(); g.arc(x, y, 20, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.beginPath(); g.arc(x - 7, y - 7, 5, 0, Math.PI * 2); g.fill();
  }
}

function bell(g) {
  g.fillStyle = '#f0b429';
  g.strokeStyle = '#7a4a05';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(-40, 28);
  g.quadraticCurveTo(-30, 18, -28, -6);
  g.quadraticCurveTo(-24, -40, 0, -42);
  g.quadraticCurveTo(24, -40, 28, -6);
  g.quadraticCurveTo(30, 18, 40, 28);
  g.closePath();
  g.fill(); g.stroke();
  g.beginPath(); g.arc(0, 32, 9, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.45)';
  g.fillRect(-18, -28, 7, 40);
}

function seven(g) {
  g.font = '900 104px Impact, "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 10;
  g.strokeStyle = '#3a0008';
  g.strokeText('7', 0, 4);
  g.fillStyle = '#d4102a';
  g.fillText('7', 0, 4);
}

function bar(g) {
  g.fillStyle = '#151515';
  g.beginPath(); g.roundRect(-48, -22, 96, 44, 8); g.fill();
  g.font = '900 30px Impact, "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#f6efdc';
  g.fillText('BAR', 0, 2);
}

function lemon(g) {
  g.fillStyle = '#ffd92e';
  g.strokeStyle = '#9a7a00';
  g.lineWidth = 4;
  g.beginPath();
  g.ellipse(0, 0, 42, 30, 0, 0, Math.PI * 2);
  g.fill(); g.stroke();
  g.fillStyle = '#ffd92e';
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(s * 38, -8); g.lineTo(s * 52, 0); g.lineTo(s * 38, 8); g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,.5)';
  g.beginPath(); g.ellipse(-12, -12, 12, 5, -0.3, 0, Math.PI * 2); g.fill();
}

function star(g) {
  g.fillStyle = '#ffcc33';
  g.strokeStyle = '#8a5a00';
  g.lineWidth = 4;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 20 : 46, a = -Math.PI / 2 + (i * Math.PI) / 5;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fill(); g.stroke();
}

// A stack of n chips, its edge striped white like real chips.
function chipStack(colour, n, x, y, z) {
  const h = n * 0.0045;
  const side = paintedTexture(256, 16 * n, (g, w, hh) => {
    g.fillStyle = colour;
    g.fillRect(0, 0, w, hh);
    for (let i = 0; i < n; i++) {
      const off = (i * 37) % 32;
      g.fillStyle = colour === '#f2efe6' ? '#1d4fb8' : '#f6f2ea';
      for (let k = 0; k < 6; k++) g.fillRect(off + k * 43, i * 16 + 3, 14, 10);
      g.fillStyle = 'rgba(0,0,0,.35)';
      g.fillRect(0, i * 16 + 15, w, 1);
    }
  });
  const topTex = paintedTexture(64, 64, (g) => {
    g.fillStyle = colour;
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = colour === '#f2efe6' ? '#1d4fb8' : '#f6f2ea';
    g.lineWidth = 3;
    g.setLineDash([6, 6]);
    g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    g.beginPath(); g.arc(32, 32, 15, 0, Math.PI * 2); g.stroke();
  });
  const sideMat = new THREE.MeshStandardMaterial({ map: side, roughness: 0.5 });
  const capMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.5 });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, h, 24), [sideMat, capMat, capMat]);
  m.position.set(x, y + h / 2, z);
  return m;
}

// The six faces of a die, as materials for a box.
function diceMaterials() {
  const spots = {
    1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  };
  // a box's faces: +x, -x, +y, -y, +z, -z; opposite faces add up to 7
  return [3, 4, 1, 6, 2, 5].map((n) => new THREE.MeshStandardMaterial({
    roughness: 0.3,
    map: paintedTexture(64, 64, (g) => {
      g.fillStyle = '#f4f1ea';
      g.fillRect(0, 0, 64, 64);
      g.fillStyle = n === 1 ? '#c8102e' : '#141414';
      for (const [x, y] of spots[n]) { g.beginPath(); g.arc(32 + x * 17, 32 + y * 17, 6.5, 0, Math.PI * 2); g.fill(); }
    }),
  }));
}

// A casino carpet: wine red, with a lattice of teal diamonds, gold stars
// where they meet, and small rosettes in between. Busy on purpose.
function carpetPaint(g, s, rand) {
  g.fillStyle = '#5e0d1d';
  g.fillRect(0, 0, s, s);
  const n = 4, c = s / n;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      const x = i * c, y = j * c;
      // a diamond in each cell's middle
      g.fillStyle = '#123f4a';
      g.beginPath();
      g.moveTo(x + c / 2, y + 8); g.lineTo(x + c - 8, y + c / 2); g.lineTo(x + c / 2, y + c - 8); g.lineTo(x + 8, y + c / 2);
      g.closePath(); g.fill();
      g.strokeStyle = '#c48a2c';
      g.lineWidth = 3;
      g.stroke();
      // a rosette in it
      g.fillStyle = '#8a1830';
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        g.beginPath(); g.arc(x + c / 2 + Math.cos(a) * 12, y + c / 2 + Math.sin(a) * 12, 8, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#e0a63a';
      g.beginPath(); g.arc(x + c / 2, y + c / 2, 6, 0, Math.PI * 2); g.fill();
      // a four-point star where the cells meet
      g.fillStyle = '#d9a441';
      g.beginPath();
      for (let k = 0; k < 8; k++) {
        const r = k % 2 ? 5 : 16, a = (k * Math.PI) / 4;
        g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      g.closePath(); g.fill();
    }
  }
  grain(g, s, rand, 30);
}

// Damask: a repeating medallion, a little lighter than the wine-red paper.
function damaskPaint(g, s, rand) {
  g.fillStyle = '#4a0f18';
  g.fillRect(0, 0, s, s);
  const motif = (x, y) => {
    g.fillStyle = 'rgba(255,170,150,.13)';
    g.beginPath(); g.ellipse(x, y, 22, 40, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(74,15,24,1)';
    g.beginPath(); g.ellipse(x, y, 12, 26, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,170,150,.13)';
    for (const sy of [-1, 1]) {
      g.beginPath(); g.moveTo(x, y + sy * 40); g.quadraticCurveTo(x + 30, y + sy * 56, x, y + sy * 70);
      g.quadraticCurveTo(x - 30, y + sy * 56, x, y + sy * 40); g.fill();
    }
    g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill();
  };
  const h = s / 2;
  for (const [x, y] of [[h / 2, h / 2], [h / 2 + h, h / 2 + h], [h / 2 + h, h / 2 - h], [h / 2 - h, h / 2 + h], [h / 2, h / 2 + s], [h / 2 + s, h / 2], [h / 2 + h, h / 2 + h - s]]) motif(x, y);
  grain(g, s, rand, 12);
}

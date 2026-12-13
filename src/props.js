// What the character holds: a cigarette in his right hand (a glowing tip and
// a thin wisp of smoke) and an old suitcase in his left, light-brown leather
// with straps, brass fittings, worn corners and the gonzo logo printed on
// both sides in dark brown. (The model's own props were broken shapes and a
// plain dark case: scripts/optimize-model.mjs takes them out.)
//
// Each prop is placed from the hand's finger joints in the idle pose, then
// hung on the hand's bone, so it follows the hand as the old ones did.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import logoUrl from './props/gonzo-logo.png';

const v = () => new THREE.Vector3();
const TURN = 0.5;   // radians the suitcase turns towards the front

export function addProps(character, scene) {
  const { model } = character;
  model.updateMatrixWorld(true);
  const at = (name) => model.getObjectByName(name).getWorldPosition(v());
  const avg = (...names) => names.reduce((s, n) => s.add(at(n)), v()).divideScalar(names.length);

  const suitcase = makeSuitcase();
  {
    // The handle runs through the curled fingers, across the knuckles; the
    // case turns a little towards the front, so the logo shows.
    const knuckles = avg('index_01_l', 'middle_01_l', 'ring_01_l', 'pinky_01_l');
    const tips = avg('index_03_l', 'middle_03_l', 'ring_03_l', 'pinky_03_l');
    const grip = knuckles.clone().lerp(tips, 0.55);
    const up = new THREE.Vector3(0, 1, 0);
    const across = at('pinky_01_l').sub(at('index_01_l')).setY(0).normalize()
      .applyAxisAngle(up, -TURN * Math.sign(grip.x));
    const side = v().crossVectors(across, up).normalize();
    suitcase.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, up, side));
    suitcase.position.copy(grip).addScaledVector(up, -suitcase.userData.hang);
    // Clear of the leg: out from the body's middle.
    suitcase.position.x += Math.sign(grip.x) * 0.03;
    model.getObjectByName('hand_l').attach(suitcase);
  }

  const cigarette = makeCigarette();
  {
    // Between the index and middle fingers, pointing forward and down out
    // of the hanging fist (and a little away from the body).
    const hold = avg('index_02_r', 'middle_02_r');
    const axis = new THREE.Vector3(Math.sign(hold.x) * 0.2, -0.5, 0.85).normalize();
    cigarette.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    cigarette.position.copy(hold).addScaledVector(axis, -cigarette.userData.held);
    model.getObjectByName('hand_r').attach(cigarette);
  }

  const smoke = makeSmoke(scene);
  const tip = v();
  let t = 0;
  let puff = 0;              // a deliberate drag (before he speaks), fading
  return {
    suitcase, cigarette,
    puff() { puff = 1; },
    update(dt) {
      t += dt;
      puff = Math.max(0, puff - dt / 1.8);
      // The ember breathes, now and then a drag; a deliberate one glows
      // hard and sends up thicker smoke.
      const drag = Math.max(0, Math.sin(t * 0.9) - 0.75) * 4 + 1.6 * Math.sin(Math.PI * Math.min(1, puff * 1.25));
      const glow = 0.75 + 0.15 * Math.sin(t * 7.3) * Math.sin(t * 3.1) + drag;
      cigarette.userData.ember.color.setRGB(2.4 * glow, 0.55 * glow, 0.12 * glow);
      cigarette.userData.halo.material.opacity = 0.35 + 0.25 * glow;
      cigarette.userData.halo.scale.setScalar(0.035 + 0.012 * glow);
      cigarette.userData.tip.getWorldPosition(tip);
      smoke.update(dt, tip, 1 + 1.8 * puff);
    },
    set visible(on) { suitcase.visible = cigarette.visible = on; smoke.group.visible = on; },
  };
}

// ---------- the cigarette ----------
// Built along +y from the end in the fingers. userData.held: how far of it
// sits inside the hand.
function makeCigarette() {
  const R = 0.0046, FILTER = 0.024, PAPER = 0.056, ASH = 0.006;
  const g = new THREE.Group();
  const part = (len, y, material) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, len, 10, 1), material);
    m.position.y = y + len / 2;
    m.castShadow = true;
    g.add(m);
    return m;
  };
  part(FILTER, 0, new THREE.MeshStandardMaterial({ color: 0xc98a4b, roughness: 0.8 }));
  part(PAPER, FILTER, new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.9 }));
  part(ASH, FILTER + PAPER, new THREE.MeshStandardMaterial({ color: 0x6d6a66, roughness: 1 }));
  const ember = new THREE.MeshBasicMaterial({ color: 0xff6020, toneMapped: true });
  const end = new THREE.Mesh(new THREE.SphereGeometry(R * 0.98, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), ember);
  end.position.y = FILTER + PAPER + ASH;
  g.add(end);
  // A soft glow round the tip (additive: no light, nothing else to shade).
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture([[0, 'rgba(255,150,70,1)'], [0.35, 'rgba(255,80,30,.45)'], [1, 'rgba(255,40,10,0)']]),
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  halo.position.y = end.position.y + R * 0.4;
  g.add(halo);
  const tip = new THREE.Object3D();
  tip.position.y = end.position.y + R;
  g.add(tip);
  g.userData = { ember, halo, tip, held: FILTER * 0.75 };
  return g;
}

// A thin wisp: puffs that rise from the tip in the room's own space (not the
// hand's), widen, drift and fade.
function makeSmoke(scene) {
  const COUNT = 14, LIFE = 3.2;
  const group = new THREE.Group();
  const map = radialTexture([[0, 'rgba(225,230,235,.9)'], [0.5, 'rgba(210,216,222,.35)'], [1, 'rgba(200,205,210,0)']]);
  const puffs = [];
  for (let i = 0; i < COUNT; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
    s.userData = { age: LIFE * (i / COUNT), seed: Math.random() * 10, from: new THREE.Vector3(), thick: 1 };
    s.visible = false;
    group.add(s);
    puffs.push(s);
  }
  scene.add(group);
  let started = false;
  return {
    group,
    update(dt, tip, thick = 1) {
      for (const s of puffs) {
        const p = s.userData;
        p.age += dt;
        if (p.age >= LIFE || !started) {
          p.age = started ? p.age % LIFE : p.age;
          p.from.copy(tip);
          p.thick = thick;           // each puff keeps the drag it came from
          s.visible = started;
        }
        const k = p.age / LIFE;
        const rise = 0.34 * k + 0.05 * k * k;
        s.position.set(
          p.from.x + 0.05 * Math.sin(p.seed + k * 5) * k,
          p.from.y + rise,
          p.from.z + 0.03 * Math.cos(p.seed * 1.7 + k * 4) * k,
        );
        s.scale.setScalar(0.025 + 0.2 * k);
        s.material.opacity = Math.min(0.8, 0.3 * p.thick * Math.min(1, k * 6) * (1 - k));
        s.material.rotation = p.seed + k * 1.5;
      }
      started = true;
    },
  };
}

// ---------- the suitcase ----------
// Built round its own middle: x across (the handle's way), y up, z its
// thin side. userData.hang: from the grip down to the middle.
function makeSuitcase() {
  const W = 0.40, H = 0.28, D = 0.11;
  const g = new THREE.Group();

  const face = leatherCanvas(512, Math.round(512 * H / W), { straps: true, logo: true, buckles: true, corners: true });
  const top = leatherCanvas(512, Math.round(512 * D / W), { straps: true });
  const end = leatherCanvas(Math.round(512 * D / W), Math.round(512 * H / W), {});
  const mat = (c) => new THREE.MeshStandardMaterial({
    map: c.map, bumpMap: c.bump, bumpScale: 1.2, roughness: 0.62, metalness: 0,
  });
  const ends = mat(end), tops = mat(top), sides = mat(face);
  const box = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 3, 0.018), [ends, ends, tops, tops, sides, sides]);
  box.castShadow = true;
  g.add(box);

  // The lid's seam: a darker band round the middle of the thin sides.
  const seam = new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.002, 0.008, D + 0.002),
    new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.7 }),
  );
  seam.position.y = H * 0.18;
  g.add(seam);

  const brass = new THREE.MeshStandardMaterial({ color: 0xa8864e, metalness: 0.85, roughness: 0.38 });
  const handleLeather = new THREE.MeshStandardMaterial({ color: 0x5b3820, roughness: 0.55 });
  // The handle: a half loop over the top, on two brass mounts.
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.011, 8, 18, Math.PI), handleLeather);
  loop.position.y = H / 2 + 0.006;
  loop.castShadow = true;
  g.add(loop);
  for (const x of [-0.048, 0.048]) {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.012, 0.026), brass);
    mount.position.set(x, H / 2 + 0.004, 0);
    g.add(mount);
  }
  // Two clasps on the lid's edge, front and back.
  for (const x of [-0.13, 0.13]) {
    for (const z of [-1, 1]) {
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.036, 0.008), brass);
      clasp.position.set(x, H * 0.18, z * (D / 2 + 0.003));
      g.add(clasp);
    }
  }
  g.userData.hang = H / 2 + 0.048 + 0.012;
  return g;
}

// Old light-brown leather, drawn: grain, blotches of patina, darker worn
// edges, scuffs, stitching; optionally straps with buckles, darker corner
// caps and the logo, printed and a little worn. Returns colour and bump maps.
const logo = new Image();
logo.src = logoUrl;
function leatherCanvas(w, h, { straps, logo: withLogo, buckles, corners }) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const bump = document.createElement('canvas');
  bump.width = w; bump.height = h;
  const b = bump.getContext('2d');
  const rand = seeded(w * 7 + h);

  g.fillStyle = '#b98551';
  g.fillRect(0, 0, w, h);
  // patina: soft darker and lighter blotches
  for (let i = 0; i < 26; i++) {
    const x = rand() * w, y = rand() * h, r = (0.08 + rand() * 0.22) * Math.max(w, h);
    const dark = rand() < 0.65;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, dark ? 'rgba(90,52,24,.16)' : 'rgba(230,190,140,.12)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  }
  // worn edges: darker towards the outline
  const edge = Math.min(w, h) * 0.22;
  for (const [x0, y0, x1, y1] of [[0, 0, edge, 0], [w, 0, w - edge, 0], [0, 0, 0, edge], [0, h, 0, h - edge]]) {
    const grd = g.createLinearGradient(x0, y0, x1, y1);
    grd.addColorStop(0, 'rgba(70,38,16,.45)');
    grd.addColorStop(1, 'rgba(70,38,16,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  }
  // grain (colour and bump)
  b.fillStyle = '#808080';
  b.fillRect(0, 0, w, h);
  const img = g.getImageData(0, 0, w, h), bi = b.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = rand() - 0.5;
    img.data[i] += n * 22; img.data[i + 1] += n * 18; img.data[i + 2] += n * 12;
    bi.data[i] = bi.data[i + 1] = bi.data[i + 2] = 128 + n * 70;
  }
  g.putImageData(img, 0, 0);
  b.putImageData(bi, 0, 0);
  // scuffs: short light scratches
  g.lineCap = 'round';
  for (let i = 0; i < 40; i++) {
    const x = rand() * w, y = rand() * h, a = rand() * Math.PI, l = 4 + rand() * 18;
    g.strokeStyle = `rgba(235,205,160,${0.12 + rand() * 0.2})`;
    g.lineWidth = 0.6 + rand() * 1.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }

  if (straps) {
    for (const cx of [0.24 * w, 0.76 * w]) {
      const sw = 0.075 * w;
      g.fillStyle = '#6a4024';
      g.fillRect(cx - sw / 2, 0, sw, h);
      g.fillStyle = 'rgba(255,220,170,.08)';
      g.fillRect(cx - sw / 2, 0, sw, 2);
      b.fillStyle = '#9a9a9a';
      b.fillRect(cx - sw / 2, 0, sw, h);
      stitch(g, cx - sw / 2 + 4, 0, cx - sw / 2 + 4, h);
      stitch(g, cx + sw / 2 - 4, 0, cx + sw / 2 - 4, h);
      if (buckles) {
        const by = h * 0.66, bw = sw * 1.25, bh = sw * 0.9;
        g.strokeStyle = '#b8955a';
        g.lineWidth = 4;
        g.strokeRect(cx - bw / 2, by - bh / 2, bw, bh);
        g.strokeStyle = 'rgba(60,40,20,.6)';
        g.lineWidth = 1;
        g.strokeRect(cx - bw / 2 + 2.5, by - bh / 2 + 2.5, bw - 5, bh - 5);
      }
    }
  }
  if (corners) {
    const r = Math.min(w, h) * 0.16;
    g.fillStyle = '#5e3a20';
    for (const [x, y, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + sx * r, y);
      g.quadraticCurveTo(x + sx * r * 0.3, y + sy * r * 0.3, x, y + sy * r);
      g.closePath();
      g.fill();
    }
  }
  // stitching round the edge
  const m = Math.min(w, h) * 0.045;
  stitch(g, m, m, w - m, m); stitch(g, w - m, m, w - m, h - m);
  stitch(g, w - m, h - m, m, h - m); stitch(g, m, h - m, m, m);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const bumpMap = new THREE.CanvasTexture(bump);
  if (withLogo) {
    const draw = () => {
      // dark brown through the logo's alpha, a little worn by the grain
      const s = h * 0.58;
      const t = document.createElement('canvas');
      t.width = t.height = Math.round(s);
      const tg = t.getContext('2d');
      tg.drawImage(logo, 0, 0, s, s);
      tg.globalCompositeOperation = 'source-in';
      tg.fillStyle = '#3b2213';
      tg.fillRect(0, 0, s, s);
      tg.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 260; i++) {
        tg.fillStyle = `rgba(0,0,0,${0.15 + rand() * 0.35})`;
        tg.fillRect(rand() * s, rand() * s, 1 + rand() * 3, 1 + rand() * 2);
      }
      g.globalAlpha = 0.92;
      g.drawImage(t, (w - s) / 2, (h - s) / 2 + h * 0.04);
      g.globalAlpha = 1;
      map.needsUpdate = true;
    };
    if (logo.complete && logo.naturalWidth) draw();
    else logo.addEventListener('load', draw, { once: true });
  }
  return { map, bump: bumpMap };
}

function stitch(g, x0, y0, x1, y1) {
  g.save();
  g.setLineDash([5, 4]);
  g.strokeStyle = 'rgba(232,205,160,.55)';
  g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.restore();
}

function radialTexture(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [o, col] of stops) grd.addColorStop(o, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The same leather every time (a small seeded random: mulberry32).
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tent city: a carnival at night. He stands on sawdust in a follow spot,
// a striped drum and a circus ball beside him; behind, a big top with its
// entrance lit from inside, strings of bulbs running down from its peak, a
// garland with bunting across the top of the picture, a bulb sign reading
// TENT CITY, smaller tents and a turning wheel of lights far off, under a
// night sky with a moon. All drawn here from simple shapes and canvas
// textures.
//
// The same camera as the room (room.js): a portrait phone sees a narrow
// strip either side of him and a little above his head, so the sign, the
// lit entrance, the drum and the ball sit close beside him; a wide screen
// sees the rest of the fairground.
import * as THREE from 'three';
import {
  box, bulbs, canvasTexture, dotText, garland, grain, mix, paintedTexture, probe, rng,
} from './scene-kit.js';

const LEVELS = {
  key: [1.4, 2.9],
  moon: [2.4, 1.3],
  warm: [2.2, 1.2],
  follow: [7, 2.5],
  door: [5, 3],
  hemi: [0.3, 0.55],
};

const BULBS = ['#ffd75e', '#ff4b4b', '#fff2c8', '#5bc0ff', '#7dff9a'];
const TOP = new THREE.Vector3(0.3, 0, -9.5);     // the big top's centre, on the ground

export function createTents(renderer, { onEnv } = {}) {
  const group = new THREE.Group();
  group.name = 'tents';
  const rand = rng(33);
  const anim = [];

  // ---------- the ground: trodden grass, and sawdust round him ----------
  const grass = canvasTexture(256, (g, s) => grassPaint(g, s, rand));
  grass.repeat.set(20, 20);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({ color: 0x8a8f78, map: grass, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -10;
  group.add(ground);
  const sawdust = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 64),
    new THREE.MeshStandardMaterial({
      map: paintedTexture(1024, 1024, (g, s) => sawdustPaint(g, s, rand)),
      transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }),
  );
  sawdust.rotation.x = -Math.PI / 2;
  sawdust.position.set(0, 0.001, -0.3);
  group.add(sawdust);

  // ---------- the sky, a moon, and far lights ----------
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(40, 32, 16),
    new THREE.MeshBasicMaterial({ map: paintedTexture(1024, 512, (g, w, h) => skyPaint(g, w, h, rand)), side: THREE.BackSide, fog: false }),
  );
  sky.position.z = -4;
  group.add(sky);
  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(1.1, 32),
    new THREE.MeshBasicMaterial({ map: paintedTexture(128, 128, moonPaint), transparent: true, fog: false }),
  );
  moon.position.set(3.4, 8.4, -33);
  group.add(moon);

  // ---------- the big top ----------
  const redStripes = stripeTexture('#c81d25', '#f3e6cc');
  bigTop(TOP, 3.6, 1.4, 3.7, redStripes, '#e8b13a');
  // its entrance, lit from inside, on the side facing him, to his left
  const door = new THREE.Group();
  const doorAngle = Math.asin((-1.0 - TOP.x) / 3.6);
  door.position.set(TOP.x + Math.sin(doorAngle) * 3.63, 0, TOP.z + Math.cos(doorAngle) * 3.63);
  door.rotation.y = doorAngle;
  const opening = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.4),
    new THREE.MeshBasicMaterial({ map: paintedTexture(256, 320, doorPaint), transparent: true, fog: false }),
  );
  opening.position.y = 0.7;
  door.add(opening);
  group.add(door);
  const doorLight = new THREE.PointLight(0xffb04a, LEVELS.door[0], 7, 2);
  doorLight.position.copy(door.position).add(new THREE.Vector3(Math.sin(doorAngle), 0.9, Math.cos(doorAngle)).multiplyScalar(0.7));
  doorLight.position.y = 0.9;
  group.add(doorLight);

  // strings of bulbs from its peak down to stakes round its front
  const peak = new THREE.Vector3(TOP.x, 3.72, TOP.z);
  const strings = [];
  for (const deg of [-78, -52, -26, 26, 52, 78]) {
    const a = THREE.MathUtils.degToRad(deg);
    const stake = new THREE.Vector3(TOP.x + Math.sin(a) * 6.2, 0.05, TOP.z + Math.cos(a) * 6.2);
    strings.push(garland(peak, stake, 30, 0.35));
  }
  const chase = bulbs(strings.flat(), BULBS, 0.26);
  group.add(chase.points);
  for (const s of strings) group.add(wire(s));

  // ---------- smaller tents, further off ----------
  bigTop(new THREE.Vector3(-4.8, 0, -12.5), 2.2, 1.1, 2.9, stripeTexture('#2a55c8', '#f3e6cc'), '#f3e6cc', 0.6);
  bigTop(new THREE.Vector3(5.2, 0, -13.5), 2.6, 1.2, 3.2, stripeTexture('#e0a21c', '#b0161f'), '#f3e6cc', -0.4);
  const eaves = [];
  for (const [c, r, y] of [[new THREE.Vector3(-4.8, 0, -12.5), 2.25, 1.1], [new THREE.Vector3(5.2, 0, -13.5), 2.65, 1.2]]) {
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      eaves.push(new THREE.Vector3(c.x + Math.sin(a) * r, y, c.z + Math.cos(a) * r));
    }
  }
  const eaveBulbs = bulbs(eaves, ['#ffd75e', '#fff2c8'], 0.28);
  group.add(eaveBulbs.points);

  // a wheel of lights far off, turning slowly
  const wheel = new THREE.Group();
  wheel.position.set(-3.6, 5.6, -25);
  const spokes = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    spokes.push(new THREE.Vector3(Math.cos(a) * 4, Math.sin(a) * 4, 0));
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    for (let j = 1; j < 7; j++) spokes.push(new THREE.Vector3(Math.cos(a) * j * 0.55, Math.sin(a) * j * 0.55, 0));
  }
  const wheelBulbs = bulbs(spokes, ['#ff5ab0', '#ffd75e', '#5bc0ff'], 0.6, 4);
  wheel.add(wheelBulbs.points);
  group.add(wheel);

  // ---------- across the top: a garland with bunting, on two poles ----------
  const wood = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.8 });
  const poleH = 3.05;
  for (const x of [-2.3, 2.3]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, poleH, 10), wood);
    p.position.set(x, poleH / 2, -3.2);
    group.add(p);
  }
  const near = garland(new THREE.Vector3(-2.3, 2.98, -3.2), new THREE.Vector3(2.3, 2.98, -3.2), 31, 0.55);
  const nearBulbs = bulbs(near, BULBS, 0.16);
  group.add(nearBulbs.points, wire(near), bunting(near));
  const far = garland(new THREE.Vector3(-3.4, 3.3, -5.4), new THREE.Vector3(3.6, 3.4, -5.4), 37, 0.6);
  const farBulbs = bulbs(far, ['#ffd75e', '#fff2c8'], 0.2);
  group.add(farBulbs.points, wire(far));

  // ---------- the TENT CITY sign: bulbs on a red board, left of him ----------
  const sign = new THREE.Group();
  sign.position.set(-0.98, 2.02, -5.4);
  sign.rotation.y = 0.12;
  const gap = 0.034;
  const lines = [dotText('TENT'), dotText('CITY')];
  const dots = [];
  lines.forEach((t, row) => {
    for (const [x, y] of t.dots) dots.push(new THREE.Vector3((x - (t.cols - 1) / 2) * gap, (3 - y - row * 9 + 4) * gap, 0.03));
  });
  const boardW = 23 * gap + 0.12, boardH = 16 * gap + 0.12;
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.3, metalness: 0.9 });
  sign.add(box(boardW, boardH, 0.04, new THREE.MeshStandardMaterial({ color: 0x8c0f1a, roughness: 0.5 }), 0, 0, 0));
  sign.add(box(boardW + 0.04, 0.03, 0.05, gold, 0, boardH / 2, 0), box(boardW + 0.04, 0.03, 0.05, gold, 0, -boardH / 2, 0));
  sign.add(box(0.03, boardH, 0.05, gold, -boardW / 2, 0, 0), box(0.03, boardH, 0.05, gold, boardW / 2, 0, 0));
  for (const x of [-boardW / 2 + 0.06, boardW / 2 - 0.06]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.02 - boardH / 2, 8), wood);
    leg.position.set(x, -boardH / 2 - (2.02 - boardH / 2) / 2, -0.01);
    sign.add(leg);
  }
  const signBulbs = bulbs(dots, ['#ffe9a0'], 0.1, 4.5);
  sign.add(signBulbs.points);
  group.add(sign);

  // ---------- beside him: a striped drum, right, and a circus ball, left ----------
  const drum = new THREE.Group();
  drum.position.set(0.82, 0, -0.95);
  const drumSide = stripeTexture('#c81d25', '#f3e6cc');
  drumSide.repeat.set(8, 1);
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.36, 0.52, 40, 1, true),
    new THREE.MeshStandardMaterial({ map: drumSide, roughness: 0.6 }),
  );
  body.position.y = 0.26;
  drum.add(body);
  const lid = new THREE.Mesh(
    new THREE.CircleGeometry(0.34, 40),
    new THREE.MeshStandardMaterial({ map: paintedTexture(256, 256, starLid), roughness: 0.5 }),
  );
  lid.rotation.x = -Math.PI / 2;
  lid.position.y = 0.52;
  drum.add(lid);
  for (const [y, r] of [[0.52, 0.345], [0.02, 0.365]]) {
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(r, 0.022, 8, 48), gold);
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = y;
    drum.add(rimRing);
  }
  group.add(drum);
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 32, 20),
    new THREE.MeshStandardMaterial({ map: paintedTexture(512, 256, ballPaint), roughness: 0.35 }),
  );
  ball.position.set(-0.78, 0.24, -0.72);
  ball.rotation.set(0.5, 0.8, 0.25);
  group.add(ball);

  // Shadows. Glossy things (the ball, the gold) take the probe's light.
  const glossy = new Set([gold, ball.material]);
  group.traverse((o) => {
    if (!o.isMesh || o.material.blending === THREE.AdditiveBlending || o.material.isMeshBasicMaterial) return;
    if (!glossy.has(o.material)) o.material.envMapIntensity = 0.15;
    o.receiveShadow = true;
    o.castShadow = o !== ground && o !== sawdust;
  });

  // ---------- light ----------
  const hemi = new THREE.HemisphereLight(0x3a4a9a, 0x2a1a0e, LEVELS.hemi[0]);
  group.add(hemi);
  // The follow spot: a warm disc on the sawdust round his feet, from high
  // in front; it throws his shadow back across the sawdust.
  const follow = new THREE.SpotLight(0xfff0d0, LEVELS.follow[0], 0, 0.11, 0.35, 0);
  follow.position.set(0.5, 10, 7);
  follow.target.position.set(0, 0, -0.2);
  follow.castShadow = true;
  follow.shadow.mapSize.set(1024, 1024);
  follow.shadow.bias = -0.0006;
  follow.shadow.normalBias = 0.02;
  follow.shadow.radius = 4;
  follow.shadow.camera.near = 6;
  follow.shadow.camera.far = 18;
  group.add(follow, follow.target);
  const aim = new THREE.Vector3(0, 0.95, 0);
  const spot = (color, level, [x, y, z], angle, penumbra = 0.6) => {
    const l = new THREE.SpotLight(color, level[0], 0, angle, penumbra, 0);
    l.position.set(x, y, z);
    l.target.position.copy(aim);
    group.add(l, l.target);
    return l;
  };
  const key = spot(0xffffff, LEVELS.key, [-2.6, 6.8, 5.2], 0.16, 0.4);
  const moonRim = spot(0xa8b8ff, LEVELS.moon, [3.4, 4.0, -4.6], 0.2);     // moonlight, behind right
  const warm = spot(0xff6a3a, LEVELS.warm, [-3.6, 3.4, -4.0], 0.2);      // the fair's lights, behind left

  const fog = new THREE.Fog(0x070a1e, 9, 30);
  const background = new THREE.Color(0x05071c);

  let env = null;
  probe(renderer, group, background, new THREE.Vector3(0, 1.3, 0.6), (e) => { env = e; onEnv?.(env); });

  // Twinkle: each garland bulb has its own slow flicker.
  const phase = Array.from({ length: Math.max(near.length, far.length) }, () => rand() * 10);
  return {
    group, fog, background, envIntensity: 0.12,
    get env() { return env; },
    setLevel(k) {
      key.intensity = mix(LEVELS.key, k);
      moonRim.intensity = mix(LEVELS.moon, k);
      warm.intensity = mix(LEVELS.warm, k);
      follow.intensity = mix(LEVELS.follow, k);
      doorLight.intensity = mix(LEVELS.door, k);
      hemi.intensity = mix(LEVELS.hemi, k);
    },
    update(now) {
      // bulbs run down the strings from the peak
      const beat = Math.floor(now / 140);
      for (let i = 0; i < chase.count; i++) chase.set(i, ((i % 30) - beat) % 4 === 0 ? 1 : 0.3);
      chase.commit();
      const t = now / 1000;
      for (const [b, n] of [[nearBulbs, near.length], [farBulbs, far.length]]) {
        for (let i = 0; i < n; i++) b.set(i, 0.75 + 0.25 * Math.sin(t * 2.3 + phase[i]));
        b.commit();
      }
      // the sign: on, then a sweep through it, now and then
      const sweep = (now % 6000) / 1200;
      dots.forEach((d, i) => signBulbs.set(i, sweep < 1 && Math.abs((d.x / 0.9 + 0.5) - sweep) < 0.12 ? 0.25 : 1));
      signBulbs.commit();
      for (let i = 0; i < eaveBulbs.count; i++) eaveBulbs.set(i, (i + Math.floor(now / 300)) % 2 ? 1 : 0.4);
      eaveBulbs.commit();
      wheel.rotation.z = -t * 0.12;
    },
  };

  // A striped tent: round wall, cone roof, a scalloped trim at the eaves,
  // a pole and a flag at the peak.
  function bigTop(c, r, wallH, peakH, stripes, trim, spin = 0) {
    const t = new THREE.Group();
    t.position.copy(c);
    t.rotation.y = spin;
    const wallTex = stripes.clone();
    wallTex.repeat.set(Math.round(r * 5), 1);
    // the canvas glows a little, lit from inside
    const canvasMat = (map) => new THREE.MeshStandardMaterial({
      map, emissiveMap: map, emissive: 0xffc890, emissiveIntensity: 0.32, roughness: 0.85, side: THREE.DoubleSide,
    });
    const wallMesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, wallH, 48, 1, true), canvasMat(wallTex));
    wallMesh.position.y = wallH / 2;
    t.add(wallMesh);
    const roofTex = stripes.clone();
    roofTex.repeat.set(Math.round(r * 4), 1);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.08, peakH - wallH, 48, 1, true), canvasMat(roofTex));
    roof.position.y = wallH + (peakH - wallH) / 2;
    t.add(roof);
    const scallops = paintedTexture(256, 64, (g) => {
      g.fillStyle = trim;
      for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(32 + i * 64, 6, 32, 0, Math.PI); g.fill(); }
      g.fillRect(0, 0, 256, 8);
    });
    scallops.wrapS = THREE.RepeatWrapping;
    scallops.repeat.set(Math.round(r * 8), 1);
    const valance = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 1.08, r * 1.08, 0.3, 48, 1, true),
      new THREE.MeshStandardMaterial({ map: scallops, alphaTest: 0.5, roughness: 0.8, side: THREE.DoubleSide }),
    );
    valance.position.y = wallH - 0.13;
    t.add(valance);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 8), new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.8, roughness: 0.3 }));
    pole.position.y = peakH + 0.2;
    t.add(pole);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xd21f2a, side: THREE.DoubleSide, roughness: 0.7 }),
    );
    flag.position.set(0.22, peakH + 0.35, 0);
    t.add(flag);
    const r0 = rand() * 10;
    anim.push((now) => { flag.rotation.y = 0.35 * Math.sin(now / 700 + r0); });
    group.add(t);
    return t;
  }
}

// A dark wire through a string of bulbs.
function wire(points) {
  return new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: 0x15120f }),
  );
}

// Triangle flags hanging from a garland, between its bulbs, in turn red,
// yellow, blue, cream, green.
function bunting(points) {
  const cols = ['#d21f2a', '#f2c230', '#2a5ad0', '#f3e6cc', '#2c9a4a'].map((c) => new THREE.Color(c));
  const pos = [], col = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const tip = new THREE.Vector3().lerpVectors(a, b, 0.5);
    tip.y -= 0.17;
    pos.push(a.x, a.y - 0.02, a.z, tip.x, tip.y, tip.z, b.x, b.y - 0.02, b.z);
    const c = cols[i % cols.length];
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }));
}

// Two stripes, side by side, repeating across.
function stripeTexture(a, b) {
  const t = paintedTexture(64, 8, (g) => {
    g.fillStyle = a; g.fillRect(0, 0, 32, 8);
    g.fillStyle = b; g.fillRect(32, 0, 32, 8);
  });
  t.wrapS = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  return t;
}

function grassPaint(g, s, rand) {
  g.fillStyle = '#1d2416';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    const x = rand() * s, y = rand() * s;
    g.fillStyle = rand() < 0.5 ? 'rgba(70,82,48,.5)' : 'rgba(40,30,20,.5)';
    g.fillRect(x, y, 1 + rand() * 2, 3 + rand() * 5);
  }
  grain(g, s, rand, 24);
}

// Sawdust: pale wood flecks on tan, thinning out to nothing at the edge.
function sawdustPaint(g, s, rand) {
  const c = s / 2;
  g.fillStyle = '#b8935f';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) {
    const x = rand() * s, y = rand() * s, l = rand();
    g.fillStyle = l < 0.45 ? 'rgba(235,205,150,.7)' : l < 0.8 ? 'rgba(130,95,55,.6)' : 'rgba(250,235,200,.8)';
    g.save();
    g.translate(x, y);
    g.rotate(rand() * Math.PI);
    g.fillRect(-2, -1, 3 + rand() * 6, 1 + rand() * 2);
    g.restore();
  }
  // fade to clear at the rim, unevenly
  g.globalCompositeOperation = 'destination-in';
  const r = g.createRadialGradient(c, c, c * 0.55, c, c, c);
  r.addColorStop(0, 'rgba(0,0,0,1)');
  r.addColorStop(0.7, 'rgba(0,0,0,.6)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, s, s);
  g.globalCompositeOperation = 'source-over';
}

function skyPaint(g, w, h, rand) {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#02030c');
  gr.addColorStop(0.35, '#0a0f33');
  gr.addColorStop(0.49, '#2a2350');
  gr.addColorStop(0.52, '#3a2240');       // the fair's glow on the horizon
  gr.addColorStop(1, '#05040a');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    const y = Math.pow(rand(), 1.6) * h * 0.47;
    const a = 0.3 + rand() * 0.7;
    g.fillStyle = `rgba(255,255,${200 + Math.floor(rand() * 55)},${a})`;
    const r = rand() < 0.93 ? 1 : 2;
    g.fillRect(rand() * w, y, r, r);
  }
}

function moonPaint(g) {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,250,225,1)');
  r.addColorStop(0.5, 'rgba(250,240,205,1)');
  r.addColorStop(0.56, 'rgba(240,230,200,.35)');
  r.addColorStop(1, 'rgba(200,210,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(180,170,150,.35)';
  for (const [x, y, s] of [[52, 52, 8], [74, 60, 6], [60, 76, 10], [76, 44, 4]]) {
    g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill();
  }
}

// The entrance: an arch of warm light, the canvas flaps tied back either
// side.
function doorPaint(g, w, h) {
  const arch = () => {
    g.beginPath();
    g.moveTo(40, h);
    g.lineTo(40, 110);
    g.quadraticCurveTo(w / 2, -10, w - 40, 110);
    g.lineTo(w - 40, h);
    g.closePath();
  };
  const gr = g.createLinearGradient(0, 40, 0, h);
  gr.addColorStop(0, '#ffd27a');
  gr.addColorStop(0.6, '#ff9a3a');
  gr.addColorStop(1, '#a8421a');
  g.fillStyle = gr;
  arch();
  g.fill();
  // a figure of light inside: rows of seats, a ring
  g.fillStyle = 'rgba(120,40,10,.35)';
  for (let y = 150; y < h - 40; y += 22) g.fillRect(50, y, w - 100, 6);
  for (const s of [-1, 1]) {
    g.fillStyle = '#9e1820';
    g.beginPath();
    g.moveTo(w / 2 + s * (w / 2 - 40), 100);
    g.quadraticCurveTo(w / 2 + s * 30, 120, w / 2 + s * (w / 2 - 50), h);
    g.lineTo(w / 2 + s * (w / 2 - 20), h);
    g.lineTo(w / 2 + s * (w / 2 - 20), 100);
    g.closePath();
    g.fill();
  }
}

function starLid(g, s) {
  g.fillStyle = '#1d3a9a';
  g.fillRect(0, 0, s, s);
  g.fillStyle = '#f2c230';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 40 : 96, a = -Math.PI / 2 + (i * Math.PI) / 5;
    g.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
}

// A circus ball: gores of red, yellow, blue and cream, with a white band.
function ballPaint(g, w, h) {
  const cols = ['#d21f2a', '#f2c230', '#2a5ad0', '#f3e6cc'];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = cols[i % 4];
    g.fillRect((i * w) / 8, 0, w / 8 + 1, h);
  }
  g.fillStyle = '#ffffff';
  g.fillRect(0, h * 0.47, w, h * 0.06);
}

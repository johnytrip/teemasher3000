// Tent city: a homeless encampment on a Los Angeles sidewalk, after the end
// of the world. He stands in the street by the curb, a fire going in an oil
// drum on one side and a loaded shopping cart on the other; behind him,
// tents and blue tarps line the sidewalk against a chain-link fence topped
// with razor wire, and a hand-lettered cardboard sign reads TENT CITY.
// Over the fence a smoggy orange sky: a freeway on its pillars, palms, the
// downtown towers, smoke rising from fires on the horizon, a dull red sun,
// a helicopter sweeping its searchlight. A burned-out car sits at the curb, for wide screens. No
// people: only what they left. All drawn here from simple shapes and canvas
// textures.
//
// The same camera as the room (room.js): a portrait phone sees a narrow
// strip either side of him (about ±1.4 m at the tents) and a band of sky
// over the fence, so the drum, the cart, the sign and three tents sit close
// beside and behind him; a wide screen sees the rest of the street.
import * as THREE from 'three';
import {
  box, bulbs, canvasTexture, dotText, garland, glowTexture, grain, mergeStatic, mix, paintedTexture, probe, rng, slab,
} from './scene-kit.js';

// Light levels for the lobby (0) and the order review (1).
const LEVELS = {
  key: [4.4, 2.9],       // (bright, so the tee's colour shows) a streetlight behind the camera, sodium-warm (white in the review)
  sodium: [6.5, 3],      // the streetlight on the sidewalk: the tents, and a rim on him
  fire: [3.2, 1.4],      // the drum
  cool: [1.5, 0.8],      // the night, behind left
  hemi: [0.5, 0.6],
};

const CURB = -2.4;        // where the street meets the sidewalk (z)
const FENCE = -5.6;
const WALK = 0.15;        // the sidewalk's height
const FENCE_H = 1.8;
const DRUM = new THREE.Vector3(0.88, 0, -0.95);

export function createTents(renderer, { onEnv } = {}) {
  const group = new THREE.Group();
  group.name = 'tents';
  const rand = rng(33);
  const moving = new Set();          // kept apart when the rest is merged

  // ---------- the street, the curb (painted red) and the sidewalk ----------
  const asphalt = canvasTexture(512, (g, s) => asphaltPaint(g, s, rand));
  asphalt.repeat.set(12, 12);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({ color: 0xa29d96, map: asphalt, roughness: 0.92 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -10;
  group.add(ground);
  const concrete = canvasTexture(256, (g, s) => concretePaint(g, s, rand));
  const walkTop = slab(60, 3.5, new THREE.MeshStandardMaterial({ map: concrete, roughness: 0.95 }), 1.6);
  walkTop.rotation.x = -Math.PI / 2;
  walkTop.position.set(0, WALK, CURB - 1.75);
  group.add(walkTop);
  const curb = slab(60, WALK, new THREE.MeshStandardMaterial({ color: 0xb4483a, map: concrete, roughness: 0.9 }), 0.6);
  curb.position.set(0, WALK / 2, CURB);
  group.add(curb);
  // oil, litter and wet patches round him, and puddles that catch the fire
  const grime = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 4.6),
    new THREE.MeshStandardMaterial({
      map: paintedTexture(512, 336, (g, w, h) => grimePaint(g, w, h, rand)),
      transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }),
  );
  grime.rotation.x = -Math.PI / 2;
  grime.position.set(0, 0.002, -0.2);
  group.add(grime);
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x0c0b0b, roughness: 0.05, metalness: 0.1,
    alphaMap: paintedTexture(128, 128, (g, s) => puddlePaint(g, s, rand)), transparent: true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  for (const [x, z, sx, sz, ry] of [[-1.05, 0.55, 1.3, 0.8, 0.3], [1.45, -1.7, 0.9, 0.55, -0.4], [-2.6, -1.4, 1.6, 0.9, 0.1]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), puddleMat);
    p.rotation.set(-Math.PI / 2, 0, ry);
    p.position.set(x, 0.004, z);
    group.add(p);
  }

  // ---------- the sky: one painted backdrop, beyond the freeway ----------
  // Painted with its own haze, so no fog on it.
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 26),
    new THREE.MeshBasicMaterial({ map: paintedTexture(1024, 512, (g, w, h) => skyPaint(g, w, h, rand)), fog: false }),
  );
  backdrop.position.set(0, 9, -34);
  group.add(backdrop);
  const background = new THREE.Color(0x1c100c);

  // the helicopter: a dark speck, a blinking light, a searchlight sweeping
  // the ground somewhere behind the freeway
  const heli = new THREE.Group();
  heli.position.set(-4, 7.4, -26);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 2.4, 16, 24, 1, true),
    new THREE.MeshBasicMaterial({
      map: paintedTexture(8, 128, beamPaint), transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      color: new THREE.Color(0.13, 0.15, 0.18),
    }),
  );
  beam.geometry.translate(0, -8, 0);           // the narrow end at the helicopter
  const sweep = new THREE.Group();
  sweep.add(beam);
  heli.add(sweep, box(0.9, 0.3, 0.3, new THREE.MeshBasicMaterial({ color: 0x0a0606, fog: false }), 0, 0.1, 0));
  const nav = bulbs([new THREE.Vector3(0.45, 0.1, 0.2)], ['#ff2a1a'], 0.5, 4);
  heli.add(nav.points);
  group.add(heli);
  moving.add(heli);

  // ---------- the fence: chain link on posts, razor wire along the top,
  // and someone's string of fairy lights ----------
  const steel = new THREE.MeshStandardMaterial({ color: 0x6c7074, metalness: 0.7, roughness: 0.45 });
  const linkMat = new THREE.MeshStandardMaterial({
    color: 0xb4b8bc, map: canvasTexture(32, linkPaint), transparent: true, depthWrite: false,
    side: THREE.DoubleSide, metalness: 0.6, roughness: 0.5,
  });
  const link = slab(60, FENCE_H, linkMat, 0.09);
  link.position.set(0, WALK + FENCE_H / 2, FENCE);
  group.add(link);
  for (let x = -23.6; x <= 24.4; x += 3) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, FENCE_H + 0.15, 8), steel);
    p.position.set(x, WALK + (FENCE_H + 0.15) / 2, FENCE);
    group.add(p);
  }
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 60, 8), steel);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(0, WALK + FENCE_H, FENCE);
  group.add(rail);
  const coil = [];
  for (let i = 0; i <= 3000; i++) {
    const a = i * 0.42;
    coil.push(new THREE.Vector3(-30 + i * 0.02 + Math.sin(a) * 0.03, WALK + FENCE_H + 0.17 + Math.cos(a) * 0.15, FENCE + Math.sin(a) * 0.15));
  }
  group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(coil), new THREE.LineBasicMaterial({ color: 0x55585c })));
  const fairy = [];
  for (const [a, b] of [[-4.2, -1.3], [-1.3, 1.1], [1.1, 4.4]]) {
    fairy.push(...garland(new THREE.Vector3(a, WALK + FENCE_H - 0.02, FENCE + 0.06), new THREE.Vector3(b, WALK + FENCE_H - 0.02, FENCE + 0.06), 16, 0.32));
  }
  const fairyLights = bulbs(fairy, ['#ffd27a', '#fff0c8', '#ffb050'], 0.1, 3.5);
  fairy.forEach((_, i) => { if (i % 7 === 3) fairyLights.set(i, 0.08); });   // a few dead
  fairyLights.commit();
  group.add(fairyLights.points);

  // ---------- on the sidewalk: tents, tarps, a patio umbrella, junk ----------
  const fabric = canvasTexture(256, (g, s) => fabricPaint(g, s, rand));
  const tarpTex = canvasTexture(256, (g, s) => tarpPaint(g, s, rand));
  dome(0.3, -4.2, 0.95, 1.05, 0x46668f, 0.15, 0.55);    // blue, behind him, a lantern inside
  canopy(0.15, 2.4, 0x1f55d0);                          // and a blue tarp over it on two poles
  dome(-3.0, -4.6, 0.7, 0.8, 0x6b6f5a, -0.35);          // olive, by the mattress
  dome(-4.3, -4.0, 0.9, 1.0, 0x8a3428, 0.4, 0.4);       // red, lit too
  dome(7.0, -4.1, 1.0, 1.1, 0x4c6a48, -0.2);            // green
  dome(-8.0, -4.0, 0.85, 0.95, 0x8f8a7a, 0.1);          // grey
  leanTo(-1.55, 1.6, 0x1f55d0);                         // blue tarp on the fence, left of him
  leanTo(3.2, 1.5, 0x6b4a2c);                           // brown
  leanTo(-6.1, 1.7, 0x2f62b8);
  aFrame(5.0, -3.6, 0x2f62b8, 0.2);
  umbrella(3.95, -3.2, '#2a6f6a', '#d9cdb0');
  // a mattress against the fence, pallets, boxes, a milk crate
  const mattress = box(0.95, 1.85, 0.2, new THREE.MeshStandardMaterial({
    color: 0xcfc3a6, map: paintedTexture(128, 256, (g, w, h) => mattressPaint(g, w, h, rand)), roughness: 0.95,
  }), -3.4, WALK + 0.9, FENCE + 0.3);
  mattress.rotation.set(-0.16, 0.1, 0.05);
  group.add(mattress);
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.9 });
  for (const [x, ry] of [[2.6, 0.05], [2.75, -0.08]]) {
    const p = new THREE.Group();
    for (let i = 0; i < 5; i++) p.add(box(0.11, 1.2, 0.025, wood, -0.48 + i * 0.24, 0, 0));
    for (const y of [-0.5, 0, 0.5]) p.add(box(1.1, 0.1, 0.08, wood, 0, y, -0.05));
    p.position.set(x, WALK + 0.6, FENCE + 0.25);
    p.rotation.set(-0.12, ry, 0);
    group.add(p);
  }
  const cardMat = new THREE.MeshStandardMaterial({ map: canvasTexture(256, (g, s) => cardboardPaint(g, s, rand)), roughness: 0.95 });
  for (const [x, y, z, w, h, d, ry] of [
    [-2.35, 0, -3.35, 0.55, 0.42, 0.45, 0.3], [-2.25, 0.42, -3.4, 0.4, 0.3, 0.35, -0.2],
    [3.6, 0, -3.2, 0.6, 0.5, 0.5, 0.5], [7.9, 0, -3.1, 0.5, 0.4, 0.45, 0.1],
  ]) {
    const b = box(w, h, d, cardMat, x, WALK + y + h / 2, z);
    b.rotation.y = ry;
    group.add(b);
  }
  const crate = milkCrate(0xd8641c);
  crate.position.set(1.0, WALK, -2.85);
  crate.rotation.y = 0.35;
  group.add(crate);

  // ---------- the streetlight on the sidewalk's edge, right ----------
  const post = new THREE.Group();
  post.position.set(2.85, WALK, CURB - 0.25);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 6.6, 10), steel);
  pole.position.y = 3.3;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.6, 8), steel);
  arm.rotation.z = Math.PI / 2 - 0.12;
  arm.position.set(-0.78, 6.6, 0);
  post.add(pole, arm, box(0.5, 0.12, 0.26, steel, -1.55, 6.66, 0));
  group.add(post);
  const sodiumGlow = bulbs([new THREE.Vector3(1.3, WALK + 6.55, CURB - 0.25)], ['#ffa040'], 1.2, 3);
  group.add(sodiumGlow.points);

  // ---------- in the street: the drum fire ----------
  const holes = Array.from({ length: 14 }, () => [rand(), 0.55 + rand() * 0.35, 3 + rand() * 4]);
  const drumMat = new THREE.MeshStandardMaterial({
    map: canvasTexture(256, (g, s) => rustPaint(g, s, rand, holes)),
    emissiveMap: canvasTexture(256, (g, s) => holesPaint(g, s, holes)),
    emissive: 0xffffff, emissiveIntensity: 1.5,
    roughness: 0.75, metalness: 0.35, side: THREE.DoubleSide,
  });
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 32, 1, true), drumMat);
  shell.position.set(DRUM.x, 0.44, DRUM.z);
  group.add(shell);
  for (const y of [0.29, 0.59, 0.875]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.293, 0.012, 6, 40), drumMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.set(DRUM.x, y, DRUM.z);
    group.add(rib);
  }
  const flameTex = paintedTexture(64, 128, flamePaint);
  const flames = [];
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: flameTex, color: new THREE.Color(2.4, 1.55, 0.9), blending: THREE.AdditiveBlending,
      depthWrite: false, transparent: true, fog: false,
    }));
    s.center.set(0.5, 0.06);
    const dx = (i - 1.5) * 0.09;
    s.position.set(DRUM.x + dx, 0.84, DRUM.z + (i % 2 ? 0.05 : -0.05));
    group.add(s);
    flames.push({ s, dx, w: 0.3 - Math.abs(dx) * 0.6, h: 0.62 - Math.abs(dx) * 1.2, ph: rand() * 10 });
  }
  const soft = glowTexture();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: soft, color: new THREE.Color(1.1, 0.42, 0.12), blending: THREE.AdditiveBlending,
    depthWrite: false, transparent: true, fog: false,
  }));
  glow.position.set(DRUM.x, 1.0, DRUM.z);
  glow.scale.setScalar(1.7);
  group.add(glow);
  const fire = new THREE.PointLight(0xff7a2a, LEVELS.fire[0], 6, 2);
  fire.position.set(DRUM.x, 1.15, DRUM.z);
  group.add(fire);
  // sparks, rising and going out
  const EMBERS = 26;
  const embers = bulbs(Array.from({ length: EMBERS }, () => new THREE.Vector3(0, -5, 0)), ['#ffb050', '#ff7a2a', '#ffd27a'], 0.035, 4);
  const sparks = Array.from({ length: EMBERS }, () => ({ born: -1e9, life: 1, x: 0, z: 0, drift: 0 }));
  group.add(embers.points);
  // smoke, drifting off to the left
  const smoke = Array.from({ length: 6 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0x2a2421, transparent: true, depthWrite: false, opacity: 0 }));
    group.add(s);
    return { s, offset: i / 6 };
  });

  // ---------- the cart: loaded with bags and a tarp ----------
  const cart = shoppingCart();
  cart.position.set(-0.86, 0, -0.78);
  cart.rotation.y = -0.5;
  group.add(cart);
  // the sign: cardboard, hand-lettered, taped to a broom handle stuck in
  // the cart, so it stands up beside him, near enough to stay sharp
  const sign = new THREE.Group();
  sign.add(new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.38),
    new THREE.MeshStandardMaterial({ map: paintedTexture(256, 176, (g, w, h) => signPaint(g, w, h, rand)), roughness: 0.95, side: THREE.DoubleSide }),
  ));
  const broom = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 1.25, 6), new THREE.MeshStandardMaterial({ color: 0x9a7a52, roughness: 0.7 }));
  broom.position.set(0.02, -0.5, -0.01);
  sign.add(broom);
  sign.position.set(-0.66, 1.5, -0.92);
  sign.rotation.set(-0.04, 0.22, 0.07);
  group.add(sign);

  // ---------- the burned-out car at the curb (wide screens) ----------
  const car = burnedCar();
  car.position.set(-4.1, 0, -1.25);
  car.rotation.y = 0.06;
  group.add(car);
  // and two traffic cones, one knocked over
  const coneMat = new THREE.MeshStandardMaterial({ map: paintedTexture(64, 64, conePaint), roughness: 0.6, side: THREE.DoubleSide });
  const coneBase = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 });
  for (const [x, z, down] of [[1.55, -1.75, false], [-1.75, -1.55, true]]) group.add(cone(x, z, down));

  // One mesh per material where nothing moves; then shadows: everything
  // solid casts and takes them, but the ground and what lies flat on it
  // only take them. Glossy things keep the probe's light.
  mergeStatic(group, moving);
  const flat = new Set([ground.material, walkTop.material, curb.material, grime.material, puddleMat, linkMat]);
  group.traverse((o) => {
    if (!o.isMesh || o.material.blending === THREE.AdditiveBlending || o.material.isMeshBasicMaterial) return;
    if (o.material !== puddleMat) o.material.envMapIntensity = 0.15;
    o.receiveShadow = true;
    o.castShadow = !flat.has(o.material);
  });

  // ---------- light ----------
  const hemi = new THREE.HemisphereLight(0x5c5a78, 0x241810, LEVELS.hemi[0]);   // a dusky sky, the street's brown
  group.add(hemi);
  const aim = new THREE.Vector3(0, 0.95, 0);
  const spot = (color, level, [x, y, z], angle, penumbra = 0.6) => {
    const l = new THREE.SpotLight(color, level[0], 0, angle, penumbra, 0);
    l.position.set(x, y, z);
    l.target.position.copy(aim);
    group.add(l, l.target);
    return l;
  };
  // the key: a streetlight behind the camera; his shadow falls back
  // towards the curb
  const key = spot(0xffd2a0, LEVELS.key, [-2.4, 6.6, 5.4], 0.17, 0.45);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  key.shadow.camera.near = 5;
  key.shadow.camera.far = 16;
  const warmKey = new THREE.Color(0xffd2a0), whiteKey = new THREE.Color(0xffffff);
  // the sidewalk's streetlight: an orange pool round him, a rim from behind right
  const sodium = spot(0xff8a2a, LEVELS.sodium, [1.3, WALK + 6.5, CURB - 0.25], 0.62, 0.6);
  sodium.target.position.set(0.2, 0, -2.2);
  const cool = spot(0x8c9cff, LEVELS.cool, [-3.2, 4.0, -4.6], 0.2);

  const fog = new THREE.Fog(0x2a1810, 9, 30);

  let env = null;
  probe(renderer, group, background, new THREE.Vector3(0, 1.3, 0.6), (e) => { env = e; onEnv?.(env); });

  let level = 0;
  return {
    group, fog, background, envIntensity: 0.12,
    get env() { return env; },
    setLevel(k) {
      level = k;
      key.intensity = mix(LEVELS.key, k);
      key.color.lerpColors(warmKey, whiteKey, k);
      cool.intensity = mix(LEVELS.cool, k);
      hemi.intensity = mix(LEVELS.hemi, k);
    },
    update(now) {
      const t = now / 1000;
      // the fire: three beats that never quite repeat
      const f = 0.78 + 0.12 * Math.sin(t * 13.1) + 0.08 * Math.sin(t * 23.7 + 1) + 0.06 * Math.sin(t * 7.3 + 2);
      fire.intensity = mix(LEVELS.fire, level) * f;
      drumMat.emissiveIntensity = 1.5 * f;
      glow.material.opacity = 0.55 + 0.45 * (f - 0.6);
      for (const fl of flames) {
        const n = Math.sin(t * 9 + fl.ph) * 0.5 + Math.sin(t * 15.3 + fl.ph * 2) * 0.3;
        fl.s.scale.set(fl.w * (1 + n * 0.12), fl.h * (0.85 + n * 0.25) * f, 1);
        fl.s.position.x = DRUM.x + fl.dx + Math.sin(t * 5 + fl.ph) * 0.02;
        fl.s.material.rotation = Math.sin(t * 3.1 + fl.ph) * 0.12;
      }
      // sparks
      const pos = embers.points.geometry.attributes.position;
      sparks.forEach((e, i) => {
        let age = now - e.born;
        if (age > e.life || age < 0) {
          e.born = now - Math.random() * 300; e.life = 900 + Math.random() * 1300; age = now - e.born;
          e.x = (Math.random() - 0.5) * 0.3; e.z = (Math.random() - 0.5) * 0.3; e.drift = (Math.random() - 0.7) * 0.4;
        }
        const a = age / e.life;
        pos.setXYZ(i, DRUM.x + e.x + e.drift * a + Math.sin(age / 180 + i) * 0.03, 0.95 + a * 1.4, DRUM.z + e.z);
        embers.set(i, (1 - a) * (0.6 + 0.4 * Math.sin(age / 60 + i)));
      });
      pos.needsUpdate = true;
      embers.commit();
      // smoke
      for (const p of smoke) {
        const a = (t * 0.11 + p.offset) % 1;
        p.s.position.set(DRUM.x - a * 1.4 - a * a * 0.8, 1.35 + a * 2.3, DRUM.z - a * 0.5);
        p.s.scale.setScalar(0.35 + a * 1.6);
        p.s.material.opacity = Math.sin(a * Math.PI) * 0.32;
        p.s.material.rotation = a * 1.5 + p.offset * 6;
      }
      // the streetlight stutters now and then
      const st = now % 9000;
      const on = st > 700 || Math.sin(st * 0.05) > 0.3;
      sodium.intensity = mix(LEVELS.sodium, level) * (on ? 1 : 0.12);
      sodiumGlow.set(0, on ? 1 : 0.1);
      sodiumGlow.commit();
      // the helicopter drifts and sweeps; its light blinks
      heli.position.x = -4 + Math.sin(t * 0.045) * 7;
      sweep.rotation.set(Math.sin(t * 0.23) * 0.22 - 0.1, 0, Math.sin(t * 0.31) * 0.35);
      nav.set(0, (now % 1300) < 120 ? 1 : 0.05);
      nav.commit();
    },
  };

  // A dome tent: a squashed half-sphere of faded nylon, sagging between its
  // poles, the door towards the street.
  function dome(x, z, r, h, color, ry, lit = 0) {
    const geo = new THREE.SphereGeometry(r, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const sag = 1 - 0.06 * Math.pow(Math.abs(Math.sin(a * 2)), 0.5) * (y / r);
      p.setXYZ(i, p.getX(i) * sag, (y / r) * h, p.getZ(i) * sag * 0.85);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color, map: fabric, roughness: 0.85, side: THREE.DoubleSide });
    if (lit) Object.assign(mat, { emissive: new THREE.Color(0xffa050), emissiveMap: fabric, emissiveIntensity: lit });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, WALK, z);
    m.rotation.y = ry;
    group.add(m);
  }

  // A tarp tied to the fence's top rail and pulled down to the sidewalk:
  // a creased, sagging roof, and a flap closing one end.
  function leanTo(x, w, color) {
    const mat = new THREE.MeshStandardMaterial({ color, map: tarpTex, roughness: 0.6, side: THREE.DoubleSide });
    const top = new THREE.Vector3(x, WALK + FENCE_H - 0.05, FENCE + 0.05);
    const foot = new THREE.Vector3(x, WALK + 0.03, FENCE + 1.85);
    const len = top.distanceTo(foot);
    const geo = new THREE.PlaneGeometry(w, len, 10, 8);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / w, v = p.getY(i) / len;
      p.setZ(i, Math.sin(u * 9 + v * 4) * 0.035 + Math.sin(u * 23 - v * 11) * 0.015 - (0.25 - v * v) * 0.2);
    }
    geo.computeVertexNormals();
    const roof = new THREE.Mesh(geo, mat);
    roof.position.lerpVectors(top, foot, 0.5);
    roof.rotation.x = Math.atan2(top.z - foot.z, top.y - foot.y);
    group.add(roof);
    // the end flap: the triangle under the roof's left edge
    const x0 = x - w / 2 + 0.03;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([
      x0, WALK, FENCE + 0.05, x0, WALK, foot.z, x0, top.y, FENCE + 0.05,
    ], 3));
    tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
    tri.computeVertexNormals();
    group.add(new THREE.Mesh(tri, mat));
  }

  // A tarp over a ridge line: two slopes, open at the ends.
  function aFrame(x, z, color, ry) {
    const t = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, map: tarpTex, roughness: 0.6, side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const geo = new THREE.PlaneGeometry(1.9, 1.25, 6, 4);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 7 + s) * 0.03);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -s * Math.atan2(0.75, 1.0);
      m.position.set(0, 0.5, s * 0.375);
      t.add(m);
    }
    t.position.set(x, WALK, z);
    t.rotation.y = ry;
    group.add(t);
  }

  // A tarp roof from the fence's top rail out to two poles, over a tent.
  function canopy(x0, x1, color) {
    const mat = new THREE.MeshStandardMaterial({ color, map: tarpTex, roughness: 0.6, side: THREE.DoubleSide });
    const w = x1 - x0;
    const back = new THREE.Vector3((x0 + x1) / 2, WALK + FENCE_H + 0.05, FENCE + 0.05);
    const front = new THREE.Vector3((x0 + x1) / 2, WALK + 1.55, -3.05);
    const len = back.distanceTo(front);
    const geo = new THREE.PlaneGeometry(w, len, 10, 8);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / w, v = p.getY(i) / len;
      // it sags between its corners, and flaps a little at the front
      p.setZ(i, -(0.25 - u * u) * (0.25 - v * v) * 2.2 + Math.sin(u * 13 + v * 5) * 0.02);
    }
    geo.computeVertexNormals();
    const roof = new THREE.Mesh(geo, mat);
    roof.position.lerpVectors(back, front, 0.5);
    roof.rotation.x = Math.atan2(back.z - front.z, back.y - front.y) - Math.PI;
    group.add(roof);
    for (const x of [x0 + 0.05, x1 - 0.05]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.55, 6), steel);
      pole.position.set(x, WALK + 0.775, -3.05);
      group.add(pole);
    }
  }

  // A patio umbrella, faded, a little crooked.
  function umbrella(x, z, a, b) {
    const u = new THREE.Group();
    const stripes = paintedTexture(64, 8, (g) => {
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * 8, 0, 8, 8); }
      g.fillStyle = 'rgba(60,50,40,.25)';
      g.fillRect(0, 0, 64, 8);
    });
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(0.75, 0.28, 8, 1, true),
      new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.9, side: THREE.DoubleSide }),
    );
    canopy.position.y = 1.95;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.95, 6), steel);
    stick.position.y = 0.98;
    u.add(canopy, stick);
    u.position.set(x, WALK, z);
    u.rotation.set(0.05, 0.3, -0.12);
    group.add(u);
  }

  // A plastic milk crate: a floor, three bars round each side, corner posts.
  function milkCrate(color) {
    const c = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
    const S = 0.33, H = 0.28;
    c.add(box(S, 0.02, S, mat, 0, 0.01, 0));
    for (const y of [0.05, 0.15, 0.26]) {
      c.add(box(S, 0.04, 0.02, mat, 0, y, S / 2), box(S, 0.04, 0.02, mat, 0, y, -S / 2));
      c.add(box(0.02, 0.04, S, mat, S / 2, y, 0), box(0.02, 0.04, S, mat, -S / 2, y, 0));
    }
    for (const x of [-S / 2, S / 2]) for (const z of [-S / 2, S / 2]) c.add(box(0.03, H, 0.03, mat, x, H / 2, z));
    return c;
  }

  // A shopping cart: a wire basket (lines), a frame, four castors, loaded.
  function shoppingCart() {
    const c = new THREE.Group();
    const L = 0.85, W = 0.52, H = 0.42, B = 0.46;     // basket length, width, height, its floor's height
    const wires = [];
    const seg = (x0, y0, z0, x1, y1, z1) => wires.push(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
    for (let i = 0; i <= 16; i++) {
      const x = -L / 2 + (i / 16) * L;
      for (const z of [-W / 2, W / 2]) seg(x, B, z, x, B + H, z);
      seg(x, B, -W / 2, x, B, W / 2);
    }
    for (let j = 0; j <= 9; j++) {
      const z = -W / 2 + (j / 9) * W;
      for (const x of [-L / 2, L / 2]) seg(x, B, z, x, B + H, z);
      seg(-L / 2, B, z, L / 2, B, z);
    }
    for (let k = 1; k <= 4; k++) {
      const y = B + (k / 4) * H;
      for (const z of [-W / 2, W / 2]) seg(-L / 2, y, z, L / 2, y, z);
      for (const x of [-L / 2, L / 2]) seg(x, y, -W / 2, x, y, W / 2);
    }
    c.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wires), new THREE.LineBasicMaterial({ color: 0x8a8e92 })));
    const rod = (len, x, y, z, rz = 0, rx = 0) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 6), steel);
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      c.add(m);
    };
    for (const z of [-W / 2, W / 2]) {
      rod(L, 0, B + H, z, Math.PI / 2);                // the rim
      rod(0.2, L / 2 + 0.07, B + H + 0.03, z, -1.0);   // up and back to the handle
      rod(L * 0.95, 0, 0.1, z * 0.8, Math.PI / 2);     // the chassis
      for (const x of [-L / 2 + 0.05, L / 2 - 0.05]) rod(B - 0.1, x, B / 2 + 0.05, z * 0.8);
    }
    for (const x of [-L / 2, L / 2]) rod(W, x, B + H, 0, 0, Math.PI / 2);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, W + 0.04, 8), new THREE.MeshStandardMaterial({ color: 0xb02a22, roughness: 0.5 }));
    handle.rotation.x = Math.PI / 2;
    handle.position.set(L / 2 + 0.15, B + H + 0.09, 0);
    c.add(handle);
    const rubber = new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.7 });
    for (const x of [-L / 2 + 0.05, L / 2 - 0.05]) {
      for (const z of [-W * 0.4, W * 0.4]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 14), rubber);
        w.rotation.x = Math.PI / 2;
        w.position.set(x, 0.05, z);
        c.add(w);
      }
    }
    // the load: black bags, a blue tarp bundle, a rolled sleeping bag
    const bag = (r, x, y, z, color, rough = 0.32) => {
      const geo = new THREE.SphereGeometry(r, 16, 12);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const k = 1 + Math.sin(p.getX(i) * 31 + p.getY(i) * 17) * 0.06 + Math.sin(p.getZ(i) * 23) * 0.05;
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.82, p.getZ(i) * k);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.05 }));
      m.position.set(x, y, z);
      c.add(m);
      return m;
    };
    bag(0.22, -0.18, B + 0.2, -0.05, 0x121214);
    bag(0.19, 0.18, B + 0.27, 0.08, 0x121214);
    bag(0.17, 0.05, B + 0.5, -0.06, 0x1b1d22);
    const bundle = bag(0.2, -0.22, B + 0.5, 0.06, 0x2f62b8, 0.6);
    bundle.material.map = tarpTex;
    bundle.scale.set(1.2, 0.8, 1);
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 14), new THREE.MeshStandardMaterial({ color: 0xc0601e, roughness: 0.8 }));
    roll.rotation.set(Math.PI / 2, 0, 0.3);
    roll.position.set(0.3, B + H + 0.1, 0);
    c.add(roll);
    return c;
  }

  // A car that burned: the paint gone, sitting on its rims.
  function burnedCar() {
    const c = new THREE.Group();
    const shellMat = new THREE.MeshStandardMaterial({ map: paintedTexture(256, 128, (g, w, h) => carPaint(g, w, h, rand)), roughness: 0.92, metalness: 0.2 });
    c.add(box(4.1, 0.6, 1.72, shellMat, 0, 0.5, 0));
    const cab = new THREE.BoxGeometry(2.1, 0.52, 1.56);
    const p = cab.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setX(i, p.getX(i) * 0.7 - 0.1);
    cab.computeVertexNormals();
    const cabin = new THREE.Mesh(cab, new THREE.MeshStandardMaterial({ color: 0x0e0c0b, roughness: 0.6, metalness: 0.3 }));
    cabin.position.set(-0.15, 1.06, 0);
    c.add(cabin);
    const rim = new THREE.MeshStandardMaterial({ color: 0x4a3426, roughness: 0.8, metalness: 0.5 });
    for (const x of [-1.35, 1.3]) {
      for (const z of [-0.8, 0.8]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.16, 16), rim);
        w.rotation.x = Math.PI / 2;
        w.position.set(x, 0.27, z);
        c.add(w);
      }
    }
    return c;
  }

  function cone(x, z, down) {
    const k = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.5, 16, 1, true), coneMat);
    body.position.y = 0.28;
    k.add(body, box(0.32, 0.03, 0.32, coneBase, 0, 0.015, 0));
    k.position.set(x, 0, z);
    if (down) { k.rotation.set(0, 0.7, Math.PI / 2 - 0.1); k.position.y = 0.15; }
    return k;
  }
}

// ---------- paint ----------

// Old asphalt: aggregate, a patch or two, oil, cracks.
function asphaltPaint(g, s, rand) {
  g.fillStyle = '#2d2c2b';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 5000; i++) {
    g.fillStyle = rand() < 0.5 ? `rgba(110,106,100,${0.2 + rand() * 0.4})` : `rgba(12,12,12,${0.3 + rand() * 0.4})`;
    g.fillRect(rand() * s, rand() * s, 1 + rand() * 2, 1 + rand() * 2);
  }
  g.fillStyle = 'rgba(20,19,18,.45)';
  for (let i = 0; i < 3; i++) g.fillRect(s * (0.1 + rand() * 0.6), s * (0.1 + rand() * 0.6), s * (0.1 + rand() * 0.2), s * (0.08 + rand() * 0.15));
  for (let i = 0; i < 6; i++) soft(g, s * (0.15 + rand() * 0.7), s * (0.15 + rand() * 0.7), s * (0.03 + rand() * 0.06), 'rgba(5,5,6,.5)');
  g.strokeStyle = 'rgba(8,8,8,.85)';
  for (let i = 0; i < 9; i++) crack(g, s * (0.2 + rand() * 0.6), s * (0.2 + rand() * 0.6), rand() * 6.28, 18 + rand() * 30, rand);
  grain(g, s, rand, 22);
}

// A soft round spot of `color`, fading to nothing at radius r.
function soft(g, x, y, r, color) {
  const o = g.createRadialGradient(x, y, 0, x, y, r);
  o.addColorStop(0, color);
  o.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  g.fillStyle = o;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

function crack(g, x, y, a, n, rand) {
  g.lineWidth = 1 + rand();
  g.beginPath();
  g.moveTo(x, y);
  for (let i = 0; i < n; i++) {
    a += (rand() - 0.5) * 0.9;
    x += Math.cos(a) * 5;
    y += Math.sin(a) * 5;
    g.lineTo(x, y);
    if (rand() < 0.08) {
      g.stroke();
      crack(g, x, y, a + (rand() < 0.5 ? 1 : -1), n / 3, rand);
      g.beginPath();
      g.moveTo(x, y);
    }
  }
  g.stroke();
}

// Sidewalk concrete: a slab with its seams, gum, stains.
function concretePaint(g, s, rand) {
  g.fillStyle = '#8c877e';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 40; i++) soft(g, rand() * s, rand() * s, 10 + rand() * 40, rand() < 0.5 ? 'rgba(40,36,32,.18)' : 'rgba(170,165,155,.18)');
  g.fillStyle = 'rgba(25,23,21,.8)';
  for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(rand() * s, rand() * s, 1 + rand() * 2, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(30,28,26,.9)';
  g.fillRect(0, 0, s, 3);
  g.fillRect(0, 0, 3, s);
  g.strokeStyle = 'rgba(30,28,26,.7)';
  crack(g, s * 0.3, s * 0.2, 1.2, 10, rand);
  grain(g, s, rand, 18);
}

// What's on the street round him, fading out at the edges.
function grimePaint(g, w, h, rand) {
  for (let i = 0; i < 14; i++) {
    const x = rand() * w, y = rand() * h;
    g.save();
    g.translate(x, y);
    g.scale(1.6, 1);
    soft(g, 0, 0, 12 + rand() * 40, `rgba(6,6,7,${(0.25 + rand() * 0.3).toFixed(2)})`);
    g.restore();
  }
  const bits = [
    ['rgba(170,164,150,.8)', 5, 7], ['rgba(150,142,126,.8)', 4, 6], ['rgba(110,40,32,.7)', 3, 5],
    ['rgba(140,142,144,.8)', 3, 5], ['rgba(200,190,170,.8)', 1, 3], ['rgba(100,76,52,.85)', 8, 10],
  ];
  for (let i = 0; i < 45; i++) {
    const [c, a, b] = bits[Math.floor(rand() * bits.length)];
    g.fillStyle = c;
    g.save();
    g.translate(rand() * w, rand() * h);
    g.rotate(rand() * Math.PI);
    g.fillRect(-a / 2, -b / 2, a + rand() * a, b);
    g.restore();
  }
  g.globalCompositeOperation = 'destination-in';
  const r = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, w / 2);
  r.addColorStop(0, 'rgba(0,0,0,1)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
}

// A puddle's outline (white = water), a few blobs run together.
function puddlePaint(g, s, rand) {
  g.fillStyle = '#000';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9; i++) {
    const x = s / 2 + (rand() - 0.5) * s * 0.45, y = s / 2 + (rand() - 0.5) * s * 0.35, r = s * (0.12 + rand() * 0.16);
    const o = g.createRadialGradient(x, y, r * 0.55, x, y, r);
    o.addColorStop(0, 'rgba(255,255,255,.9)');
    o.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = o;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

// One diamond of chain link, on nothing.
function linkPaint(g, s) {
  g.clearRect(0, 0, s, s);
  g.strokeStyle = 'rgba(220,224,228,1)';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(0, s / 2); g.lineTo(s / 2, 0); g.lineTo(s, s / 2); g.lineTo(s / 2, s); g.closePath();
  g.stroke();
}

// Tent nylon, pale (the tent's colour tints it): panel seams, dirt
// splashed up from the ground, a door facing +z, duct-tape patches.
function fabricPaint(g, s, rand) {
  g.fillStyle = '#e8e5dc';
  g.fillRect(0, 0, s, s);
  g.fillStyle = 'rgba(0,0,0,.22)';
  for (let k = 0; k < 8; k++) g.fillRect((k * s) / 8, 0, 2, s);
  const d = g.createLinearGradient(0, s * 0.45, 0, s);
  d.addColorStop(0, 'rgba(60,45,30,0)');
  d.addColorStop(1, 'rgba(60,45,30,.6)');
  g.fillStyle = d;
  g.fillRect(0, 0, s, s);
  const door = () => { g.beginPath(); g.ellipse(s * 0.25, s, s * 0.09, s * 0.55, 0, Math.PI, 2 * Math.PI); };
  g.fillStyle = 'rgba(0,0,0,.28)';
  door();
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,.35)';
  g.lineWidth = 1.5;
  door();
  g.stroke();
  for (let i = 0; i < 5; i++) {
    g.fillStyle = 'rgba(165,165,160,.95)';
    g.save();
    g.translate(rand() * s, s * (0.3 + rand() * 0.5));
    g.rotate((rand() - 0.5) * 0.8);
    g.fillRect(-10, -4, 20 + rand() * 14, 8);
    g.restore();
  }
  g.fillStyle = 'rgba(40,30,20,.18)';
  for (let i = 0; i < 18; i++) { g.beginPath(); g.arc(rand() * s, s * (0.4 + rand() * 0.6), 4 + rand() * 14, 0, 7); g.fill(); }
  grain(g, s, rand, 16);
}

// A tarp, pale (tinted per use): creases, a hem with grommets, grime.
function tarpPaint(g, s, rand) {
  g.fillStyle = '#e4e4e4';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 26; i++) {
    const x = rand() * s, y = rand() * s, a = rand() * Math.PI, l = 30 + rand() * 90;
    g.strokeStyle = rand() < 0.5 ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.2)';
    g.lineWidth = 1 + rand() * 3;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (rand() - 0.5) * 20, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  g.fillStyle = 'rgba(255,255,255,.3)';
  g.fillRect(0, 0, s, 10);
  g.fillRect(0, s - 10, s, 10);
  g.fillStyle = 'rgba(200,200,200,1)';
  for (let x = 16; x < s; x += 48) for (const y of [5, s - 5]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(50,40,30,.16)';
  for (let i = 0; i < 10; i++) { g.beginPath(); g.arc(rand() * s, rand() * s, 6 + rand() * 20, 0, 7); g.fill(); }
  grain(g, s, rand, 12);
}

function cardboardPaint(g, s, rand) {
  g.fillStyle = '#a5805a';
  g.fillRect(0, 0, s, s);
  g.fillStyle = 'rgba(80,55,30,.12)';
  for (let x = 0; x < s; x += 4) g.fillRect(x, 0, 2, s);
  g.fillStyle = 'rgba(200,170,120,.5)';
  g.fillRect(0, s * 0.48, s, 6);
  g.fillStyle = 'rgba(50,35,20,.2)';
  for (let i = 0; i < 10; i++) { g.beginPath(); g.arc(rand() * s, rand() * s, 8 + rand() * 24, 0, 7); g.fill(); }
  grain(g, s, rand, 16);
}

// The sign: TENT CITY in black marker, each stroke joining the dot font's
// dots, a little shaky.
function signPaint(g, w, h, rand) {
  g.fillStyle = '#b08a60';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(80,55,30,.15)';
  for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 2, h);
  const edge = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.6);
  edge.addColorStop(0, 'rgba(60,40,20,0)');
  edge.addColorStop(1, 'rgba(60,40,20,.45)');
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#151110';
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 7;
  const cell = 9.5;
  for (const [text, top] of [['TENT', 18], ['CITY', 96]]) {
    const { dots, cols } = dotText(text);
    const lit = new Set(dots.map(([x, y]) => `${x},${y}`));
    const left = (w - cols * cell) / 2;
    const at = (x, y) => [left + (x + 0.5) * cell + (rand() - 0.5) * 1.5, top + (y + 0.5) * cell + (rand() - 0.5) * 1.5];
    g.beginPath();
    for (const [x, y] of dots) {
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        if (!lit.has(`${x + dx},${y + dy}`)) continue;
        if (dx && dy && (lit.has(`${x + dx},${y}`) || lit.has(`${x},${y + dy}`))) continue;
        g.moveTo(...at(x, y));
        g.lineTo(...at(x + dx, y + dy));
      }
    }
    g.stroke();
  }
}

function mattressPaint(g, w, h, rand) {
  g.fillStyle = '#e2d8c0';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(120,110,90,.35)';
  g.lineWidth = 1;
  for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) { g.beginPath(); g.arc(x + 8, y + 8, 2, 0, 7); g.stroke(); }
  for (let i = 0; i < 9; i++) soft(g, rand() * w, rand() * h, 10 + rand() * 30, 'rgba(120,90,40,.4)');
}

// The drum: rust over what was blue paint, charred at the top, holes
// punched near the bottom (the fire shows through them: holesPaint).
function rustPaint(g, s, rand, holes) {
  g.fillStyle = '#5c2f1d';
  g.fillRect(0, 0, s, s);
  g.fillStyle = 'rgba(40,70,120,.55)';
  for (let i = 0; i < 14; i++) g.fillRect(rand() * s, s * (0.3 + rand() * 0.6), 10 + rand() * 40, 8 + rand() * 30);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(${Math.round(150 + rand() * 40)},${Math.round(70 + rand() * 30)},30,${(0.2 + rand() * 0.35).toFixed(2)})`;
    g.beginPath(); g.arc(rand() * s, rand() * s, 3 + rand() * 18, 0, 7); g.fill();
  }
  const char = g.createLinearGradient(0, 0, 0, s * 0.45);
  char.addColorStop(0, 'rgba(10,8,7,.95)');
  char.addColorStop(1, 'rgba(10,8,7,0)');
  g.fillStyle = char;
  g.fillRect(0, 0, s, s);
  g.fillStyle = 'rgba(90,40,20,.35)';
  for (let i = 0; i < 30; i++) g.fillRect(rand() * s, rand() * s * 0.6, 2, 20 + rand() * 60);
  g.fillStyle = '#070505';
  for (const [u, v, r] of holes) { g.beginPath(); g.arc(u * s, v * s, r, 0, 7); g.fill(); }
  grain(g, s, rand, 20);
}

function holesPaint(g, s, holes) {
  g.fillStyle = '#000';
  g.fillRect(0, 0, s, s);
  for (const [u, v, r] of holes) {
    const o = g.createRadialGradient(u * s, v * s, 0, u * s, v * s, r);
    o.addColorStop(0, '#ffd080');
    o.addColorStop(0.7, '#ff7a20');
    o.addColorStop(1, '#401000');
    g.fillStyle = o;
    g.beginPath(); g.arc(u * s, v * s, r, 0, 7); g.fill();
  }
}

// A flame: three tongues of soft discs stacked upwards, the middle one
// tallest, adding up to near white at the root.
function flamePaint(g, w, h) {
  g.globalCompositeOperation = 'lighter';
  for (const [cx, tall, lean] of [[0.5, 1, 0], [0.3, 0.62, -0.12], [0.7, 0.72, 0.1]]) {
    for (let i = 0; i < 14; i++) {
      const k = i / 14;
      const x = w * (cx + lean * k), y = h * (0.92 - k * 0.8 * tall), r = w * 0.3 * (1 - k * 0.9) * (0.6 + 0.4 * tall);
      const o = g.createRadialGradient(x, y, 0, x, y, r);
      o.addColorStop(0, `rgba(255,${Math.round(110 + k * 90)},${Math.round(30 + k * 30)},${(0.32 - k * 0.12).toFixed(2)})`);
      o.addColorStop(1, 'rgba(255,90,20,0)');
      g.fillStyle = o;
      g.fillRect(0, 0, w, h);
    }
  }
  g.globalCompositeOperation = 'source-over';
}

// The searchlight's beam: bright at the lamp, gone by the ground.
function beamPaint(g, w, h) {
  const o = g.createLinearGradient(0, 0, 0, h);
  o.addColorStop(0, 'rgba(255,255,255,.55)');
  o.addColorStop(0.5, 'rgba(255,255,255,.18)');
  o.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = o;
  g.fillRect(0, 0, w, h);
}

function carPaint(g, w, h, rand) {
  g.fillStyle = '#272321';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = rand() < 0.6 ? `rgba(${Math.round(110 + rand() * 40)},${Math.round(50 + rand() * 20)},25,.45)` : 'rgba(150,146,138,.35)';
    g.beginPath(); g.arc(rand() * w, rand() * h, 3 + rand() * 16, 0, 7); g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,.6)';
  g.fillRect(w * 0.3, h * 0.15, 2, h * 0.7);
  g.fillRect(w * 0.55, h * 0.15, 2, h * 0.7);
  const soot = g.createLinearGradient(0, 0, 0, h);
  soot.addColorStop(0, 'rgba(5,4,4,.7)');
  soot.addColorStop(1, 'rgba(5,4,4,0)');
  g.fillStyle = soot;
  g.fillRect(0, 0, w, h);
}

function conePaint(g, s) {
  g.fillStyle = '#e8601c';
  g.fillRect(0, 0, s, s);
  g.fillStyle = '#e8e6e0';
  g.fillRect(0, s * 0.3, s, s * 0.12);
  g.fillRect(0, s * 0.55, s, s * 0.1);
  const d = g.createLinearGradient(0, s * 0.6, 0, s);
  d.addColorStop(0, 'rgba(40,30,20,0)');
  d.addColorStop(1, 'rgba(40,30,20,.55)');
  g.fillStyle = d;
  g.fillRect(0, 0, s, s);
}

// The sky, 70 x 26 m, from 4 m below the horizon: smog lit from below, a
// dull red sun, smoke from fires far off, the downtown towers, palms. A
// phone sees it from about 6 to 9 m up, over the fence and the freeway.
function skyPaint(g, w, h, rand) {
  const Y = (m) => h - ((m + 4) / 26) * h;            // metres up → canvas row
  const X = (m) => w / 2 + (m / 70) * w;              // metres across → column
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0b0709');
  sky.addColorStop(0.3, '#2a140f');
  sky.addColorStop(0.5, '#6a2e19');
  sky.addColorStop(0.62, '#b2522a');
  sky.addColorStop(0.72, '#c9652e');
  sky.addColorStop(1, '#3a1a10');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  // the sun, low and red through the smog
  const sx = X(3.5), sy = Y(8.6), sr = (1.1 / 70) * w;
  soft(g, sx, sy, sr * 6, 'rgba(255,130,60,.4)');
  g.fillStyle = 'rgba(245,120,64,.9)';
  g.beginPath(); g.arc(sx, sy, sr, 0, 7); g.fill();
  // smoke rising from the horizon, leaning with the wind, a fire's glow at its foot
  for (const [mx, top] of [[-22, 16], [-7, 13], [13, 17], [27, 12]]) {
    soft(g, X(mx), Y(4.5), w * 0.05, 'rgba(255,120,40,.5)');
    for (let i = 0; i < 26; i++) {
      const k = i / 25;
      soft(g, X(mx + k * k * 9), Y(4 + k * (top - 4)), ((0.8 + k * 3.2) / 70) * w, `rgba(24,14,12,${(0.34 - k * 0.2).toFixed(2)})`);
    }
  }
  // the city: low blocks all along, the towers downtown, a few windows lit
  const city = '#1c0e0c';
  g.fillStyle = city;
  for (let m = -36; m < 36; m += 0.8 + rand() * 2.2) g.fillRect(X(m), Y(4.5 + rand() * 2.2), ((1.5 + rand() * 2) / 70) * w, h);
  const towers = [[-11, 2.4, 11], [-8.2, 1.8, 8.6], [-6, 2.6, 13], [-3.2, 1.6, 8], [-1.2, 2.2, 10.5], [1.8, 1.7, 7.8], [5.4, 2.4, 12], [8, 1.5, 9], [-15, 1.6, 7.6], [11, 1.8, 8.2]];
  for (const [mx, mw, mh] of towers) {
    g.fillStyle = city;
    g.fillRect(X(mx), Y(mh), (mw / 70) * w, h);
    g.fillStyle = 'rgba(255,170,80,.6)';
    for (let i = 0; i < mh * 3; i++) if (rand() < 0.2) g.fillRect(X(mx + 0.2 + rand() * (mw - 0.4)), Y(5 + rand() * (mh - 5.5)), 1, 1);
    if (mh > 10) { g.fillStyle = '#ff3020'; g.fillRect(X(mx + mw / 2) - 1, Y(mh) - 2, 2, 2); }
  }
  // the freeway on its pillars, a few lamps still on
  g.fillStyle = '#160b09';
  g.fillRect(0, Y(5.5), w, Y(4.9) - Y(5.5));
  for (let m = -34; m < 35; m += 4.5) g.fillRect(X(m), Y(4.9), (0.5 / 70) * w, Y(3) - Y(4.9));
  for (let m = -33; m < 35; m += 6.5) {
    g.fillStyle = '#160b09';
    g.fillRect(X(m), Y(6.3), 1, Y(5.5) - Y(6.3));
    if (rand() < 0.65) soft(g, X(m), Y(6.3), 5, 'rgba(255,170,70,.95)');
  }
  // haze over the city's foot
  const haze = g.createLinearGradient(0, Y(9), 0, Y(4.5));
  haze.addColorStop(0, 'rgba(170,74,36,0)');
  haze.addColorStop(1, 'rgba(170,74,36,.6)');
  g.fillStyle = haze;
  g.fillRect(0, Y(9), w, Y(4.5) - Y(9));
  // palms, nearer and darker: a thin trunk, a burst of drooping fronds
  g.strokeStyle = g.fillStyle = '#0e0706';
  for (const [mx, mh] of [[-30, 8.2], [-25.5, 9], [-19, 7.6], [-13.2, 8.8], [-9.6, 7.4], [-4.4, 8.6], [-2.2, 7.6], [3.0, 9.0], [7.4, 7.8], [13.5, 9.2], [19.4, 8], [24.6, 8.8], [31, 7.8]]) {
    const bx = X(mx), by = Y(4), tx = X(mx + (rand() - 0.5) * 0.8), ty = Y(mh);
    g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + (tx - bx) * 0.2 + 3, (by + ty) / 2, tx, ty); g.stroke();
    g.lineWidth = 3;
    for (let k = 0; k < 11; k++) {
      const a = -Math.PI + (k / 10) * Math.PI + (rand() - 0.5) * 0.3, l = 12 + rand() * 7;
      g.beginPath();
      g.moveTo(tx, ty);
      g.quadraticCurveTo(tx + Math.cos(a) * l * 0.6, ty + Math.sin(a) * l * 0.6 - 2, tx + Math.cos(a) * l, ty + Math.sin(a) * l * 0.5 + l * 0.45);
      g.stroke();
    }
    g.beginPath(); g.arc(tx, ty, 3.5, 0, 7); g.fill();
  }
}

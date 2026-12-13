// The chest print.
//
// A 2D canvas holds the artwork. A projected "decal" mesh shows it on the
// shirt: the body's own front-chest triangles are copied once, with new
// texture coordinates from a straight-on projection. The copy keeps the
// body's skin weights and shares its skeleton, so the print bends with the
// shirt as the character breathes and moves.
import * as THREE from 'three';
import { drawGraphic } from './graphics.js';

// Print area, measured from the skeleton so it fits any body.
export const PRINT = {
  width: 1.2,      // print square side, as a share of shoulder width
  lift: -0.5,      // centre height: 0 = chest bone, 1 = neck bone (below 0 = lower)
  facing: 0.25,    // how squarely a triangle must face forward to take print
};

const SIZE = 1024;   // canvas pixels
const MARGIN = 0.06; // transparent border, so the clamped edge never smears

export function createPrint() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 4;

  let items = [];
  let pop = null; // {start} while a newly worn graphic springs in

  function draw(popScale = 1) {
    ctx.clearRect(0, 0, SIZE, SIZE);
    const area = SIZE * (1 - MARGIN * 2);
    for (const it of items) {
      if (!it.k) continue;
      ctx.save();
      ctx.translate(SIZE * MARGIN + it.x * area, SIZE * MARGIN + it.y * area);
      ctx.rotate((it.r * Math.PI) / 180);
      const s = (area / 2) * it.s * popScale;
      ctx.scale(s, s);
      drawGraphic(ctx, it.k);
      ctx.restore();
    }
    texture.needsUpdate = true;
  }

  return {
    texture,
    get items() { return items; },
    // Step 2: one graphic at a time, centred. Step 3 adds moving and sizing.
    wear(k) {
      items = k ? [{ k, x: 0.5, y: 0.5, s: 0.9, r: 0 }] : [];
      pop = k ? { start: performance.now() } : null;
      draw(k ? 0.6 : 1);
    },
    update(now) {
      if (!pop) return;
      const t = Math.min(1, (now - pop.start) / 280);
      // Ease out with a little overshoot: 0.6 → ~1.06 → 1.
      const e = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
      draw(0.6 + 0.4 * e);
      if (t === 1) pop = null;
    },
  };
}

// Builds the print mesh on the given skinned body, from the pose it is in
// now (the idle pose, as the player sees it). Projecting from the rest pose
// instead tears the print where the shirt creases differently.
// Returns a SkinnedMesh to add to the scene (it places itself beside the body).
export function createChestDecal(body, texture, space) {
  const sk = body.skeleton;
  // "space" is the character's own frame: Y up, facing +Z, in metres.
  space.updateMatrixWorld(true);
  sk.update();
  const toSpace = space.matrixWorld.clone().invert();
  const bone = (name) => {
    const b = sk.bones.find((x) => x.name === name);
    if (!b) throw new Error(`The model has no ${name} bone`);
    return b.getWorldPosition(new THREE.Vector3()).applyMatrix4(toSpace);
  };
  const chest = bone('spine_03'), neck = bone('neck_01');
  const armL = bone('upperarm_l'), armR = bone('upperarm_r');

  const shoulders = armL.distanceTo(armR);
  const side = shoulders * PRINT.width;
  const cx = (armL.x + armR.x) / 2;
  const cy = THREE.MathUtils.lerp(chest.y, neck.y, PRINT.lift);
  const zBack = chest.z;                 // nothing behind the spine
  const zFront = chest.z + shoulders;    // nothing far in front (props)

  const geo = body.geometry;
  const pos = geo.attributes.position, nrm = geo.attributes.normal;
  const skI = geo.attributes.skinIndex, skW = geo.attributes.skinWeight;
  const index = geo.index;
  const triCount = index ? index.count / 3 : pos.count / 3;
  const at = (t, c) => (index ? index.getX(t * 3 + c) : t * 3 + c);

  // Posed position of a vertex in the character's frame, computed once each.
  const toLocal = new THREE.Matrix4().multiplyMatrices(toSpace, body.matrixWorld);
  const posed = new Float32Array(pos.count * 3);
  const done = new Uint8Array(pos.count);
  const tmp = new THREE.Vector3();
  const posedAt = (i, target) => {
    if (!done[i]) {
      body.getVertexPosition(i, tmp).applyMatrix4(toLocal);
      posed[i * 3] = tmp.x; posed[i * 3 + 1] = tmp.y; posed[i * 3 + 2] = tmp.z;
      done[i] = 1;
    }
    return target.set(posed[i * 3], posed[i * 3 + 1], posed[i * 3 + 2]);
  };

  const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
  const out = { pos: [], nrm: [], uv: [], si: [], sw: [] };
  const raw = new THREE.Vector3();
  for (let t = 0; t < triCount; t++) {
    let inBox = false, ok = true;
    const u = [], v = [];
    for (let c = 0; c < 3; c++) {
      posedAt(at(t, c), p[c]);
      if (p[c].z < zBack || p[c].z > zFront) { ok = false; break; }
      u[c] = (p[c].x - cx) / side + 0.5;
      v[c] = (p[c].y - cy) / side + 0.5;
      if (u[c] > -0.02 && u[c] < 1.02 && v[c] > -0.02 && v[c] < 1.02) inBox = true;
    }
    if (!ok || !inBox) continue;
    n.crossVectors(e1.subVectors(p[1], p[0]), e2.subVectors(p[2], p[0])).normalize();
    if (n.z < PRINT.facing) continue;
    for (let c = 0; c < 3; c++) {
      const i = at(t, c);
      raw.fromBufferAttribute(pos, i); out.pos.push(raw.x, raw.y, raw.z);
      raw.fromBufferAttribute(nrm, i); out.nrm.push(raw.x, raw.y, raw.z);
      out.uv.push(u[c], v[c]);
      out.si.push(skI.getX(i), skI.getY(i), skI.getZ(i), skI.getW(i));
      out.sw.push(skW.getX(i), skW.getY(i), skW.getZ(i), skW.getW(i));
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out.si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(out.sw, 4));

  const mat = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    roughness: 0.85,
    metalness: 0,
    depthWrite: false,
    polygonOffset: true,            // sit on the shirt without flicker
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

  const decal = new THREE.SkinnedMesh(g, mat);
  decal.name = 'chest-print';
  decal.frustumCulled = false;
  decal.renderOrder = 1;
  decal.position.copy(body.position);
  decal.quaternion.copy(body.quaternion);
  decal.scale.copy(body.scale);
  body.parent.add(decal);
  decal.bind(sk, body.bindMatrix);
  decal.userData.triangles = out.pos.length / 9;
  return decal;
}

// The chest print.
//
// A 2D canvas holds the artwork. A projected "decal" mesh shows it on the
// shirt: the body's own front-chest triangles are copied once, with new
// texture coordinates from a straight-on projection. The copy keeps the
// body's skin weights and shares its skeleton, so the print bends with the
// shirt as the character breathes and moves.
import * as THREE from 'three';
import { drawPiece, PARTS, PART_BOX, pieceRect, stacked, designsReady } from './graphics.js';

// Print area, measured from the skeleton so it fits any body.
export const PRINT = {
  width: 1.45,     // print square side, as a share of shoulder width
  lift: -0.75,     // centre height: 0 = chest bone, 1 = neck bone (below 0 = lower)
  facing: -0.2,    // how squarely a triangle must face forward to take print
};

const SIZE = 1024;   // canvas pixels while designing
const SHARP = 2048;  // and in the order review, where the camera is close
const MARGIN = 0.06; // transparent border, so the clamped edge never smears
export const PRINT_SPAN = 1 - MARGIN * 2;   // the share of the print's square the unit box takes

export function createPrint() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 8;           // the chest curves away from the camera
  let size = SIZE;

  // Which design's piece sits in each fixed slot (null = empty).
  const slots = { upper: null, center: null, bottom: null };
  const pops = {};          // part -> start time, while a new piece springs in
  let glow = null;          // {part, start}: outline of the part being chosen
  let dirty = true;
  designsReady.then(() => { dirty = true; });    // the artwork arrives after the start

  // 0.82 → overshoot → 1 in 300 ms.
  const popScale = (t) => 0.82 + 0.18 * (1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2);

  function draw(now) {
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(size / 2, size / 2);
    const half = (size * (1 - MARGIN * 2)) / 2;   // unit box -1..1 → canvas
    ctx.scale(half, half);
    // The picture first, the two lines over it; a new piece springs in
    // from its own centre.
    for (const part of stacked(slots)) {
      const id = slots[part];
      ctx.save();
      if (pops[part] != null) {
        const t = Math.min(1, (now - pops[part]) / 300);
        const k = popScale(t);
        const [x, y, w, h] = pieceRect(id, part);
        const cx = x + w / 2, cy = y + h / 2;
        ctx.translate(cx, cy); ctx.scale(k, k); ctx.translate(-cx, -cy);
        if (t === 1) delete pops[part];
      }
      drawPiece(ctx, id, part);
      ctx.restore();
    }
    if (glow) {
      // Visible for 0.7 s, then fades out over 0.6 s.
      const t = (now - glow.start) / 1000;
      const a = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.6);
      const [x, y, w, h] = PART_BOX[glow.part];
      const pad = 0.03;
      ctx.save();
      ctx.globalAlpha = 0.85 * a;
      ctx.setLineDash([0.06, 0.045]);
      ctx.lineWidth = 0.022;
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(Math.max(-0.97, x - pad), Math.max(-0.97, y - pad),
        Math.min(1.94, w + 2 * pad), Math.min(1.94, h + 2 * pad), 0.06);
      ctx.stroke();
      ctx.restore();
      if (a === 0) glow = null;
    }
    ctx.restore();
    texture.needsUpdate = true;
  }

  return {
    texture,
    slots,
    setPiece(part, id) {
      if (slots[part] === id) return;
      slots[part] = id;
      if (id) pops[part] = performance.now();
      dirty = true;
    },
    popAll() {
      const now = performance.now();
      for (const part of PARTS) if (slots[part]) pops[part] = now;
      dirty = true;
    },
    pop(part) {
      if (slots[part]) pops[part] = performance.now();
      dirty = true;
    },
    // Twice the pixels for the close-up review; back to normal for designing.
    setSharp(on) {
      const want = on ? SHARP : SIZE;
      if (want === size) return;
      size = canvas.width = canvas.height = want;
      texture.dispose();            // a new size needs a new GPU texture
      dirty = true;
    },
    highlight(part) {
      glow = { part, start: performance.now() };
      dirty = true;
    },
    // Redraws only while something changes or animates.
    update(now) {
      if (!dirty && !glow && !Object.keys(pops).length) return;
      dirty = false;
      draw(now);
    },
  };
}

// Builds the print mesh on the given skinned body, from the pose it is in
// now (the idle pose, as the player sees it). Projecting from the rest pose
// instead tears the print where the shirt creases differently.
// Returns a SkinnedMesh to add to the scene (it places itself beside the body).
// The print on one side of the shirt: 'front' (the chest) or 'back'. The
// back is the same square seen from behind, so its picture is mirrored in x:
// a design reads the right way round on both sides.
export function createChestDecal(body, texture, space) {
  return createPrintDecal(body, texture, space, 'front');
}

export function createPrintDecal(body, texture, space, which = 'front') {
  const back = which === 'back';
  const dir = back ? -1 : 1;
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
  // Only the half of the body on this side of the spine, and nothing far
  // out (props).
  const zBack = back ? chest.z - shoulders : chest.z;
  const zFront = back ? chest.z : chest.z + shoulders;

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
  let zSum = 0;
  const raw = new THREE.Vector3();
  for (let t = 0; t < triCount; t++) {
    let inBox = false, ok = true;
    const u = [], v = [];
    for (let c = 0; c < 3; c++) {
      posedAt(at(t, c), p[c]);
      if (p[c].z < zBack || p[c].z > zFront) { ok = false; break; }
      u[c] = (dir * (p[c].x - cx)) / side + 0.5;
      v[c] = (p[c].y - cy) / side + 0.5;
      if (u[c] > -0.02 && u[c] < 1.02 && v[c] > -0.02 && v[c] < 1.02) inBox = true;
    }
    if (!ok || !inBox) continue;
    n.crossVectors(e1.subVectors(p[1], p[0]), e2.subVectors(p[2], p[0])).normalize();
    if (dir * n.z < PRINT.facing) continue;
    zSum += p[0].z + p[1].z + p[2].z;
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
  decal.name = `${which}-print`;
  decal.userData.side = which;
  decal.frustumCulled = false;
  decal.renderOrder = 1;
  decal.position.copy(body.position);
  decal.quaternion.copy(body.quaternion);
  decal.scale.copy(body.scale);
  body.parent.add(decal);
  decal.bind(sk, body.bindMatrix);
  decal.userData.triangles = out.pos.length / 9;
  // Where the print is, for the camera: its centre on the shirt, in world
  // space, and the side of its square, in metres, once this side is turned
  // to the camera (half a turn round the character's Y axis for the back).
  const zMid = out.pos.length ? zSum / (out.pos.length / 3) : chest.z;
  decal.userData.focus = {
    center: space.localToWorld(new THREE.Vector3(dir * cx, cy, dir * zMid)),
    size: side * new THREE.Vector3().setFromMatrixScale(space.matrixWorld).x,
  };
  return decal;
}

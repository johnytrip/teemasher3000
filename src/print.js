// The chest print.
//
// A 2D canvas holds the artwork. A projected "decal" mesh shows it on the
// shirt: the body's own front-chest triangles are copied once, with new
// texture coordinates from a straight-on projection. The copy keeps the
// body's skin weights and shares its skeleton, so the print bends with the
// shirt as the character breathes and moves.
import * as THREE from 'three';
import { drawPiece, PARTS, PART_BOX, pieceRect, stacked, designsReady } from './graphics.js';

// Print area. Measured on the shirt itself when it can be (printLayout);
// otherwise from the skeleton, with width and lift.
const PRINT = {
  fill: 0.62,      // the artwork's height: at most this share of the shirt's, collar to hem
  fillWidth: 1.15, // its width: at most this many times the shirt's middle panel (the
                   // part the arms don't pull), so it reaches just onto the sides
  width: 1.45,     // (skeleton fallback) print square side, as a share of shoulder width
  lift: -0.75,     // (skeleton fallback) centre height: 0 = chest bone, 1 = neck bone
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
// The body in its idle pose, in the character's own frame ("space": Y up,
// facing +Z, in metres): bone positions, and each vertex's posed position,
// computed once when first asked for.
function posedBody(body, space) {
  const sk = body.skeleton;
  space.updateMatrixWorld(true);
  sk.update();
  const toSpace = space.matrixWorld.clone().invert();
  const bone = (name) => {
    const b = sk.bones.find((x) => x.name === name);
    if (!b) throw new Error(`The model has no ${name} bone`);
    return b.getWorldPosition(new THREE.Vector3()).applyMatrix4(toSpace);
  };
  const count = body.geometry.attributes.position.count;
  const toLocal = new THREE.Matrix4().multiplyMatrices(toSpace, body.matrixWorld);
  const posed = new Float32Array(count * 3);
  const done = new Uint8Array(count);
  const tmp = new THREE.Vector3();
  const at = (i, target) => {
    if (!done[i]) {
      body.getVertexPosition(i, tmp).applyMatrix4(toLocal);
      posed[i * 3] = tmp.x; posed[i * 3 + 1] = tmp.y; posed[i * 3 + 2] = tmp.z;
      done[i] = 1;
    }
    return target.set(posed[i * 3], posed[i * 3 + 1], posed[i * 3 + 2]);
  };
  const chest = bone('spine_03'), neck = bone('neck_01');
  const armL = bone('upperarm_l'), armR = bone('upperarm_r');
  return { count, at, chest, neck, shoulders: armL.distanceTo(armR), midX: (armL.x + armR.x) / 2 };
}

// Where the print goes on each side, measured on the shirt (`shirt`: per
// vertex, 1 = the shirt's body, 2 = a sleeve; from tee.js), at points about a
// centimetre apart over its triangles (shirtPoints), so a low-poly shirt with
// few corners measures as well as a dense one. On each side, the collar and
// the hem are the highest and lowest shirt down its middle (but for the last
// half per cent either way, so a stray point can't move the print), and its
// width is the body's (no sleeves) halfway down. The artwork's box (every piece's
// place together, so it never jumps as pieces change) is
// centred between collar and hem and across the shirt, PRINT.fill of the
// shirt's height and at most PRINT.fillWidth of its width. Both sides take
// the same size, the smaller fit. Returns { front, back }: each the print
// square's centre (cx, cy) and side, in metres, and the torso the camera
// frames when it zooms in (collar to hem, shoulder to shoulder); null if
// it can't measure.
export function printLayout(body, space, shirt) {
  if (!shirt) return null;
  const pb = posedBody(body, space);
  const art = PARTS.reduce((b, p) => {
    const [x, y, w, h] = PART_BOX[p];
    return [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x + w), Math.max(b[3], y + h)];
  }, [Infinity, Infinity, -Infinity, -Infinity]);
  const artW = art[2] - art[0], artH = art[3] - art[1];
  const artX = (art[0] + art[2]) / 2, artY = (art[1] + art[3]) / 2;   // y points down
  const half = PRINT_SPAN / 2;                     // metres per unit, per metre of side

  const pts = shirtPoints(body, pb, shirt);
  const sides = {};
  for (const [name, dir] of [['front', 1], ['back', -1]]) {
    const middle = [], all = [];
    for (let k = 0; k < pts.length; k += 4) {
      const x = pts[k], y = pts[k + 1], z = pts[k + 2];
      if (dir * (z - pb.chest.z) <= 0) continue;            // the other side
      if (Math.abs(x - pb.midX) < pb.shoulders * 0.1) middle.push(y);
      if (pts[k + 3] === 1) all.push([x, y]);
    }
    if (middle.length < 20) return null;
    middle.sort((a, b) => a - b);
    const top = middle[Math.floor(middle.length * 0.995)], bottom = middle[Math.floor(middle.length * 0.005)];
    const height = top - bottom, mid = (top + bottom) / 2;
    const xs = all.filter(([, y]) => Math.abs(y - mid) < height * 0.08).map(([x]) => x).sort((a, b) => a - b);
    if (xs.length < 20) return null;
    const x0 = xs[Math.floor(xs.length * 0.02)], x1 = xs[Math.floor(xs.length * 0.98)];
    const width = Math.max(x1 - x0, pb.shoulders);    // the shoulders are wider than the waist
    sides[name] = { dir, mid, x: (x0 + x1) / 2, torso: { top, bottom, x: (x0 + x1) / 2, width }, side: Math.min(
      (PRINT.fill * height) / (artH * half),
      (PRINT.fillWidth * (x1 - x0)) / (artW * half),
    ) };
  }
  const side = Math.min(sides.front.side, sides.back.side);
  const unit = side * half;
  const place = ({ dir, mid, x, torso }) => ({ cx: x - dir * artX * unit, cy: mid + artY * unit, side, torso });
  return { front: place(sides.front), back: place(sides.back) };
}

// Points spread over the shirt's triangles in the idle pose, about a
// centimetre apart: x, y, z and the kind (1 = body, 2 = sleeve), four numbers
// a point. A triangle with any sleeve corner counts as sleeve.
function shirtPoints(body, pb, shirt) {
  const index = body.geometry.index;
  const triCount = index ? index.count / 3 : pb.count / 3;
  const at = (t, c) => (index ? index.getX(t * 3 + c) : t * 3 + c);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const out = [];
  for (let t = 0; t < triCount; t++) {
    const i0 = at(t, 0), i1 = at(t, 1), i2 = at(t, 2);
    if (!shirt[i0] || !shirt[i1] || !shirt[i2]) continue;
    const kind = Math.max(shirt[i0], shirt[i1], shirt[i2]);
    pb.at(i0, a); pb.at(i1, b); pb.at(i2, c);
    const n = Math.min(12, Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.01)));
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n - i; j++) {
        const wb = i / n, wc = j / n, wa = 1 - wb - wc;
        out.push(wa * a.x + wb * b.x + wc * c.x, wa * a.y + wb * b.y + wc * c.y, wa * a.z + wb * b.z + wc * c.z, kind);
      }
    }
  }
  return out;
}

// The print on one side of the shirt: 'front' (the chest) or 'back'. The
// back is the same square seen from behind, so its picture is mirrored in x:
// a design reads the right way round on both sides. `layout` is
// printLayout's answer; without it, the print is placed from the skeleton.
export function createPrintDecal(body, texture, space, which = 'front', layout = null) {
  const back = which === 'back';
  const dir = back ? -1 : 1;
  const sk = body.skeleton;
  const pb = posedBody(body, space);
  const { chest, neck, shoulders } = pb;
  const fit = layout?.[which];
  const side = fit ? fit.side : shoulders * PRINT.width;
  const cx = fit ? fit.cx : pb.midX;
  const cy = fit ? fit.cy : THREE.MathUtils.lerp(chest.y, neck.y, PRINT.lift);
  // Only triangles whose middle is on this side of the spine, and nothing
  // far out.
  const zBack = back ? chest.z - shoulders : chest.z;
  const zFront = back ? chest.z : chest.z + shoulders;

  const geo = body.geometry;
  const pos = geo.attributes.position, nrm = geo.attributes.normal;
  const skI = geo.attributes.skinIndex, skW = geo.attributes.skinWeight;
  const index = geo.index;
  const triCount = index ? index.count / 3 : pos.count / 3;
  const at = (t, c) => (index ? index.getX(t * 3 + c) : t * 3 + c);

  const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
  const out = { pos: [], nrm: [], uv: [], si: [], sw: [] };
  let zSum = 0;
  const raw = new THREE.Vector3();
  for (let t = 0; t < triCount; t++) {
    let inBox = false;
    const u = [], v = [];
    for (let c = 0; c < 3; c++) {
      pb.at(at(t, c), p[c]);
      u[c] = (dir * (p[c].x - cx)) / side + 0.5;
      v[c] = (p[c].y - cy) / side + 0.5;
      if (u[c] > -0.02 && u[c] < 1.02 && v[c] > -0.02 && v[c] < 1.02) inBox = true;
    }
    const zMiddle = (p[0].z + p[1].z + p[2].z) / 3;
    if (!inBox || zMiddle < zBack || zMiddle > zFront) continue;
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
  // With a measured shirt, the torso too: its centre, height and width.
  const zMid = out.pos.length ? zSum / (out.pos.length / 3) : chest.z;
  const scale = new THREE.Vector3().setFromMatrixScale(space.matrixWorld).x;
  decal.userData.focus = {
    center: space.localToWorld(new THREE.Vector3(dir * cx, cy, dir * zMid)),
    size: side * scale,
  };
  const torso = fit?.torso;
  if (torso) {
    decal.userData.focus.torso = {
      center: space.localToWorld(new THREE.Vector3(dir * torso.x, (torso.top + torso.bottom) / 2, dir * zMid)),
      size: (torso.top - torso.bottom) * scale,
      width: torso.width * scale,
    };
  }
  return decal;
}

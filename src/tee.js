// T-shirt colour.
//
// The shirt is painted into the model's texture, so it can't simply be
// recoloured. Instead a mask marks the shirt in texture space:
//   1. triangles driven mostly by torso, shoulder or upper-arm bones are
//      drawn into a mask the size of the texture (texture space);
//   2. in the shader, a pixel only counts if it is also dark and neutral
//      grey, like the original shirt (this keeps skin, denim, shoes out).
// Masked pixels take the new colour, scaled by how light the original pixel
// was relative to the shirt's average, so folds and shading survive.
import * as THREE from 'three';

export const COLOURS = [
  { id: 'black', name: 'Black', hex: null },        // the original texture
  { id: 'cream', name: 'Cream', hex: '#ece3cf' },
  { id: 'olive', name: 'Olive', hex: '#4b5532' },
];

// The hem hangs over the hips, so pelvis and thighs count too, but only above
// the shorts: the model is one welded mesh, so the shirt can't be told apart
// by connectivity. Measured on this model (mesh units, before scaling): the
// hip triangles are charcoal down to y ≈ -0.02 and blue denim below -0.03.
const SHIRT_BONES = /^(spine_0[123]|clavicle_[lr]|upperarm_[lr]|neck_01|pelvis|thigh_[lr])$/;
const HIP_BONES = /^(pelvis|thigh_[lr])$/;
const SLEEVE_BONES = /^(clavicle_[lr]|upperarm_[lr])$/;
const HEM_CUT = -0.03;
const MASK_SIZE = 2048;

export function createTeeColour(body) {
  const mat = body.material;
  const map = mat.map;
  if (!map?.image) return null;

  // --- read the texture's pixels, to measure the shirt's own colour ---
  const img = map.image;
  const W = img.width, H = img.height;
  const src = document.createElement('canvas');
  src.width = W; src.height = H;
  const sctx = src.getContext('2d', { willReadFrequently: true });
  sctx.drawImage(img, 0, 0);
  const px = sctx.getImageData(0, 0, W, H).data;
  const texel = (u, v) => {
    // glTF textures are not flipped: v = 0 is the top row.
    const x = Math.min(W - 1, Math.max(0, Math.floor(u * W)));
    const y = Math.min(H - 1, Math.max(0, Math.floor(v * H)));
    const i = (y * W + x) * 4;
    return [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255];
  };
  const isShirtGrey = ([r, g, b]) => {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    // Neutral: little tint relative to brightness, or almost none at all
    // (very dark pixels have a noisy relative tint).
    return mx < 0.42 && ((mx - mn) / Math.max(mx, 1e-3) < 0.3 || mx - mn < 0.05);
  };

  // --- the mask: triangles on shirt bones, drawn in texture space ---
  const geo = body.geometry;
  const uv = geo.attributes.uv, skI = geo.attributes.skinIndex, skW = geo.attributes.skinWeight;
  const index = geo.index;
  const bones = body.skeleton.bones;
  const shirtBone = bones.map((b) => SHIRT_BONES.test(b.name));
  const hipBone = bones.map((b) => HIP_BONES.test(b.name));
  const sleeveBone = bones.map((b) => SLEEVE_BONES.test(b.name));
  // Which vertices are shirt, for the print's layout (print.js):
  // 1 = the shirt's body, 2 = a sleeve.
  const shirt = new Uint8Array(geo.attributes.position.count);
  const pos = geo.attributes.position;
  const triCount = index ? index.count / 3 : geo.attributes.position.count / 3;
  const at = (t, c) => (index ? index.getX(t * 3 + c) : t * 3 + c);

  const mask = document.createElement('canvas');
  mask.width = mask.height = MASK_SIZE;
  const m = mask.getContext('2d');
  m.fillStyle = '#000';
  m.fillRect(0, 0, MASK_SIZE, MASK_SIZE);
  m.fillStyle = m.strokeStyle = '#fff';
  m.lineWidth = 4;                                  // dilation, to cover texture seams
  m.lineJoin = 'round';
  m.beginPath();

  const lums = [];
  const dominant = (i) => {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) {
      const w = skW.getComponent(i, k);
      if (w > bw) { bw = w; best = skI.getComponent(i, k); }
    }
    return best;
  };
  for (let t = 0; t < triCount; t++) {
    const a = at(t, 0), b = at(t, 1), c = at(t, 2);
    if (!shirtBone[dominant(a)] || !shirtBone[dominant(b)] || !shirtBone[dominant(c)]) continue;
    const u0 = uv.getX(a), v0 = uv.getY(a), u1 = uv.getX(b), v1 = uv.getY(b), u2 = uv.getX(c), v2 = uv.getY(c);
    const col = texel((u0 + u1 + u2) / 3, (v0 + v1 + v2) / 3);
    if (!isShirtGrey(col)) continue;
    if (hipBone[dominant(a)] || hipBone[dominant(b)] || hipBone[dominant(c)]) {
      const y = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
      if (y < HEM_CUT || col[2] - col[0] > 0.07) continue;   // shorts, or blue denim
    }
    for (const i of [a, b, c]) shirt[i] = sleeveBone[dominant(i)] ? 2 : 1;
    if (lums.length < 20000) lums.push(0.2126 * col[0] + 0.7152 * col[1] + 0.0722 * col[2]);
    m.moveTo(u0 * MASK_SIZE, v0 * MASK_SIZE);
    m.lineTo(u1 * MASK_SIZE, v1 * MASK_SIZE);
    m.lineTo(u2 * MASK_SIZE, v2 * MASK_SIZE);
    m.closePath();
  }
  m.fill();
  m.stroke();
  lums.sort((x, y) => x - y);
  const ref = lums.length ? lums[Math.floor(lums.length / 2)] : 0.15;  // the shirt's median lightness

  const maskTex = new THREE.CanvasTexture(mask);
  maskTex.flipY = false;                            // same orientation as the glTF texture
  maskTex.colorSpace = THREE.NoColorSpace;
  maskTex.generateMipmaps = true;

  // --- the shader: recolour masked, grey pixels ---
  const uniforms = {
    uTeeMask: { value: maskTex },
    uTeeColor: { value: new THREE.Color('#ffffff') },
    uTeeOn: { value: 0 },
    uTeeRef: { value: ref },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uTeeMask;
uniform vec3 uTeeColor;
uniform float uTeeOn;
uniform float uTeeRef;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
{
  float teeM = texture2D(uTeeMask, vMapUv).r * uTeeOn;
  if (teeM > 0.0) {
    vec3 s = pow(max(sampledDiffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));
    float mx = max(max(s.r, s.g), s.b), mn = min(min(s.r, s.g), s.b);
    float tint = min((mx - mn) / max(mx, 0.001), (mx - mn) * 6.0);   // relative, or absolute when dark
    teeM *= 1.0 - smoothstep(0.26, 0.38, tint);                       // neutral grey
    teeM *= 1.0 - smoothstep(0.4, 0.5, mx);                            // and dark
    float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
    float shade = clamp(lum / uTeeRef, 0.55, 1.35);
    diffuseColor.rgb = mix(diffuseColor.rgb, uTeeColor * shade, teeM);
  }
}
#endif`);
  };
  mat.customProgramCacheKey = () => 'tee-colour';
  mat.needsUpdate = true;

  // --- switching, with a short blend ---
  let index_ = 0;
  let anim = null;
  const from = new THREE.Color(), to = new THREE.Color();
  function set(i, animate = true) {
    index_ = (i + COLOURS.length) % COLOURS.length;
    const c = COLOURS[index_];
    from.copy(uniforms.uTeeColor.value);
    const onFrom = uniforms.uTeeOn.value;
    const onTo = c.hex ? 1 : 0;
    if (c.hex) {
      to.set(c.hex);
      if (onFrom === 0) from.copy(to);              // fading in from black: no colour sweep
    } else {
      to.copy(from);                                // fading out to the original
    }
    anim = { start: performance.now(), ms: animate ? 320 : 0, onFrom, onTo };
  }
  return {
    colours: COLOURS,
    get index() { return index_; },
    get colour() { return COLOURS[index_]; },
    set,
    step(dir) { set(index_ + dir); return COLOURS[index_]; },
    update(now) {
      if (!anim) return;
      const t = anim.ms ? Math.min(1, (now - anim.start) / anim.ms) : 1;
      const e = t * t * (3 - 2 * t);
      uniforms.uTeeColor.value.copy(from).lerp(to, e);
      uniforms.uTeeOn.value = anim.onFrom + (anim.onTo - anim.onFrom) * e;
      if (t === 1) anim = null;
    },
    maskCanvas: mask,
    shirtLightness: ref,
    shirt,
  };
}

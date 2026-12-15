// T-shirt colour.
//
// The tee is its own mesh with its own texture: washed-out black, faded on
// top, with stains, and the shading painted in (scripts/character/). Black is
// that texture as it is. Another colour replaces its hue and keeps its light
// and dark: each pixel takes the colour, scaled by how light it is against the
// tee's middle lightness, so the fading, the stains and the shading still show.
import * as THREE from 'three';
import { COLOURS as SHOP_COLOURS } from './shop.js';

// The shop's colours (shop.js), and the tint for each: black is the
// original texture.
const TINTS = { black: null, cream: '#ece3cf', olive: '#4b5532' };
const COLOURS = SHOP_COLOURS.map((c) => ({ ...c, hex: TINTS[c.id] ?? null }));

// For the print's layout (print.js): the shirt's vertices held mostly by
// these bones are sleeves.
const SLEEVE_BONES = /^(clavicle_[lr]|upperarm_[lr]|lowerarm_[lr])$/;
const READ_SIZE = 512;   // the texture is read at most this big, to measure it

export function createTeeColour(tee) {
  const mat = tee.material;
  const map = mat.map;
  if (!map?.image) return null;
  const geo = tee.geometry;

  // Which vertices are shirt, for the print's layout (print.js):
  // 1 = the shirt's body, 2 = a sleeve. The whole mesh is shirt.
  const skI = geo.attributes.skinIndex, skW = geo.attributes.skinWeight;
  const sleeve = tee.skeleton.bones.map((b) => SLEEVE_BONES.test(b.name));
  const shirt = new Uint8Array(geo.attributes.position.count);
  for (let i = 0; i < shirt.length; i++) {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) {
      const w = skW.getComponent(i, k);
      if (w > bw) { bw = w; best = skI.getComponent(i, k); }
    }
    shirt[i] = sleeve[best] ? 2 : 1;
  }

  // --- the shader: the colour, shaded by the texture's own lightness ---
  const uniforms = {
    uTeeColor: { value: new THREE.Color('#ffffff') },
    uTeeOn: { value: 0 },
    uTeeRef: { value: middleLightness(map.image, geo) },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uTeeColor;
uniform float uTeeOn;
uniform float uTeeRef;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
if (uTeeOn > 0.0) {
  vec3 s = pow(max(sampledDiffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));
  float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
  float shade = clamp(lum / uTeeRef, 0.45, 1.6);
  diffuseColor.rgb = mix(diffuseColor.rgb, uTeeColor * shade, uTeeOn);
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
    get index() { return index_; },
    get colour() { return COLOURS[index_]; },
    set,
    // A colour by its id (an order coming back from the payment page).
    setId(id) { const i = COLOURS.findIndex((c) => c.id === id); if (i >= 0) set(i, false); },
    step(dir) { set(index_ + dir); return COLOURS[index_]; },
    update(now) {
      if (!anim) return;
      const t = anim.ms ? Math.min(1, (now - anim.start) / anim.ms) : 1;
      const e = t * t * (3 - 2 * t);
      uniforms.uTeeColor.value.copy(from).lerp(to, e);
      uniforms.uTeeOn.value = anim.onFrom + (anim.onTo - anim.onFrom) * e;
      if (t === 1) anim = null;
    },
    shirt,
  };
}

// The tee texture's middle lightness (its median, 0 to 1, as stored), read
// where the mesh uses it: a few points on every triangle.
function middleLightness(img, geo) {
  const W = Math.min(READ_SIZE, img.width), H = Math.min(READ_SIZE, img.height);
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, W, H);
  const px = ctx.getImageData(0, 0, W, H).data;
  const uv = geo.attributes.uv, index = geo.index;
  const count = index ? index.count / 3 : uv.count / 3;
  const at = (t, c) => (index ? index.getX(t * 3 + c) : t * 3 + c);
  const lums = [];
  // the middle of each triangle, and halfway from there to each corner
  const spots = [[1 / 3, 1 / 3, 1 / 3], [2 / 3, 1 / 6, 1 / 6], [1 / 6, 2 / 3, 1 / 6], [1 / 6, 1 / 6, 2 / 3]];
  for (let t = 0; t < count; t++) {
    const a = at(t, 0), b = at(t, 1), c = at(t, 2);
    for (const [wa, wb, wc] of spots) {
      // glTF textures are not flipped: v = 0 is the top row.
      const u = wa * uv.getX(a) + wb * uv.getX(b) + wc * uv.getX(c);
      const v = wa * uv.getY(a) + wb * uv.getY(b) + wc * uv.getY(c);
      const x = Math.min(W - 1, Math.max(0, Math.floor(u * W)));
      const y = Math.min(H - 1, Math.max(0, Math.floor(v * H)));
      const i = (y * W + x) * 4;
      lums.push((0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255);
    }
  }
  lums.sort((x, y) => x - y);
  return Math.max(0.02, lums.length ? lums[Math.floor(lums.length / 2)] : 0.15);
}

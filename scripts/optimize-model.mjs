// Turns the source character into the small, phone-friendly file the app loads.
//
//   npm run model                          (uses the defaults below)
//   npm run model -- in.glb out.glb        (any other model)
//
// 1. Fixes the texture labels: the source export marks its PNG textures as
//    WebP, which breaks re-encoding.
// 2. Takes out what the character holds (dropProps): the broken shape in his
//    right hand and the dark case in his left. They are fused into the body
//    mesh, so they are found by their skin weights (a hand's bones) and their
//    colour in the texture (not skin). The app gives him new ones (props.js).
// 3. Runs gltf-transform: meshopt geometry compression, WebP textures at
//    1024 px max, keyframe resampling. No mesh simplification: the texture
//    atlas is fragmented, simplifying can tear its seams, and it moves the
//    shirt's edges, which the print is measured on (print.js). 1024 px
//    looks the same as 2048 on the character, even close up in the review
//    on a laptop's sharp screen, at a quarter of the memory.
// 4. Shrinks the metal/roughness map to 512 px (it is nearly flat: rough
//    cloth with a few metal bits) and packs the skin weights into a byte
//    each, as the other attributes already are.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [src = 'assets-src/modern_dr_gonzo_v1.1-animated.glb', out = 'public/models/dr-gonzo.glb'] =
  process.argv.slice(2);

const glb = readFileSync(src);
const jsonLen = glb.readUInt32LE(12);
const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'));
const rest = glb.subarray(20 + jsonLen);

const isPng = (view) => {
  const bv = json.bufferViews[view];
  const binStart = 20 + jsonLen + 8 + (bv.byteOffset || 0);
  return glb.readUInt32BE(binStart) === 0x89504e47;
};
let fixed = 0;
for (const img of json.images || []) {
  if (img.bufferView != null && img.mimeType !== 'image/png' && isPng(img.bufferView)) {
    img.mimeType = 'image/png';
    fixed++;
  }
}
if (fixed) {
  for (const tex of json.textures || []) {
    const webp = tex.extensions?.EXT_texture_webp;
    if (webp) {
      tex.source = webp.source;
      delete tex.extensions.EXT_texture_webp;
      if (!Object.keys(tex.extensions).length) delete tex.extensions;
    }
  }
  for (const key of ['extensionsUsed', 'extensionsRequired']) {
    if (json[key]) json[key] = json[key].filter((e) => e !== 'EXT_texture_webp');
    if (json[key] && !json[key].length) delete json[key];
  }
}

let text = Buffer.from(JSON.stringify(json), 'utf8');
text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
const header = Buffer.alloc(20);
header.write('glTF', 0, 'ascii');
header.writeUInt32LE(2, 4);
header.writeUInt32LE(20 + text.length + rest.length, 8);
header.writeUInt32LE(text.length, 12);
header.write('JSON', 16, 'ascii');

const dir = mkdtempSync(join(tmpdir(), 'tee-model-'));
const tmp = join(dir, 'fixed.glb');
writeFileSync(tmp, Buffer.concat([header, text, rest]));
console.log(`Fixed ${fixed} mislabelled texture(s).`);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(tmp);
console.log(`Took out ${await dropProps(doc)} triangles of props.`);
const dropped = join(dir, 'dropped.glb');
await io.write(dropped, doc);

execFileSync(
  'npx',
  ['gltf-transform', 'optimize', dropped, out,
    '--compress', 'meshopt',
    '--texture-compress', 'webp',
    '--texture-size', '1024',
    '--simplify', 'false'],
  { stdio: 'inherit' },
);

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const meshoptIO = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const final = await meshoptIO.read(out);
for (const mat of final.getRoot().listMaterials()) {
  const mr = mat.getMetallicRoughnessTexture();
  if (!mr) continue;
  mr.setImage(await sharp(Buffer.from(mr.getImage()))
    .resize(512, 512, { fit: 'inside', kernel: 'lanczos3' }).webp({ quality: 90, effort: 6 }).toBuffer());
}
await final.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));   // weights: 8 bits
await meshoptIO.write(out, final);
console.log(`Metal/roughness at 512 px, skin weights in a byte: ${out}.`);

// Triangles held in a hand: all three corners weighted mostly to that hand's
// bones (the hand and its fingers), and the texture under them not skin
// (skin is reddish; the props are black, grey and a little green).
async function dropProps(doc) {
  const root = doc.getRoot();
  const joints = root.listSkins()[0].listJoints().map((j) => j.getName());
  const hand = joints.map((n) => /^(hand|index|middle|ring|pinky|thumb)_/.test(n));
  let removed = 0;
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0');
      const UV = prim.getAttribute('TEXCOORD_0');
      const tex = prim.getMaterial()?.getBaseColorTexture();
      if (!J || !W || !UV || !tex) continue;
      const { data, info } = await sharp(Buffer.from(tex.getImage())).raw().ensureAlpha()
        .toBuffer({ resolveWithObject: true });
      const j = [0, 0, 0, 0], w = [0, 0, 0, 0], uv = [0, 0];
      const inHand = (i) => {
        J.getElement(i, j); W.getElement(i, w);
        let t = 0;
        for (let k = 0; k < 4; k++) if (hand[j[k]]) t += w[k];
        return t > 0.5;
      };
      const skin = (a, b, c) => {
        let u = 0, v = 0;
        for (const i of [a, b, c]) { UV.getElement(i, uv); u += uv[0] / 3; v += uv[1] / 3; }
        const x = Math.min(info.width - 1, Math.max(0, Math.floor(u * info.width)));
        const y = Math.min(info.height - 1, Math.max(0, Math.floor(v * info.height)));
        const o = (y * info.width + x) * 4;
        const [r, g, bl] = [data[o], data[o + 1], data[o + 2]];
        return r > g + 12 && r > bl + 12 && 0.2126 * r + 0.7152 * g + 0.0722 * bl > 55;
      };
      const index = prim.getIndices();
      const src = index.getArray();
      const keep = [];
      for (let t = 0; t < src.length; t += 3) {
        const [a, b, c] = [src[t], src[t + 1], src[t + 2]];
        if (inHand(a) && inHand(b) && inHand(c) && !skin(a, b, c)) { removed++; continue; }
        keep.push(a, b, c);
      }
      // Shards of the props that pass for skin are left floating once the
      // rest is gone: drop pieces on a hand's bones not joined to the body.
      const loose = looseHandPieces(prim, keep, inHand);
      const kept = [];
      for (let t = 0; t < keep.length; t += 3) {
        if (loose.has(t)) { removed++; continue; }
        kept.push(keep[t], keep[t + 1], keep[t + 2]);
      }
      index.setArray(new src.constructor(kept));
    }
  }
  return removed;
}

// Triangles (by their offset in `tris`) in small pieces of the mesh that are
// held by a hand and not connected to the rest. Corners at the same place
// count as joined (the texture seams split them).
function looseHandPieces(prim, tris, inHand) {
  const pos = prim.getAttribute('POSITION');
  const n = pos.getCount(), p = [0, 0, 0];
  const at = new Map(), weld = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    pos.getElement(i, p);
    const k = `${p[0].toFixed(5)},${p[1].toFixed(5)},${p[2].toFixed(5)}`;
    if (!at.has(k)) at.set(k, i);
    weld[i] = at.get(k);
  }
  const up = Int32Array.from({ length: n }, (_, i) => i);
  const find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  for (let t = 0; t < tris.length; t += 3) {
    const a = find(weld[tris[t]]);
    up[find(weld[tris[t + 1]])] = a;
    up[find(weld[tris[t + 2]])] = a;
  }
  const size = new Map(), handy = new Map();
  for (let t = 0; t < tris.length; t += 3) {
    const r = find(weld[tris[t]]);
    size.set(r, (size.get(r) || 0) + 1);
    if (inHand(tris[t])) handy.set(r, (handy.get(r) || 0) + 1);
  }
  const out = new Set();
  for (let t = 0; t < tris.length; t += 3) {
    const r = find(weld[tris[t]]);
    if (size.get(r) < 2000 && (handy.get(r) || 0) > size.get(r) / 2) out.add(t);
  }
  return out;
}

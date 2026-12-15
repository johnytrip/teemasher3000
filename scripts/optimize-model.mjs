// Turns the source character into the small, phone-friendly file the app loads.
//
//   npm run model                          (uses the defaults below)
//   npm run model -- in.glb out.glb        (any other model)
//
// The source is Blender's export of Dr Gonzo (scripts/character/export.py):
// a low-poly body with its texture atlas, the tee as its own mesh, and the
// idle animation. He holds nothing: the app gives him the case and the
// cigarette (props.js).
//
// 1. Fixes the texture labels, if an export marks its PNG textures as WebP
//    (an older model's did), which breaks re-encoding.
// 2. Runs gltf-transform: meshopt geometry compression, WebP textures at
//    1024 px max, keyframe resampling. No mesh simplification: it would blur
//    the facets and move the shirt's edges, which the print is measured on
//    (print.js).
// 3. Shrinks any metal/roughness map to 512 px and packs the skin weights
//    into a byte each, as the other attributes already are.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [src = 'assets-src/character/dr-gonzo.glb', out = 'public/models/dr-gonzo.glb'] =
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

execFileSync(
  'npx',
  ['gltf-transform', 'optimize', tmp, out,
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

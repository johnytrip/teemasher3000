// Turns the source character into the small, phone-friendly file the app loads.
//
//   npm run model                          (uses the defaults below)
//   npm run model -- in.glb out.glb        (any other model)
//
// 1. Fixes the texture labels: the source export marks its PNG textures as
//    WebP, which breaks re-encoding.
// 2. Runs gltf-transform: meshopt geometry compression, WebP textures at
//    2048 px max, keyframe resampling. No mesh simplification: the texture
//    atlas is fragmented, and simplifying can tear its seams.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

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

const tmp = join(mkdtempSync(join(tmpdir(), 'tee-model-')), 'fixed.glb');
writeFileSync(tmp, Buffer.concat([header, text, rest]));
console.log(`Fixed ${fixed} mislabelled texture(s).`);

execFileSync(
  'npx',
  ['gltf-transform', 'optimize', tmp, out,
    '--compress', 'meshopt',
    '--texture-compress', 'webp',
    '--texture-size', '2048',
    '--simplify', 'false'],
  { stdio: 'inherit' },
);

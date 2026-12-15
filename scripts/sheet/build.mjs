// Builds the order sheet's script into one file, sheet/Code.gs, which the
// owner pastes into the sheet's Apps Script (README, "The order sheet"):
// sheet/apps-script.js and what it uses (sheet/main.js, src/pricing.js,
// src/catalog.js, src/shop.js), as one plain script for Google's JavaScript,
// plus the functions Google calls by name.
//
//   npm run sheet            writes sheet/Code.gs
//   npm run sheet -- --check fails if sheet/Code.gs is out of date
import { build } from 'vite';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = join(ROOT, 'sheet/Code.gs');

export async function bundle() {
  const dir = mkdtempSync(join(tmpdir(), 'sheet-'));
  try {
    await build({
      root: ROOT,
      configFile: false,
      publicDir: false,
      logLevel: 'warn',
      build: {
        outDir: dir,
        emptyOutDir: true,
        target: 'es2019',            // Google's runtime: no ?. or ?? to worry about
        minify: false,
        lib: {
          entry: join(ROOT, 'sheet/apps-script.js'),
          formats: ['iife'],
          name: 'TeeMasher',
          fileName: () => 'bundle.js',
        },
      },
    });
    const code = readFileSync(join(dir, 'bundle.js'), 'utf8');
    return `// TeeMasher 3000: the order sheet's script (step 16).
// Made by \`npm run sheet\` from sheet/ and src/: don't edit it here.
// Paste all of it into the order sheet's Apps Script (README, "The order
// sheet"), in place of what is there.

${code.trim()}

// The functions Google calls by name.
function doPost(e) { return TeeMasher.doPost(e); }
function doGet(e) { return TeeMasher.doGet(e); }
function setup() { return TeeMasher.setup(); }
function checkRecent() { return TeeMasher.checkRecent(); }
`;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const code = await bundle();
  if (process.argv.includes('--check')) {
    const now = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
    if (now !== code) {
      console.error('sheet/Code.gs is out of date: run npm run sheet');
      process.exit(1);
    }
    console.log('sheet/Code.gs is up to date');
  } else {
    writeFileSync(OUT, code);
    console.log(`Wrote sheet/Code.gs (${(code.length / 1024).toFixed(0)} KB)`);
  }
}

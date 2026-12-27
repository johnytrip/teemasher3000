// A Content Security Policy for each built page (vite.config.js): the browser
// runs only the site's own scripts, and pages talk only to the addresses
// named here. So if a bad script ever got into a page, it couldn't run, or
// send a key away. GitHub Pages can't send headers, so it's a <meta> tag,
// before anything the page loads.
//
// The few small scripts written in the pages themselves are allowed by their
// hashes, worked out from the page as built: changing one needs nothing here.
import { createHash } from 'node:crypto';
import { SHOP_SERVER } from '../src/shop.js';

const originOf = (url) => (url && URL.canParse(url) ? new URL(url).origin : null);

/** The policy for a page: `html` as built, `connect`: the other sites it asks. */
export function policyFor(html, connect = []) {
  const inline = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map(([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`);
  return [
    "default-src 'self'",
    // WebAssembly: the character's decoder, the upload page's picture encoder.
    ["script-src 'self' 'wasm-unsafe-eval'", ...inline].join(' '),
    "style-src 'self'",
    "font-src 'self' data:",                          // small files are built in
    "img-src 'self' data: blob:",
    ["connect-src 'self' data: blob:", ...new Set(connect.filter(Boolean))].join(' '),   // blob: the character's textures
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

/** The page with its policy in, right after its charset. */
export function withPolicy(html, connect) {
  const charset = /<meta charset="[^"]+">/i;
  if (!charset.test(html)) throw new Error('csp: the page has no <meta charset>');
  const tag = `\n  <meta http-equiv="Content-Security-Policy" content="${policyFor(html, connect)}">`;
  return html.replace(charset, (m) => m + tag);
}

export function csp() {
  let env = {};
  return {
    name: 'teemasher-csp',
    apply: 'build',
    configResolved(config) { env = config.env; },
    transformIndexHtml: {
      order: 'post',
      handler(html, { path }) {
        const shop = originOf(env.VITE_SHOP_SERVER || SHOP_SERVER);
        const to = path.endsWith('upload.html') ? ['https://api.github.com'] : [shop];
        if (path.endsWith('index.html')) to.push(originOf(env.VITE_MODEL_URL));
        return withPolicy(html, to);
      },
    },
  };
}

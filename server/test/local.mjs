// The shop's server on this computer, for the checks (server/test/ and
// e2e/checkout.js): the very bundle that `wrangler deploy` would upload
// (built with --dry-run), in Cloudflare's own runtime (workerd, through
// Miniflare), with a database of its own and a pretend Stripe
// (test/fake-shop.mjs) answering its calls. Nothing reaches Stripe or
// Cloudflare.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Miniflare, Response } from 'miniflare';
import { STRIPE_VERSION } from '../main.js';
import { parseForm, TODAY } from '../../test/fake-shop.mjs';

const HERE = fileURLToPath(new URL('..', import.meta.url));      // server/
let built = null;

/** `wrangler deploy --dry-run`: the bundle as Cloudflare would get it, and wrangler.toml's settings. */
export function bundle() {
  if (built) return built;
  const dir = mkdtempSync(join(tmpdir(), 'teemasher-shop-'));
  process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
  execFileSync(process.execPath, [join(HERE, 'node_modules/wrangler/bin/wrangler.js'), 'deploy', '--dry-run', '--outdir', dir], {
    cwd: HERE,
    stdio: 'pipe',
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
  });
  const toml = readFileSync(join(HERE, 'wrangler.toml'), 'utf8');
  const get = (re) => toml.match(re)?.[1];
  built = {
    script: join(dir, 'worker.js'),
    date: get(/^compatibility_date\s*=\s*"([\d-]+)"/m),
    crons: JSON.parse(get(/^crons\s*=\s*(\[.*\])\s*$/m) ?? '[]'),
    sites: get(/^SITES\s*=\s*"([^"]*)"/m),
    limits: [...toml.matchAll(/^\[\[ratelimits\]\]\nname = "(\w+)"\nnamespace_id = "(\d+)"\nsimple = \{ limit = (\d+), period = (\d+) \}/gm)]
      .map(([, name, namespace, limit, period]) => ({ name, namespace, simple: { limit: Number(limit), period: Number(period) } })),
    binding: get(/^binding\s*=\s*"(\w+)"/m),
  };
  return built;
}

// What Stripe's API would answer, from the pretend Stripe. It takes only the
// pretend keys, and the API version the server asks for.
async function stripeAnswer(stripe, request) {
  if (!/^Bearer sk_(test|live)_fake$/.test(request.headers.get('Authorization') ?? '') || request.headers.get('Stripe-Version') !== STRIPE_VERSION) {
    return Response.json({ error: { message: 'Invalid API Key provided' } }, { status: 401 });
  }
  const url = new URL(request.url);
  const method = request.method.toLowerCase();
  if (method !== 'get' && request.headers.get('Content-Type') !== 'application/x-www-form-urlencoded') {
    return Response.json({ error: { message: 'Form-encoded bodies only' } }, { status: 400 });
  }
  const params = parseForm(method === 'get' ? url.search.slice(1) : await request.text());
  try {
    return Response.json(stripe.call(method, url.pathname, params));
  } catch (e) {
    return Response.json({ error: { message: e.message.replace(/^Stripe \d+: /, '') } }, { status: e.status ?? 500 });
  }
}

// Miniflare wants its own Response.
const asResponse = async (r) => (r instanceof Response ? r : new Response(await r.arrayBuffer(), { status: r.status, headers: r.headers }));

/**
 * Starts the server. `stripe`: a fakeStripe(). `key`: Stripe's key in the
 * server's settings ('' for none yet). `settings`: more of them, as text
 * (the seller's details). `sites`: SITES (default: wrangler.toml's). `outside(request)`: answers its other calls out
 * (default: today's designs list for any site's designs.json). Returns {
 * fetch(path, init): a request to the server; scheduled(): the 10-minute
 * check; db: its database; out: its calls out, as "METHOD url"; dispose }.
 */
export async function startShop({ stripe, key = 'sk_test_fake', settings = {}, sites, outside } = {}) {
  const b = bundle();
  const out = [];
  const text = (value) => ({ type: 'text', value });
  const mf = new Miniflare({
    workers: [{
      config: {
        name: 'teemasher-shop',
        compatibilityDate: b.date,
        manifest: { mainModule: 'worker.js', modules: { 'worker.js': { type: 'esm', contents: readFileSync(b.script, 'utf8') } } },
        env: {
          SITES: text(sites ? sites.join(',') : b.sites),
          ...(key ? { STRIPE_SECRET_KEY: text(key) } : {}),
          ...Object.fromEntries(Object.entries(settings).map(([k, v]) => [k, text(v)])),
          ...Object.fromEntries(b.limits.map(({ name, ...l }) => [name, { type: 'rate-limit', ...l }])),
          [b.binding]: { type: 'd1', name: 'teemasher-shop' },
        },
        triggers: b.crons.map((schedule) => ({ type: 'scheduled', schedule })),
      },
      dev: {
        outboundService: {
          type: 'fetcher',
          handler: async (request) => {
            out.push(`${request.method} ${request.url}`);
            if (new URL(request.url).origin === 'https://api.stripe.com') return stripeAnswer(stripe, request);
            if (outside) return asResponse(await outside(request));
            if (/\/designs\/designs\.json(\?|$)/.test(request.url)) return Response.json(TODAY);
            return new Response('not found', { status: 404 });
          },
        },
      },
    }],
  });
  const worker = await mf.getWorker();
  return {
    fetch: (path = '/', init = {}) => mf.dispatchFetch(new URL(path, 'http://localhost/'), init),
    scheduled: () => worker.scheduled({ cron: b.crons[0], scheduledTime: new Date() }),
    db: await mf.getD1Database(b.binding),
    out,
    dispose: () => mf.dispose(),
  };
}

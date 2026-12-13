// TeeMasher 3000's voice: a small Cloudflare Worker that keeps the Anthropic
// API key off the page and writes the character's reaction to what the
// player just did, new every time.
//
// POST /  { event, look, said }  →  200 { line, mood, puff }, or 204 (nothing to say)
//   event  what just happened: { kind, design?, part?, side?, colour? }
//          kind: hello | piece | set | colour | back | order | again
//   look   what he is wearing: { colour, front: { upper, center, bottom }, back: {…} | null }
//   said   his recent lines, newest last, so none comes back
//
// The page sends it as text/plain, which a browser sends without asking
// first (no CORS preflight), so a reaction costs one round trip.
//
// Guards, since the page is public: only the game's own origins
// (ALLOWED_ORIGINS), a small body with every field cut short, a short reply,
// and a few reactions a minute per visitor. Also set a monthly spend limit
// for the key in the Claude Console.
import Anthropic from '@anthropic-ai/sdk';
import { describe, react } from './reaction.js';
import { allow } from './limit.js';

const MAX_BODY = 4096;

export default {
  async fetch(request, env) {
    const cors = corsFor(request, env);
    if (!cors) return json({ error: 'origin not allowed' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return json({ error: 'POST only' }, 405, cors);
    if (!env.ANTHROPIC_API_KEY) return json({ error: 'no API key set' }, 503, cors);
    if (!allow(request.headers.get('CF-Connecting-IP') || 'local')) {
      return json({ error: 'too many' }, 429, { ...cors, 'Retry-After': '20' });
    }

    let prompt;
    try {
      const text = await request.text();
      if (text.length > MAX_BODY) return json({ error: 'too long' }, 413, cors);
      prompt = describe(JSON.parse(text));
    } catch { /* not JSON */ }
    if (!prompt) return json({ error: 'bad request' }, 400, cors);

    try {
      const reply = await react(env, prompt);
      return reply ? json(reply, 200, cors) : new Response(null, { status: 204, headers: cors });
    } catch (err) {
      if (err instanceof Anthropic.RateLimitError) return json({ error: 'busy' }, 429, { ...cors, 'Retry-After': '30' });
      if (err instanceof Anthropic.AuthenticationError) console.error('The API key was refused: set it again with wrangler secret put.');
      else console.error(err);
      return json({ error: 'no reaction' }, 502, cors);
    }
  },
};

// CORS headers for an allowed origin; null for any other (or none).
function corsFor(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return null;
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(data, status, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

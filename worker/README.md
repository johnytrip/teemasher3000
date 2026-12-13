# TeeMasher 3000's voice

The character reacts to what the player does with a short line in a speech bubble:
a piece locked in, a full set, a new colour, a back added, an order. Every line is
written fresh by Claude, and his recent lines go with each request so none comes back.

GitHub Pages only serves files, and the Anthropic API key must never be in the page.
This small Cloudflare Worker holds the key and makes the call. Until it is deployed and
the game is told its address, the character stays quiet and the game works as before.

## Deploy it (once, about 10 minutes)

You need an Anthropic API key and a free Cloudflare account.

1. **The key.** In the [Claude Console](https://platform.claude.com/), create an API key,
   and in its limits settings set a monthly spend limit: the game is public.
2. **The Worker.** From this folder, run each of these:

   ```bash
   npm install
   ```

   ```bash
   npx wrangler login
   ```

   ```bash
   npx wrangler secret put ANTHROPIC_API_KEY
   ```

   (paste the key when it asks; it is stored by Cloudflare, not in any file)

   ```bash
   npx wrangler deploy
   ```

   It prints the Worker's address, like `https://teemasher-voice.<you>.workers.dev`.
3. **Tell the game.** On GitHub: the repository's Settings → Secrets and variables →
   Actions → Variables → New repository variable. Name `AI_URL`, value the Worker's
   address. Then run the deploy again: Actions → Deploy to GitHub Pages → Run workflow.

The game is then built with `VITE_AI_URL` set, and he starts talking.

## Settings

In `wrangler.toml`, under `[vars]` (run `npx wrangler deploy` again after a change):

| Setting | What it does |
|---|---|
| `ALLOWED_ORIGINS` | The pages allowed to call it, comma-separated. The game's address and local dev are in already; add yours if the game moves. |
| `MODEL` | The Claude model: `claude-opus-5-5`. `claude-haiku-5-5` answers faster and costs far less per line, if you prefer it. |
| `EFFORT` | How much the model thinks before a line: `low`. |

With Claude Opus 5.5 the Worker also turns on the API's server-side fallback
(`fallbacks: "default"`): if a safety check declines a request, the API runs it on
another model within the same call, so a line still comes back.

## What it costs

One reaction is one request: about 1,000 tokens in (the character, the designs, the
moment, his last lines) and a few hundred out, his short thinking included. With Claude
Opus 5.5 ($4 in, $20 out per million tokens) that is roughly a cent per line; with Claude
Haiku 5.5, a small fraction of that. The game asks at most once every few seconds, and
the Worker allows each visitor 15 lines a minute.

## What it sends

The page sends only what happened (for example "the center piece of Play Stupid, front"),
what he is wearing (design names and the colour) and his last 12 lines. Nothing about the
player. The Worker passes that to the Claude API with the key, and returns
`{ line, mood, puff }`: the line, a mood that colours the bubble, and whether he takes a
drag on his cigarette first.

## Guards

- Only the pages in `ALLOWED_ORIGINS` may call it (others get 403).
- The body is small, each field is cut short, only the game's own events are accepted,
  and the reply is short (a structured JSON answer).
- 15 reactions a minute per visitor, counted in memory by each running copy (a rough
  limit, plenty for a test). The Console's spend limit is the real cap.

## Try it locally

Put the key in `worker/.dev.vars` (ignored by git) as `ANTHROPIC_API_KEY=...`, then run
the Worker and the game side by side:

```bash
npx wrangler dev
```

```bash
VITE_AI_URL=http://localhost:8787 npm run dev
```

(the second from the project's root folder), and open http://localhost:5173 on this
computer (a phone on the network has another address, which `ALLOWED_ORIGINS` would need).

`npm test` in this folder checks the Worker with a stand-in for the API; it needs no key.

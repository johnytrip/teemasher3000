# Browser checks (not part of `npm test`)

Scripts used to check each version by hand. They expect the built app on
`http://localhost:4173/`:

```bash
npm run build
npx vite preview --port 4173 --strictPort
```

Chromium (Playwright, software GL): `node e2e/<name>.js`. Each prints `ok`/`FAIL`
lines or a state dump, and `errors [...]` (only "GPU stall due to ReadPixels"
warnings are expected). Screenshots land in `e2e/` (ignored by git).

Software GL is slow (a frame can take 0.3 to 0.7 s), so a check waits for the state it
needs rather than a fixed time: help1 waits for the Tutorial button's fade, peek1 for the
camera to stop before it taps the print.

| Script | Checks |
|---|---|
| railgeo | every chip lands centred in each strip row (iPhone 13, iPhone SE, 1440 desk) |
| torso | zoomed in (close look, review) the whole torso is framed |
| peek1, peek2 | tap the print: close look, "Not finished yet", ways back |
| lists | the strip, flow, tour and prices follow the shop's list: each case serves its own `designs.json` (one graphic in all, a two-part design, uneven rows with an empty chip, every row allowed empty, today's 3 × 3, a broken list) |
| flow6, again6b, dbl, desk6 | the guided flow, back print, review, order again, double-tap, desktop keys |
| tour1, tour2, tour3 | the first-visit tour, Skip, `?tour`, layout on small and sideways screens |
| help1 | the Tutorial (?) button restarts the tour; hidden while peeking; scene order |
| snd3 | Sound switch |
| cycle2 | Scene button order Room → Casino → Tent city |
| wheel6 | strip: wheel notches, trackpad streams, drags, flicks (Chromium) |

WebKit (Safari's engine) through WebKitGTK's WebDriver (Linux, needs
`apt-get install webkit2gtk-driver xvfb`):

```bash
cd e2e && xvfb-run -a -s "-screen 0 1440x1000x24" ./wkrun.sh wk2.mjs http://localhost:4173/
```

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

| Script | Checks |
|---|---|
| railgeo | every chip lands centred in each strip row (iPhone 13, iPhone SE, 1440 desk) |
| torso | zoomed in (close look, review) the whole torso is framed |
| peek1, peek2 | tap the print: close look, "Not finished yet", ways back |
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

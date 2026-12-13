# TeeMasher 3000

A t-shirt customizer that feels like a mobile-game lobby. One hand, portrait phone,
almost no buttons: you swipe, tap and hold. The full plan and the interview decisions
are in [docs/PLAN.md](docs/PLAN.md).

## Steps

| Step | What you can do | Status |
|---|---|---|
| 1. Lobby stage | Swipe to spin the character (inertia, lands on front or back), double-tap to flip | ✅ v0.1 |
| 2. Wear it | Swipe a bottom carousel to put graphics on the chest | next |
| 3. Touch the shirt | Tap, drag, pinch and twist the print on the 3D chest | |
| 4. Hold gestures and price | Long-press to delete, hold-to-buy, outfit slots | |
| 5. Credit loop | Free-graphic credit after buying, gift it as a link with a code | |
| 6. Text and back print | Swipe-up drawer, double-tap for the back | |
| 7. More game layer | Daily theme, unlocks, vote battles | |
| 8. Juice | Sound, haptics, emotes, tee colour | |

## Try it on your phone

**Claude artifact (private link):** https://claude.ai/artifact/TatDNQhndGrsJh71ViHhsB
The model is uploaded to the artifact as an asset, and the build points at it:

```bash
VITE_MODEL_URL=/_blob/<asset id> npm run build
```

**GitHub Pages:** the workflow deploys every push to `main`, but Pages on a private repo
needs a paid GitHub plan, or the repo must be public. Once either is true, set
**Settings → Pages → Source: GitHub Actions**; the link is then
`https://johnytrip.github.io/teemasher3000/`.

**Local, same Wi-Fi:**

```bash
npm install
npm run dev
```

Open the `Network:` address it prints on your phone.

## Gestures so far

| Gesture | Does |
|---|---|
| Swipe left/right anywhere | Spin. A slow release lands back on the nearest face; a flick spins on and lands on the front or back. |
| Double-tap | Flip 180° |

The "Swipe to spin" hint shows once, until the first swipe. To see it again, run
`localStorage.removeItem('tm.hint.spin')` in the browser console.

## Project layout

```
index.html              the page: stage, loader, first-run hint
src/main.js             start-up and the render loop
src/stage.js            renderer, camera framing, lights, floor shadow
src/character.js        loads the rigged model, scales it, plays the idle loop
src/spin.js             swipe / inertia / snap / double-tap
src/style.css           minimal look
public/models/          the optimized model the app loads (3.2 MB)
assets-src/             the original model export (17.8 MB)
scripts/optimize-model.mjs   source model → optimized model
```

## Updating the character

Put the new export in `assets-src/` and run:

```bash
npm run model -- assets-src/your-model.glb public/models/dr-gonzo.glb
```

This fixes mislabelled textures, compresses the mesh (meshopt) and converts textures
to WebP at 2048 px max. The app plays the first animation whose name contains
`idle` (the current one is `Idle_A`).

## Tuning the feel

- `src/spin.js`: `OMEGA` sets how fast it lands, `LEAD` how far a flick carries, `DEAD_ZONE` how far a finger must move before a touch counts as a swipe.
- `src/stage.js`: `FRAME` sets where the head and feet sit on screen. The bottom 30 % is kept free for the thumb-zone controls of step 2.

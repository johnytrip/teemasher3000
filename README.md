# TeeMasher 3000

A t-shirt customizer that feels like a mobile-game lobby. One hand, portrait phone,
almost no buttons: you swipe, tap and hold. The full plan and the interview decisions
are in [docs/PLAN.md](docs/PLAN.md).

## Steps

| Step | What you can do | Status |
|---|---|---|
| 1. Lobby stage | Swipe to spin the character (inertia, lands on front or back), double-tap to flip | ✅ v0.1 |
| 2. Wear it | Swipe a bottom carousel to put graphics on the chest | ✅ v0.2 |
| 3. Touch the shirt | Tap, drag, pinch and twist the print on the 3D chest | next |
| 4. Hold gestures and price | Long-press to delete, hold-to-buy, outfit slots | |
| 5. Credit loop | Free-graphic credit after buying, gift it as a link with a code | |
| 6. Text and back print | Swipe-up drawer, double-tap for the back | |
| 7. More game layer | Daily theme, unlocks, vote battles | |
| 8. Juice | Sound, haptics, emotes, tee colour | |

## Try it on your phone

**Claude artifact (private link, still at step 1):** https://claude.ai/artifact/TatDNQhndGrsJh71ViHhsB
The model is uploaded to the artifact as an asset, and the build points at it:

```bash
VITE_MODEL_URL=/_blob/<asset id> npm run build
```

**GitHub Pages:** https://johnytrip.github.io/teemasher3000/ is redeployed on every push to `main`
(`.github/workflows/pages.yml`).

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
| Swipe the bottom strip | Browse graphics. The centred one is worn live, like turning a dial. When the strip stops, the character turns to face you. |
| Tap a chip | Bring it to the centre and wear it |
| Arrow keys / mouse wheel (desktop) | Step through the strip |

The "Swipe to spin" hint shows once, until the first swipe. To see it again, run
`localStorage.removeItem('tm.hint.spin')` in the browser console.

## Project layout

```
index.html              the page: stage, loader, first-run hint
src/main.js             start-up and the render loop
src/stage.js            renderer, camera framing, lights, floor shadow
src/character.js        loads the rigged model, scales it, plays the idle loop
src/spin.js             swipe / inertia / snap / double-tap / face front
src/print.js            print canvas + the projected print mesh on the chest
src/graphics.js         the artist graphics (placeholders) and their thumbnails
src/carousel.js         bottom strip: snap scroller, live wear, chip scaling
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
- `src/print.js`: `PRINT` sets the print area: `width` (share of shoulder width), `lift` (height between the chest and neck bones; below 0 is lower) and `facing` (how squarely a surface must face forward to take print).
- `src/carousel.js`: `CHIP` and `GAP` set the chip size and spacing.
- `src/stage.js`: `FRAME` sets where the head and feet sit on screen. The bottom 30 % is kept free for the thumb-zone controls of step 2.

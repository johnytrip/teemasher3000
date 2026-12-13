# TeeMasher 3000

A t-shirt customizer that feels like a mobile-game lobby. One hand, portrait phone,
almost no buttons: you swipe, tap and hold. The full plan and the interview decisions
are in [docs/PLAN.md](docs/PLAN.md).

## Steps

| Step | What you can do | Status |
|---|---|---|
| 1. Lobby stage | Swipe to spin the character (inertia, lands on front or back), double-tap to flip | ✅ v0.1 |
| 2. Wear it | Swipe a bottom carousel to put graphics on the chest | ✅ v0.2 |
| 3. Three-part designs | Mix Upper, Center and Bottom pieces of different designs; full-set moment | ✅ v0.3 |
| 4. Hold gestures and price | Hold-to-buy, price per piece, outfit slots | next |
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
| Swipe the bottom strip sideways | Browse pieces for the current part. The centred one is worn live. When the strip stops, the character turns to face you. |
| Swipe the strip up / down | Switch part: swipe up for the next part down (Upper → Center → Bottom), down to go back. The part's band glows on the chest. |
| Tap a chip | Bring it to the centre and wear it |
| Laptop | Click a chip; click the three marks at the left edge to switch part; arrow keys ←/→ browse and ↑/↓ switch part; the mouse wheel scrolls the strip |

The "Swipe to spin" hint shows once, until the first swipe. To see it again, run
`localStorage.removeItem('tm.hint.spin')` in the browser console.

## Project layout

```
index.html              the page: stage, loader, first-run hint
src/main.js             start-up and the render loop
src/stage.js            renderer, camera framing, lights, floor shadow
src/character.js        loads the rigged model, scales it, plays the idle loop
src/spin.js             swipe / inertia / snap / double-tap / face front
src/print.js            print canvas (three bands) + the projected print mesh on the chest
src/graphics.js         three-part designs (placeholders), the seam rule, piece thumbnails
src/carousel.js         one strip row: snap scroller, live wear, chip scaling
src/parts.js            the three rows (Upper, Center, Bottom) and the vertical swipe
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

## Adding a design

Each design is one picture in a box from -1 to 1 (y down). It is cut at y = -1/3 and y = +1/3
into Upper, Center and Bottom. So pieces from different designs line up, every design draws
the same two connectors across the cuts: a neck 0.36 wide from y -0.45 to -0.22, and a waist
0.68 wide from y 0.22 to 0.45. See `src/graphics.js`.

## Tuning the feel

- `src/spin.js`: `OMEGA` sets how fast it lands, `LEAD` how far a flick carries, `DEAD_ZONE` how far a finger must move before a touch counts as a swipe.
- `src/print.js`: `PRINT` sets the print area: `width` (share of shoulder width), `lift` (height between the chest and neck bones; below 0 is lower) and `facing` (how squarely a surface must face forward to take print).
- `src/carousel.js`: `CHIP` and `GAP` set the chip size and spacing.
- `src/stage.js`: `FRAME` sets where the head and feet sit on screen. The bottom 30 % is kept free for the thumb-zone controls of step 2.

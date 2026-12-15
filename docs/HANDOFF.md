# TeeMasher 3000: handoff for the next Claude Code session

Written 14 December 2026, after v0.9; sections 3 to 7 brought up to v0.9.3 (steps 16a and 16b, 15 December 2026). A new session (another account) continues from
here. Read this file first, then `README.md` and `docs/PLAN.md` (the plan holds every
decision, numbered, and the steps).

## 1. The project

- A mobile t-shirt customizer styled like a game lobby, built around a rigged 3D
  character, Dr Gonzo. Original assets only: never recreate an existing game's logos,
  fonts, characters or screens.
- Repo: public GitHub `johnytrip/teemasher3000`, branch `main`.
- Deploy: every push to `main` runs `.github/workflows/pages.yml` and publishes to
  https://johnytrip.github.io/teemasher3000/
- Style: one-handed swipe, tap and hold; minimal UI; pixel-arcade look in the room's
  colours (dark green, mint, magenta, cream) with a CRT effect over everything.
- Stack: Vite 8 (`base: './'`), three.js r187 (GLTFLoader + meshopt), WebAudio, and a
  pixel UI kit drawn by `scripts/pixel-ui/build_ui.py` (PIL/numpy, SCALE 3). The kit
  writes `src/ui/*.png` and `src/ui/kit.css` (vars `--ui-*` and `--k-*`). PNGs under 4 KB
  are inlined by Vite. After changing the kit: `cd scripts/pixel-ui && python3 build_ui.py`.
- Commands: `npm install`, `npm run dev`, `npm run build`, `npm test` (21 unit tests:
  pricing, gift codes), `npm run model` (source model → optimized model).

## 2. How the user works (standing rules)

- The user is not a programmer or a 3D artist. Explain in plain words; keep answers short.
- Questions to the user: short multiple-choice questionnaires work well.
- Each step is one version: build it, check it (unit tests + browser checks, `e2e/`),
  update `README.md` (steps table, gestures) and `docs/PLAN.md` (step marked ✅ with
  details), update the `claude:search` meta description in `index.html` if what the
  page shows changed, then commit, push and check that the deploy succeeded.
- Commit messages: a summary line `vX.Y: …`, a short body, and the attribution lines
  the session gives. Never put a model name or ID in commits, code or docs.
- Keep the user's personal details (email etc.) out of the repo and out of requests to
  outside services.
- No API keys in the page. (The AI server that needed one was removed in v0.9.)
- Ideas the user asked to keep for later were folded into `docs/PLAN.md` long ago; the
  steps below are the current list.

## 3. Where it stands: v0.9.3 is live

**v0.9.3, steps 16a and 16b (payment, orders to the owner):** the review has sizes (S to XL,
from the owner's blank, with a size chart) and the hold waits for one. The real checkout
is built: the game sends the order to the order sheet's script (a Google Sheet with an
Apps Script, `sheet/`, pasted in as `sheet/Code.gs`), which checks and prices it, makes
Stripe's payment page, and once paid writes a row and emails the owner a print slip.
It was built and checked against a pretend Stripe only. **It is off on the live site**:
`ORDER_SCRIPT` in `src/shop.js` is empty until the owner has set up Stripe and the sheet
(README, "The order sheet"), and even then only a device opened with `?shop=test` pays,
in test mode, until 16d opens the shop. Details: PLAN step 16.

**v0.9.2, step 17b (the upload page):** `upload.html`, not linked from the game, is the
owner's page for the designs. It signs in with a GitHub key the owner makes (fine-grained,
this repository only, Contents: read and write) and keeps in their browser. Three rows of
three places: add a page, name its design, credit the artist, move, replace, remove; a
"buyers may leave it empty" switch per row; the first look; a preview on the tee. The page
crops, scales and encodes each page in the browser (lossless WebP through libwebp as
WebAssembly) and publishes the pictures and the list as one commit, which the deploy puts
live. `build_designs.py` now refuses to run over uploaded designs. Details: PLAN step 17b.

**v0.9.1, step 17a (designs from a list):** the designs come from one list,
`public/designs/designs.json`, read and checked by `src/catalog.js`. Each slot offers none to
three pieces; a slot with none has no row; a slot marked `blank` gets an empty chip; a tee
always keeps at least one piece. The steps, the back's price, the tour and the full set follow
the list. Today's 3 × 3 is the first list, so the screen is unchanged. Details: PLAN step 17a.

v0.9 (commit afa3322):

Step 12, the fix pass from the review interview (PLAN decisions 60–69), is done:

- **Safari strip** (decision 62a): `.rail` (a flex row) used `padding-inline` for its
  scroll room, and Safari leaves the end padding out of what can scroll (WebKit bugs
  236634 / 316902). With three chips nothing could scroll sideways on a Mac. Now
  `.rail::before/::after` are spacers (`calc(50% - var(--chip) / 2 - var(--gap))`).
  Checked in Chromium and in WebKitGTK (Safari's engine). **Confirmed by the user on
  their Mac on 14 December 2026 (Safari 26.6).**
- **Whole torso when zoomed** (66): `printLayout` (`src/print.js`) measures the torso;
  the decal's `userData.focus.torso` = `{ center, size, width }`; `zoomFocus()` in
  `src/main.js` is used by the close look (peek) and the review; `frameClose` in
  `src/stage.js` fits a width as well as a height.
- **Tutorial button** (65): `#help.help-button`, a round pixel "?" left of the Scene
  button (top right), drawn by `round_button(HELP_ICON)` in `build_ui.py` →
  `src/ui/help.png`. A tap calls `tour.restart()` (from step 1). It is hidden while
  reviewing, asking or peeking.
- **Plain scene dropped** (67): scenes are Room → Casino → Tent city
  (`src/look.js`). A stored or linked `plain` falls back to the room. The plain green
  is still shown while a scene loads or if it fails (`src/stage.js`).
- **AI comments dropped** (64): `src/voice.js` is only the speech bubble
  (`say`, `hush`, `place`) for the tour's fixed lines. `worker/`, `VITE_AI_URL` and the
  reactions are gone.
- **Plan updated**: step 12 is ✅. New decision 70 / step 17 is the design-upload
  back end.

## 4. Open questions for the user (ask these first)

1. **A cut-off message.** The user wrote: "Also, we need to create a backend for
   uploading the designs. We can keep the button and sliders styles, but keep it flat
   to distinguish from the front-end. There is another thing - my next roster of design
   assets will be made only from" and the message stopped there. Ask how it ends: it may
   change the design format, the upload back end (step 17) and how pieces are made.
   *Answered 14 December 2026: decision 71. Three slots stay, each with none to three
   graphics (a design has one to three parts); step 17 is split into 17a and 17b.
   Payment, orders to the owner, and codes without a login are decisions 72 to 74
   (step 16).*
2. **Safari.** Which Safari version is on the Mac (Safari menu → About Safari)? Does
   browsing the chip strip sideways now work there (trackpad, wheel, drag)?
   *Answered 14 December 2026: Safari 26.6, and it works.*
3. **Clean-up the user can do.** The Cloudflare Worker from step 8, its secret (the API
   key) and the GitHub repository variable `AI_URL` are no longer used and can be
   deleted (Cloudflare dashboard → Workers; GitHub → Settings → Secrets and
   variables → Actions → Variables). Remind the user if they haven't done it.
   *14 December 2026: `AI_URL` is already gone. The repo and its `github-pages`
   environment have no variables or secrets. The user was reminded about the Worker
   and its key.*
4. **The upload page's key.** The owner makes it on GitHub and pastes it into the page
   (README, "Adding a design"). Never make it for them, ask for it, or type it in
   anywhere. If they haven't published from the page yet, offer to walk them through
   it, then check the commit it made and the deploy (`gh`).
5. **The order sheet's set-up** (README, "The order sheet"). The owner makes the Stripe
   account, the sheet and its web app. Stripe's secret key goes into the script's
   settings only: never ask for it, see it, or type it in anywhere. The web app's URL is
   not secret: when they give it, put it in `ORDER_SCRIPT` (`src/shop.js`), release, and
   ask them to try a test payment with `?shop=test` (card 4242 4242 4242 4242). Then
   check the row and the slip with them.
6. **Returns.** Does the buyer pay the postage for a return (proposed: yes)? Needed for
   the terms (16d).

## 5. What comes next (docs/PLAN.md, section 3, steps 13–17)

13. **A clearer strip** (decisions 62b–d). Design it with a short follow-up
    questionnaire first, with sketches of two or three layouts. Aims: pieces big enough to
    read; part switching that shows itself (for example part names as tappable tabs above
    the strip, besides the swipe); locking in as a clear action (a "Lock in" button or a
    check on the middle chip), not a hidden tap.
14. **The new Dr Gonzo** (63): the same character, better. Today the case floats near
    his left hand, the right hand with the cigarette is mangled, and the detail is poor.
    The user makes it with free tools and step-by-step help. Route chosen: a character
    creator app (PLAN section 3b: MPFB 2 + Blender + Mixamo, plus the checklist of what
    the app needs from the model). Then `npm run model`, refit the props
    (`src/props.js`), and check the print layout on the new shirt.
15. **Share my design** (69): an image of the tee (front, and the back if there is one)
    to save or share, and a link that opens the same design.
16. **Real checkout** (69, 72 to 81). Interview done (PLAN section 0d): the owner prints
    and posts; the EU and the rest of the world (€5 / €10 shipping); Stripe; sizes S to XL,
    unisex; a VAT-exempt business; 14-day returns. *Done: 16a payment and 16b orders to the
    owner in v0.9.3, against a pretend Stripe.* Next: the owner's set-up and a test payment
    (section 4, item 5), then 16c codes without an account, then 16d the terms and going
    live. Still to get from the owner: whether the buyer pays the postage for a return
    (proposed: yes).
17. **Design upload** (70, 71, 75). *Done: 17a (designs from a list) in v0.9.1, 17b (the
    upload page, storage in the GitHub repository) in v0.9.2.* The user chose step 16 next
    (14 December 2026); then 13. On 15 December 2026 the user said to carry on with 16a
    and 16b (sizes, the trip to Stripe and back, checks, docs, release).

Parked, not dropped: step 9, the game layer (daily theme, XP and unlocks, vote battles).

## 6. Code map (details in README, "Project layout")

- `src/main.js`: wiring, the render loop, the tap on the print (`openPeek`,
  `closePeek`, `dropPeek`, history entry `#look`), "Add a back?" (`askBack`), the
  review, keyboard. `window.tee` exposes internals for tests.
- `src/spin.js`: swipe/spin, double-tap (320 ms window, `onTap` fires after it), `locked`.
- `src/catalog.js`: the list of designs, read and checked; the full-set rule (pure, tested).
- `upload.html` + `src/upload/`: the upload page. `layout.js` (pure, tested): the list ↔
  places, each graphic's box on the page ↔ its place on the print, problems, the commit
  message. `image.js`: a page → its art, cropped and scaled; `encode-worker.js`: lossless
  WebP (jSquash). `github.js`: the GitHub calls (read at a commit; publish as blobs, tree,
  commit, branch). `main.js`: the page. `window.upload` exposes its state for tests.
- `src/parts.js` + `src/carousel.js`: a strip row per slot on offer, the empty chip. STEP 76 (chip 60 + gap 16).
  Native snap scrolling on touch; JS-driven wheel/trackpad (snap off, running total,
  settles 130 ms after the last event); mouse drag with fling.
- `src/review.js`: the review sheet, sizes and the size chart, hold to order (or to pay:
  `shop`, `setPay`, `paid`), tickets and gifts (history `#review`).
- `src/shop.js` (colours, sizes, `ORDER_SCRIPT`, `SHOP_OPEN`) and `src/checkout.js`
  (`?shop=test`, the call to the script, `tm.pending` while the buyer is at Stripe,
  `arrival()` on the way back). `src/main.js`: `restore()` and `welcomeBack()`.
- `sheet/`: the order sheet's script. `main.js` (pure: `checkout`, `paid`, `record`,
  `checkRecent`, `handle`), `apps-script.js` (Google's services; `doPost`, `doGet`,
  `setup`, `checkRecent`), `countries.js`; `npm run sheet` → `sheet/Code.gs`.
- `src/print.js`, `src/tee.js`, `src/graphics.js`: the print, the shirt colour, the designs (loads the list).
- `src/stage.js`, `src/lens.js`: renderer, camera framing (`focusOn`), scenes, the
  frame-rate guard (steps down on slow phones; body class `lite`).
- `src/room.js`, `src/casino.js`, `src/tents.js`, `src/scene-kit.js`: the three scenes.
- `src/tour.js`, `src/voice.js`: the first-visit tour and its speech bubble.
- `src/sound.js`, `src/look.js`, `src/props.js`: sounds, the Scene button, cigarette and suitcase.

## 7. Checking changes

- `npm test` for the list of designs, the upload page's arithmetic, the pricing and gift
  rules, and the order sheet's script (against `test/fake-shop.mjs`, a pretend Stripe and
  sheet; also `sheet/Code.gs` up to date and run in a pretend Google Apps Script). After
  changing `sheet/` or what it uses in `src/`, run `npm run sheet`.
- `e2e/checkout.js` runs the game against the script with the pretend Stripe. It needs a
  build that names a pretend script, on its own port (see `e2e/README.md`). Vite allows
  one preview server per project: start a second with `--bypass-lock`.
- Browser checks are in `e2e/` (see `e2e/README.md`): Playwright Chromium scripts
  against `vite preview --port 4173`, and a WebKit (Safari engine) strip check through
  WebKitGTK WebDriver under `xvfb-run`. Software GL is slow: wait for animations to
  settle rather than fixed short sleeps. `e2e/upload.js` checks the upload page against a
  pretend GitHub (no real calls) and also runs in Playwright's WebKit.
- In a Claude Code cloud session, Playwright's Chromium is preinstalled. That session's
  proxy may block `johnytrip.github.io`; check the deploy with
  `gh api "repos/johnytrip/teemasher3000/actions/runs?head_sha=<sha>"`.

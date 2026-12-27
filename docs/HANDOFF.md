# TeeMasher 3000: handoff for the next Claude Code session

Written 14 December 2026, after v0.9; sections 3 to 7 brought up to v0.10.2 (the shop's terms, 15 December 2026). A new session (another account) continues from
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
- Commands: `npm install`, `npm run dev`, `npm run build`, `npm test` (61 unit tests),
  `npm run test:server` (the shop's server in Cloudflare's runtime; `npm install` in
  `server/` first), `npm run model` (source model → optimized model).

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
- The owner doesn't use Google. Build on what they already have: GitHub, Cloudflare (the
  shop's server, decision 82) and Stripe.
- Ideas the user asked to keep for later were folded into `docs/PLAN.md` long ago; the
  steps below are the current list.
- **The owner's UI rules** (16 December 2026). Behaviour: visible feedback within 100 ms;
  default, hover, focus, selected, disabled, loading and error states; undo rather than
  confirmation dialogs; current choices on screen; constraints and good defaults, and
  errors that say what happened and how to fix it; buttons labelled with what they do.
  Markup: native elements first; targets at least 44 × 44 px; contrast 4.5:1 (3:1 for
  large text); everything by keyboard with a visible focus ring; every drag also works
  with a single tap; icon-only buttons named; prefers-reduced-motion respected; sound can
  be muted. Layout: mobile first, working at 320 px wide and 200% zoom; colours, spacing
  and type from tokens (`src/ui/kit.css`, `src/tokens.css`); no texture or image right
  behind small text; experiment in the artwork, keep controls conventional. Performance:
  LCP 2.5 s or less, INP 200 ms or less, CLS 0.1 or less; space kept for images and the 3D
  view. **Before calling a task done:** run the main flow by keyboard only and on a
  phone-sized screen, and say which rules couldn't be verified.

## 3. Where it stands: v0.12.3 is live

**Hardening after three code audits (27 December 2026):** the tests run on every pull request
and before every deploy; the built pages have a Content Security Policy (`scripts/csp.mjs`);
the shop's server limits how often one address may ask, stops reading a request that is too
big, and asks Stripe for its status page once a minute at most; a paid order uses up only
codes held by its own payment or by none; a `?paid=` link of another payment no longer marks
the design waiting on the device as paid; the upload page keeps the GitHub key for the tab
only, unless the owner ticks a box. Left as they are, on purpose: the order's credits come back
to whoever has the payment's id (that is how a buyer who closed the page gets them), the
status page names missing seller details (the terms page shows the same), and the phone keeps
a code the server didn't mention (dropping it could lose a buyer's credit). The pretend
order's gift codes (`src/gift.js`) can go once the shop is open.

**v0.12.2 and v0.12.3:** the black patch on the back of his shorts is gone, and so is the
black strip on the inside of his left leg that showed when he was half-turned. The darkening
meant for the crotch had also covered the seat and the insides of the legs (a slip from
v0.10); it now fades down the leg. The seat and the insides of the legs tilt to the floor and
caught only the scene's dim floor light; they are lit as if the cloth hung straight
(`hang_cloth` in `scripts/character/lowpoly.py`). His shape is the same. The build now gives
the same result every time (the skin in the rips used to come out bright or brown by chance).
After any change to him, look at him half-turned too, not only from the front and back.

**v0.12.1:** the tour's bar sits just above the strip, under his feet (on an iPhone with
Safari's bars it was over his legs); the name plate goes above it while the tour is on.

**v0.12, the owner's to-do list (step 20, decisions 96 to 101):** he stands more in the
middle (`stage.js`, `FRAME`), and on a short screen his feet stay above the strip; a much
brighter front light on him in every scene, so the tee's colour shows (black, olive and
cream now read apart); the chips are 1.25× bigger (75 px, a 25-kit-pixel slot) and the
strip sits 39 px above the bottom edge; the part marks sit beside him, at the left,
halfway down. His news (a gift, credits, a paid order, a full set, "Pick at least one
piece first.", "Tap the print to review your order.") is said in a speech bubble of its
own (`tell()` in `main.js`, a second `voice.js`): a magenta frame and a pixel "!", so it
doesn't pass for the tour, whose bubble steps aside meanwhile. A full set sets off pixel
fireworks round the print (`fireworks.js`, the kit's `burst-*` sheets). **?** opens and
closes the tour, resuming at the step it was left on (also after Skip or a reload;
`tm.tour.at`); after the last step it starts from step 1. Tab to a chip and Enter picks
that chip. The page can't be zoomed (pinches stopped, no double-tap zoom); a page zoomed
anyway can still pinch back out. The review's Front/Back plate has a pixel rotate symbol;
the Chart button stays dark. Step 18's arrows are gone (the owner didn't find them
useful): double-tap and F still turn him, but nothing on screen says so (PLAN, step 20).
The portrait-to-landscape "stretch" couldn't be seen here (Chromium and WebKit, the
picture keeps its shape): it waits on the owner's iPhone. The stills were made again.

**v0.11.1, step 19's checks on this Mac (decisions 93 to 95):** every action answered in
40 to 72 ms; the shop's screens and the upload page were checked against the owner's
rules. Fixed, as the owner chose: the order button also orders with two taps ("Tap again
to order"), for VoiceOver's double-tap or a hand that can't hold; the still is asked for
first, before the stylesheet and the 3D files (it came at 1.4 to 3.1 s on slow 4G); the
"Terms and privacy" link is 44 px tall; four messages say what to do next; the upload page
has 44 px controls, focus rings and the game's tokens. Still to do with the owner: the
iPhone run (VoiceOver, Reduce Motion, mobile data) and the real Safari (`safaridriver
--enable`, typed by the owner). Android is not checked (no Android phone).

**v0.11, step 18's design changes (decisions 90 to 92):** while the 3D view loads, the
page shows a still of him in the scene the phone last used (`public/stills/`, made from
the game by `scripts/stills/`), and the live view fades in over the same picture. A left
and a right arrow at the screen's edges, halfway down, turn him that way to the other
side with one tap, like a swipe; they replace v0.10.3's Turn plate. Remake the stills
after changing the character, a scene or the first design (README, "The still images").

**v0.10.3, the UI review:** the game was checked against the owner's UI rules (section 2)
and every failure fixed, keeping the look: dark text on the pink buttons (5.6:1), a
readable dark "Pick a size" in place of a faded one, chip prices that don't fade,
44 px targets (part marks, cm/in, "Have a gift code?", Skip, the summary), hover states
for a mouse, panels that hold keyboard focus (the lobby behind them is inert), Escape
closing the review, focus back on the strip afterwards, the CRT's scanlines and glass
under the controls (the bezel stays on top), a **Turn** plate under the Scene button
(the other side in one tap), and spacing, type and effect colours as tokens
(`src/tokens.css`). Still to check on real devices: `docs/PLAN.md`, step 19. Planned
design changes (a still image while loading, rotate buttons): step 18.

**v0.10.2, step 16d's terms (decisions 80, 81 and 87 to 89):** the shop's terms and
privacy notice are one plain page, `terms.html`: who sells, buying a tee, credits and
gifts, delivery (posted within 3 weeks), returns (14 days; the buyer pays the postage
back, and gets everything paid refunded), faulty tees, and privacy. The seller's details
(name, address, business ID, email, phone, VAT note) come from the shop server's
settings (`SELLER_*`, set like Stripe's key), so they stay out of GitHub; the page says
"not given yet" until the owner sets them. In the real shop the review says the posting
time and the returns under the order button, with a link to the page. The text is a
plain draft for the owner to check, not legal advice. Going live (the live key and
`SHOP_OPEN`) waits for the owner's set-up (section 4, item 5).

**v0.10.1, step 16c (codes and credits without logging in, decisions 74 and 84 to 86):**
every credit earned and every gift is a code the shop's server makes and keeps
(`TEE-XXXXX-XXXXX`, `src/codes.js`), good once on any phone, with no account. The server
makes a paid order's credits when it records it, checks the codes an order uses, holds
them for one payment page at a time, and marks them used with the order's number (the
table `codes` in `server/store.js`). The phone keeps its codes (`src/wallet.js`,
`tm.wallet`) and asks what they're worth on each visit. A save card in the done view
gives a link with all of them, to send to oneself (no email: decision 82). A gift lends
its credit: the friend gets a piece off any order within 30 days (decision 84), and the
credit comes back when the gift is used or the 30 days are over (85). A lost phone loses
its codes (86); the owner can look them up by order number (README, "The shop's server").
Like 16a, it runs only in the test shop (`?shop=test`); the pretend order keeps its
counts and `TEE-XXXXX` gifts. A phone that opened a payment page and came back another
way asks the server on its next visit, so a paid order is never lost. Checked with
`npm test` (73), `npm run test:server` (8) and the new `e2e/codes.js` in Chromium and
WebKit. The server isn't deployed yet: the owner's set-up waits (section 4, item 5).

**v0.10, step 14 (the new Dr Gonzo, decisions 63 and 83):** he was rebuilt in Blender from
scripts (`scripts/character/`, MPFB 2's body and game skeleton) after the owner's own
turnaround sketch, then made low-poly in the late-90s skate-game style the owner chose: 2,715
triangles, flat facets, the detail and shading painted into two textures, 265 KB (the old
model: 172,814 triangles, 1.9 MB). An easy stance with his weight on one leg; a boxy,
washed-out black tee with stains as its own mesh (`Tee`), so the print and the shirt colours
sit on it cleanly; ripped denim shorts, slouchy socks, black skate shoes with our own wave
stripe, a bucket hat, aviator glasses. An 8-second idle: he breathes, sways, looks about.
The game's case and cigarette (`src/props.js`) sit in his hands from the new finger bones.
The owner approved the renders on 15 December 2026 ("Yes, put him in"). The owner's sketch
and the comparison renders are on this Mac only (`assets-src/character/reference/`,
`renders/`, kept out of git): ask before putting the sketch in the public repo.

**v0.9.4, the shop's server moves to Cloudflare (decision 82):**
the owner doesn't use
Google, so the order sheet's script became a small Cloudflare Worker (`server/`) on the
owner's free account, deployed with `npx wrangler deploy` as in step 8. It does the same
work: checks and prices the order, makes Stripe's payment page, and numbers each paid order
in its D1 database (no names or addresses there). The number and what to print go on the
payment in Stripe, where the owner reads the orders (dashboard, iPhone app; Stripe emails
them at each payment). It was checked in Cloudflare's own runtime on this Mac (Miniflare)
against a pretend Stripe, and the game against it. **Still off on the live site**:
`SHOP_SERVER` in `src/shop.js` is empty until the owner has deployed it (README, "The
shop's server").

**v0.9.3, steps 16a and 16b (payment, orders to the owner):** the review has sizes (S to XL,
from the owner's blank, with a size chart) and the hold waits for one. The real checkout
is built: the game sends the order to the shop's server (in v0.9.3 a Google Sheet's
Apps Script; since v0.9.4 the Cloudflare Worker above), which checks and prices it, makes
Stripe's payment page, and records each paid order once. Only a device opened with
`?shop=test` pays, in test mode, until 16d opens the shop. Details: PLAN step 16.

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
5. **The shop's server set-up** (README, "The shop's server"). The owner makes the
   Stripe account and turns on its emails, then in `server/` runs `npm install`,
   `npx wrangler login` and `npx wrangler deploy` on their Cloudflare account (the one
   from step 8). Stripe's secret key goes into Cloudflare only, with
   `npx wrangler secret put STRIPE_SECRET_KEY`, typed by the owner: never ask for it,
   see it, or type it in anywhere. The server's address is not secret: when they give it,
   put it in `SHOP_SERVER` (`src/shop.js`), release, and ask them to try a test payment
   with `?shop=test` (card 4242 4242 4242 4242). Then check with them that the payment in
   Stripe shows the order number and what to print. The user said "Later" to the
   walkthrough on 15 December 2026. Since v0.10.2 the set-up also has their details for
   the terms page: six `npx wrangler secret put SELLER_…` commands they type themselves
   (README, step 5), and the terms page's address in Stripe's public details. Never ask
   for these details in the chat or put them in the repository (decision 88).
6. **Returns.** Does the buyer pay the postage for a return (proposed: yes)? Needed for
   the terms (16d). *Answered 15 December 2026: yes, and they get everything they paid
   back (decision 87).*
7. **Before going live,** ask the owner to read the terms page through (with an
   accountant or lawyer if they like): the VAT note's wording, and whether their country
   asks a shop to name a consumer dispute body. The text is a plain draft, not legal
   advice.

## 5. What comes next (docs/PLAN.md, section 3, steps 13–17)

13. **A clearer strip** (decisions 62b–d). Design it with a short follow-up
    questionnaire first, with sketches of two or three layouts. Aims: pieces big enough to
    read; part switching that shows itself (for example part names as tappable tabs above
    the strip, besides the swipe); locking in as a clear action (a "Lock in" button or a
    check on the middle chip), not a hidden tap.
14. ✅ **The new Dr Gonzo** (63, 83), v0.10: see section 3. To change him: README,
    "Updating the character" (`scripts/character/build.sh`, then `export.py` and
    `npm run model`). Close any page that draws 3D before a build: Blender's bakes share
    the graphics chip, and a running game page made a 25-second stage take 15 minutes.
15. **Share my design** (69): an image of the tee (front, and the back if there is one)
    to save or share, and a link that opens the same design.
16. **Real checkout** (69, 72 to 82, 84 to 89). Interview done (PLAN section 0d): the owner prints
    and posts; the EU and the rest of the world (€5 / €10 shipping); Stripe; sizes S to XL,
    unisex; a VAT-exempt business; 14-day returns; the server on Cloudflare, not Google
    (82). *Done: 16a payment and 16b orders to the owner in v0.9.3, their server moved to
    Cloudflare in v0.9.4, against a pretend Stripe; 16c codes without an account in
    v0.10.1; 16d's terms page in v0.10.2.* After the shop review (21 December 2026,
    PLAN section 0k): first step 13, then step 21 (a "How credits and gifts work" card),
    then the owner's set-up and a test payment (section 4, item 5), then going live: the
    live key, and `SHOP_OPEN = true`. Every shop rule stays as built (decisions 102 to 106). (Return postage: the buyer pays, decision 87.)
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
  `shop`, `setPay`, `paid`), tickets and gifts, the save card (history `#review`).
- `terms.html` + `src/terms.js` (the seller's details from the server, `{ do: 'seller' }`)
  + `src/terms.css`: the shop's terms and privacy page. `POSTED_WITHIN` and `RETURN_DAYS`
  in `src/shop.js`; `test/terms.test.mjs` keeps the page's numbers in step with the game.
- `src/wallet.js` (`createWallet`: the real shop's codes, or the pretend order's count;
  `take`, `give`, `forOrder`, `placed`, `refresh`) and `src/codes.js` (`makeCode`,
  `readCode`, `readCodes`, `codeLink`). `src/gift.js` is the pretend order's gifts only.
- `src/shop.js` (colours, sizes, `SHOP_SERVER`, `SHOP_OPEN`) and `src/checkout.js`
  (`?shop=test`, the call to the server, `tm.pending` while the buyer is at Stripe,
  `arrival()` on the way back, `codes`, `gift`). `src/main.js`: `restore()`,
  `welcomeBack()` (paid, unpaid, and `check`: a payment page left another way), the
  `?code=` / `?gift=` link, and `tell()` (news, one at a time, once he's in).
- `server/`: the shop's server, a Cloudflare Worker. `main.js` (pure: `checkout`, `paid`,
  `record`, `checkRecent`, `codesNow`, `giveGift`, `stateOf`, `sellerOf`, `handle`,
  `status`),
  `store.js` (the D1 tables `orders` and `codes`: every write one statement or one batch),
  `worker.js` (Cloudflare's side: `fetch` with the origin check, `scheduled`), `countries.js`,
  `wrangler.toml` (name, D1 binding `DB`, the 10-minute cron, `SITES`), `test/local.mjs`
  (it in Miniflare, from the `wrangler deploy --dry-run` bundle).
- `src/print.js`, `src/tee.js`, `src/graphics.js`: the print (measured on points spread over the
  tee's triangles), the shirt colour (the tee's own texture, tinted), the designs (loads the list).
- `src/character.js`: loads the model; the print goes on the mesh named `Tee`.
- `scripts/character/`: Dr Gonzo in Blender, stage by stage (`build.sh`), and `export.py`
  (the game's export with the idle).
- `src/stage.js`, `src/lens.js`: renderer, camera framing (`focusOn`), scenes, the
  frame-rate guard (steps down on slow phones; body class `lite`).
- `src/room.js`, `src/casino.js`, `src/tents.js`, `src/scene-kit.js`: the three scenes.
- `src/tour.js`, `src/voice.js`: the first-visit tour and its speech bubble (a second
  bubble, `#tip`, says his news: `tell()` in `main.js`).
- `src/fireworks.js`: a full set's pixel bursts round the print.
- `src/sound.js`, `src/look.js`, `src/props.js`: sounds, the Scene button, cigarette and suitcase.

## 7. Checking changes

- `npm test` for the list of designs, the upload page's arithmetic, the pricing and gift
  rules, the codes, the wallet, and the shop's server's logic (against
  `test/fake-shop.mjs`, a pretend Stripe, and `test/d1.mjs`, Node's own SQLite dressed as
  D1; Node 22.13 or later).
- `npm run test:server` runs the server as Cloudflare would: the bundle from
  `wrangler deploy --dry-run`, in workerd through Miniflare 5 (its options take one
  `config` per worker: `manifest`, `env` bindings typed `text` and `d1`, `triggers`; the
  outbound fetch goes in `dev.outboundService`), with a real D1 and the pretend Stripe.
  It needs `npm install` in `server/` (wrangler is the folder's only dependency).
- `e2e/checkout.js`, `e2e/codes.js` and `e2e/terms.js` run the game against that server
  with the pretend Stripe (all through `e2e/shop-kit.js`). They need a build that names a pretend server,
  on its own port (see `e2e/README.md`). Vite allows one preview server per project:
  start a second with `--bypass-lock`.
- Browser checks are in `e2e/` (see `e2e/README.md`): Playwright Chromium scripts
  against `vite preview --port 4173`, and a WebKit (Safari engine) strip check through
  WebKitGTK WebDriver under `xvfb-run`. Software GL is slow: wait for animations to
  settle rather than fixed short sleeps. `e2e/upload.js` checks the upload page against a
  pretend GitHub (no real calls) and also runs in Playwright's WebKit.
- In a Claude Code cloud session, Playwright's Chromium is preinstalled. That session's
  proxy may block `johnytrip.github.io`; check the deploy with
  `gh api "repos/johnytrip/teemasher3000/actions/runs?head_sha=<sha>"`.

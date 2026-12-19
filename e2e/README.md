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
| help1 | the Tutorial (?) button opens and closes the tour, resuming; hidden while peeking; scene order |
| snd3 | Sound switch |
| cycle2 | Scene button order Room → Casino → Tent city |
| wheel6 | strip: wheel notches, trackpad streams, drags, flicks (Chromium) |
| still | the still while it loads (step 18): the last scene's picture, a phone's cut or the wide one, up before the 3D view and gone after it. `node e2e/still.js http://localhost:4173/` |
| look12 | the owner's to-do list (v0.12): no turn arrows, 75 px chips, the strip clear of the edge, the part marks beside him, his feet above the strip (also sideways), Enter on a side chip, the full set's fireworks, his news bubble with its "!", ? opening and closing the tour where it was (after Skip and a reload too, from step 1 after the end), no page zoom, 320 px. `node e2e/look12.js http://localhost:4173/` |
| checkout | the real checkout (steps 16a, 16b) against the shop's own server: the bundle a deploy uploads, in Cloudflare's runtime on this computer with its own database (`server/test/local.mjs`, Miniflare), and a pretend Stripe (`test/fake-shop.mjs`); every call to the server's address and checkout.stripe.com is answered by the check, any other outside request refused: `?shop=test`, sizes and the size chart (cm, inches), the order sent as a simple request, the server's answer for this page only, Stripe's page and back unpaid (the design restored), Stripe failing, no connection, paid (the order number, one row in the database, what to print on Stripe's payment), a reload, the pretend order without the switch, the sizes and chart on a 320 px phone. It needs `npm install` in `server/`, and its own build, which names a pretend server, on port 4174 (see below). Also in WebKit: `node e2e/checkout.js http://localhost:4174/ webkit`. (In Playwright's WebKit on the Mac, mouse clicks on the game page land far from where they are aimed, about 1,100 px off, though the page's own hit testing is right; there the check presses buttons with the keyboard.) |
| codes | credits and gifts as codes (step 16c), against the same server and pretend Stripe as checkout (both use `shop-kit.js`), with four phones: a full set earns two credit codes; one kept, one given (the gift's code, link and last day); the save card's link; the friend opens the gift's link, pays €5 less, and comes back from Stripe without its redirect (the order is found paid); the giver's credit comes back, with a word; a payment page left unpaid (its codes freed, Stripe's page closed); both credits used (€0 lines); the save link on another phone; used, mistyped and prototype codes typed; the prototype's pretend tickets and gift link without `?shop=test`. Same build and port as checkout; also in WebKit |
| terms | the shop's terms page (step 16d), against the same server, whose settings hold made-up seller details: the review's line before payment (posting, returns) and its link, the page in a tab of its own with the seller's details from the server (email and phone as links), the game's tab keeping the design, the page at 390 and 320 px, no connection (the details not given, and why), and no line in the prototype. Same build and port as checkout; also in WebKit |
| upload | the upload page against a pretend GitHub (the script answers every call to api.github.com and refuses any other outside request; the key is made up): a refused key, signing in, today's list and pictures, the preview, a phone's width, reading pages (today's artwork page, a half-size page, another shape, no transparency, empty, not a picture), a design twice in a row, moving, the switch, the first look, publish as one commit (pictures, tree, commit, branch; the new picture lossless and alike to the script's), someone else saving first. Also runs in Playwright's WebKit: `node e2e/upload.js http://localhost:4173/ webkit` |

The checkout check's build (Vite allows one preview server per project, hence
`--bypass-lock` when the other one runs):

```bash
VITE_SHOP_SERVER=https://teemasher-shop.e2e-test.workers.dev/ npx vite build --outDir /tmp/dist-shop
npx vite preview --outDir /tmp/dist-shop --port 4174 --strictPort --bypass-lock
node e2e/checkout.js
node e2e/codes.js
node e2e/terms.js
```

WebKit (Safari's engine) through WebKitGTK's WebDriver (Linux, needs
`apt-get install webkit2gtk-driver xvfb`):

```bash
cd e2e && xvfb-run -a -s "-screen 0 1440x1000x24" ./wkrun.sh wk2.mjs http://localhost:4173/
```

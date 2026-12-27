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
| 4. Price and buy | €5 per piece, tee colour, guided lock-in, review screen, hold to order | ✅ v0.4 |
| 4b. Review polish | The whole design, sharp, on the shirt in the review | ✅ v0.4.1 |
| 5. Credit loop | Keep or gift each credit as a ticket; friends redeem a link or code | ✅ v0.5 |
| 5b. Laptop controls | Drag the strip with a mouse; keys work without clicking the strip first | ✅ v0.5.1 |
| 5c. Review touches | Tap the print: review ↔ editing; sheet swipe vs hold fixed; tee info; three designs per part | ✅ v0.5.2 |
| 6. Front and back | After the front, "Add a back? +€15"; the back's three pieces; both sides in the review | ✅ v0.6 |
| 7. Arcade look (test) | A Test button switches the style: clean or late-90s arcade (the live background was tried and dropped) | ✅ v0.7 |
| 7b. Pixel arcade style | The arcade style redrawn from the pixel-art UI kit | ✅ v0.7.1 |
| 7c. The room | A 3D room after the mood photo behind the character: green window light, a magenta pool, film grain | ✅ v0.7.2 |
| 7d. The real designs | The artists' three designs (3 × 3 pieces), stacked as layers | ✅ v0.7.3 |
| 7e. Polish pass | Rotation fix; double-tap turns round; one pixel style in the room's colours, round chips, depth; Room on/off | ✅ v0.7.4 |
| 8. AI character (test) | He reacts to your choices in a speech bubble, a new line every time (dropped in v0.9: he says the tour's lines only) | ✅ v0.8 |
| 8b. Smoothness | Slow phones draw fewer pixels instead of stuttering; three.js cached apart from the game; dead code out | ✅ v0.8.1 |
| 8c. Print and scenes | The print bigger and centred on the shirt, front and back; a Scene button: Room, Casino, Tent city, Plain, the controls in each scene's colours | ✅ v0.8.2 |
| 8d. First-visit tour | He talks you through it in his speech bubble, a step at a time: spin, colour, pieces, parts, lock in; Skip any time | ✅ v0.8.4 |
| 8e. Every phone | The room's colours in every scene; the Scene button picks one at random; sound that starts on iPhones (and plays with the silent switch on); the tour fits small and sideways screens; slow phones drop blur, then shadows; dead code out | ✅ v0.8.5 |
| 8f. Lighter and faster | Tent city rebuilt as an LA sidewalk encampment after the end of the world; the review's light film grain everywhere; the character a third smaller to download, with a sixth of the texture memory; big screens and Firefox on a Mac load and run faster | ✅ v0.8.6 |
| 8g. A closer look | A tap on the print zooms in on the design; one still being made says so and offers the way back to editing. The Scene button is one round button with a pictogram of the scene | ✅ v0.8.7 |
| 8h. Mac strip | The chip strip scrolls in Safari on a Mac (trackpad, mouse wheel, drag); the Scene button goes through the scenes in order | ✅ v0.8.8 |
| Review | A questionnaire through the whole project; what it decided and what comes next (steps 12 to 17) is in docs/PLAN.md, sections 0c and 3b | ✅ |
| 12. Fix pass | The chip strip scrolls sideways in Safari on a Mac; zoomed in, the whole torso shows; a Tutorial button (?) starts the tour again; the plain background and his AI comments are gone | ✅ v0.9 |
| 13. A clearer strip | Bigger pieces, part switching and locking in that show themselves (designed with a short questionnaire first) | |
| 14. The new Dr Gonzo | Dr Gonzo remade after the owner's own turnaround sketch, low-poly like a late-90s game: an easy stance with his weight on one leg, a boxy washed-out tee with stains (its own mesh, so the print and the colours sit on it cleanly), ripped denim shorts, slouchy socks, black skate shoes; he breathes and looks about; a seventh of the old download; no more black patches on the back of his shorts (v0.12.3) | ✅ v0.10 |
| 15. Share my design | An image of the tee to save or share, and a link to the same design | |
| 16a. Payment | Pick a size (S to XL, with a size chart); hold to pay opens Stripe's payment page for exactly that tee (the address and card go there) and comes back to the order, numbered. For now only on a device that opened the site with `?shop=test`, in Stripe's test mode; everyone else keeps the pretend order. Set up once: "The shop's server" below | ✅ v0.9.3 |
| 16b. Orders to the owner | Each paid order gets its number (TM-0001 on) from the shop's server, a small program on the owner's Cloudflare account, which writes it on the payment in Stripe with what to print: the owner reads the orders in Stripe's dashboard and iPhone app, and Stripe emails them at each payment. One the page never reported (the buyer closed it) is found within 10 minutes. (In v0.9.3 the server was a Google Sheet's script) | ✅ v0.9.4 |
| 16c. Codes and credits | Each credit earned and each gift is a code the shop's server keeps (`TEE-XXXXX-XXXXX`), good once on any phone, with no account. The phone keeps them, and a link the buyer sends themselves puts them on another phone. A gift takes a piece off a friend's next tee if they order within 30 days; the giver's credit comes back when it's used, or after the 30 days if it isn't (decisions 74, 84 to 86). For now in the test shop (`?shop=test`), like 16a | ✅ v0.10.1 |
| 16d. Terms and going live | The shop's terms and privacy notice, one plain page (`terms.html`): who sells (the owner's details, kept in the shop server's settings, not in GitHub), prices without VAT, credits and gifts, posting within 3 weeks, returns within 14 days with the buyer paying the postage back, faulty tees, and what the shop keeps. Before payment the review says when the tee is posted and how returns work, with a link to the page (in the test shop for now). Then Stripe's live mode, open to everyone, once the owner's set-up is done (decisions 80, 81, 87 to 89) | terms ✅ v0.10.2; going live waits for the set-up |
| 17a. Designs from a list | The designs come from one list (`public/designs/designs.json`): each part offers one to three pieces, or isn't offered; a part the list allows may be left empty (an empty chip); the steps, prices, tour and full set follow the list. Today's 3 × 3 is the first list, so nothing changes on screen | ✅ v0.9.1 |
| 17b. The upload page | The owner's page for the designs (`upload.html`, not linked from the game): sign in once with a GitHub key; in three rows of three places add, name, move, replace or remove graphics; let buyers leave a row empty; see the stack on the tee; publish it all in one save, live a few minutes later. Flat, in the game's colours | ✅ v0.9.2 |
| UI review | The game checked against the owner's UI rules (`docs/HANDOFF.md`, section 2) and every failure fixed: contrast on the pink buttons and chip prices, 44 px targets, hover states, panels that hold keyboard focus, Escape, focus back on the strip, the CRT's lines under the controls, a one-tap Turn, spacing and type as tokens | ✅ v0.10.3 |
| 18. Design changes | While it loads, a still picture of him in the scene the phone last used, and the live 3D view fades in over the same picture; an arrow at each edge, halfway down, turns him that way to the other side (in place of the Turn plate) | ✅ v0.11 |
| 19. Checks still to do | Checked on this Mac (v0.11.1): every action within 100 ms, a first visit over slow mobile data (the still now downloads first), the test shop's screens (a 44 px terms link, messages that say what to do next), the upload page (44 px controls, focus rings, the game's tokens); and a tap twice orders, for a screen reader or a hand that can't hold. Still to do with the owner: the iPhone run with VoiceOver, the real Safari | ✅ v0.11.1 (part) |
| 20. The owner's to-do list | He stands more in the middle, a brighter light on him (the tee's colours show); chips 1.25× bigger and the strip higher; the part marks beside him; his news (gifts, credits, a full set, a paid order) in his own speech bubble, magenta with a "!"; pixel fireworks round the print on a full set; ? opens and closes the tour where it was left; Enter on any chip picks it; no page zoom; Front/Back has a rotate symbol; a darker Chart button; the arrows from step 18 are gone; the tour's bar under his feet (v0.12.1) | ✅ v0.12.1 |
| 21. How credits and gifts work | A short card that explains the shop's rules in plain words (after step 13, before the shop opens) | |
| 9. More game layer | Daily theme, unlocks, vote battles | |
| 10. Character props | Cigarette in his right hand; old light-brown leather suitcase with the gonzo logo | ✅ v0.7.5 |
| 11. Juice and CRT finish | Old CRT screen look ✅ v0.7.6; casino sounds with a Sound switch ✅ v0.8.3; emotes next | part |

## Try it on your phone

**Claude artifact (private link, still at step 1):** https://claude.ai/artifact/TatDNQhndGrsJh71ViHhsB
The model is uploaded to the artifact as an asset, and the build points at it:

```bash
VITE_MODEL_URL=/_blob/<asset id> npm run build
```

**GitHub Pages:** https://johnytrip.github.io/teemasher3000/ is redeployed on every push to `main`
(`.github/workflows/pages.yml`), once every test passes; the same tests run on each pull request
(`tests.yml`). The built pages carry a Content Security Policy (`scripts/csp.mjs`): only the
site's own scripts run, and pages reach only the addresses it names. A page that needs another
site has to be given it there.

**Local, same Wi-Fi:**

```bash
npm install
npm run dev
```

Open the `Network:` address it prints on your phone.

## Gestures

| Gesture | Does |
|---|---|
| Swipe left/right anywhere | Spin. A slow release lands back on the nearest face; a flick spins on and lands on the front or back. |
| Double-tap (or F on a keyboard) | Turn round: edit (or, in the review, show) the other side. With no back yet, it offers one; Skip turns back to the front. |
| Tap the print | Zoom in on the design. A finished one (the guided flow has reached the review, and a back added later has all its parts too) opens the review. One still being made gets a close look with **"Not finished yet"** at the bottom (how many pieces are locked in, and the next part) and **Keep editing**; that button, a tap anywhere, a double-tap, Esc or the phone's back gesture returns to editing. Swiping up/down still changes the tee's colour. |
| Swipe up / down on the character | T-shirt colour: Black, Cream, Olive |
| Swipe the bottom strip sideways | Browse pieces for the current part (one to three, as the shop's list has them; a part the list lets you leave empty starts with an empty chip). The centred one is worn live. When the strip stops, the character turns to face you. |
| Swipe the strip up / down | Switch part: swipe up for the next part down (Upper → Center → Bottom, the parts the list offers), down to go back. The part's band glows on the chest. |
| Tap a chip | Bring it to the centre and wear it |
| Tap the middle chip | Lock that piece in and move on to the next part. Locked parts get a pink mark beside him, on the left. A full set (every part of one design) sets off pixel fireworks round the print, and he says its name. Locking the front's last part turns the character round and asks **"Add a back? +€15"** (€5 a piece: the back starts as a copy of the front): Add runs the same steps on the back, Skip opens the review. With nothing on that side, the last part doesn't lock: he says **"Pick at least one piece first."** |
| With a back | The strip edits the side that faces you: spin or double-tap to switch (the label says "Editing the back"). |
| In the review | The camera moves in until the print fills the screen; a small sheet below shows a summary and the order button. Swipe the sheet up (or tap Details) for every line and the shipping choice (EU or outside the EU), down again for less. With a back, **⟲ Back / ⟲ Front** (top right) turns the character, and Details can add or remove the back. Swipe up/down on the shirt to change its colour. Pick a size (**S M L XL**, under the total); **Chart** opens the size chart (cm or inches). **Hold** the order button until it fills to order (or tap it twice: the first tap says "Tap again to order", for a screen reader or a hand that can't hold): until a size is picked it says "Pick a size". A prototype: nothing is charged, except on a device opened with `?shop=test`, where the hold opens Stripe's test payment page and the order comes back numbered (see "The shop's server"); there, a line under the order button says when the tee is posted and how returns work, and **Terms and privacy** opens the shop's terms in a new tab. ‹ Edit, tapping the print, swiping the small sheet down, or the phone's back gesture returns to designing; back in the lobby, tapping the print opens the review again. The details also say what the tee is: 100 % organic cotton, made in the EU, printed with a mix of screen printing and heat transfers. |
| After ordering | Each credit earned is a ticket: swipe it **up to keep** it, **right to gift** it (or tap Keep / Gift to a friend). A gift shows a code and a link to share or copy (in the test shop, with the last day to use it). In the test shop, a card then offers a link with all your credits: send it to yourself, to keep them safe or to move them to another phone. |
| Gift link or code | Opening a gift's link (or typing its code under Details → "Have a gift code?") makes one piece of your next tee free. In the test shop the codes look like `TEE-XXXXX-XXXXX` and the links like `…/?code=TEE-…&shop=test`; the box there says "Have a code?" and takes credits too. The pretend order's gifts are `TEE-XXXXX`, as `…/?gift=TEE-XXXXX`. |
| Laptop | Click a chip (click the middle one to lock it in) or drag the strip sideways; click the three marks beside him, or drag the strip up/down, to switch part; the mouse wheel and a trackpad (two fingers, sideways or up/down) scroll the strip, and it settles on the next chip the way it went (one notch of the wheel, one chip). Keys work without clicking first: ←/→ browse, ↑/↓ switch part, Enter or Space locks in; Tab to a chip and Enter picks that one (it comes to the middle and locks in). On "Add a back?", Enter adds, Esc skips. In the review, hold the mouse button (or Space) on the order button. Tab moves through the controls of whatever is up (a panel holds the focus; the lobby behind it is out of reach), and Esc closes the size chart, then the details, then the review; afterwards the focus is back on the strip. Controls light up under the mouse. |
| Sound switch (top left) | Sound on or off (on at first). Remembered on the device. The sound starts with your first tap or key (browsers allow nothing before). It plays with an iPhone's silent switch on; while it is on, music from another app pauses, and switching Sound off lets it play. |
| Scene button (top right) | A round button with a pictogram of the scene behind him: a lit window (Room), a neon 7 (Casino), a tent under a red sun (Tent city). A tap moves on to the next scene, always in the same order (Room → Casino → Tent city → Room), and the pictogram with it. Or open the page with `?bg=room`, `?bg=casino`, `?bg=tents`. Remembered on the device. The controls keep the room's colours in every scene. |
| Tutorial button (?, left of Scene) | Opens the tour, at the step where it was left (also after Skip or a reload); a second tap closes it. Once it has been seen to the end, it starts again from step 1. |
| Pinch | Nothing: the page doesn't zoom, as in an app (the phone's own zoom and text-size settings still work). If it is zoomed anyway, pinching works until it is back to normal. |

On the first visit he talks you through it, a step at a time, in his speech bubble: spin him, change the tee's colour, try another piece,
switch part, lock a piece in. Each step waits until you have done it, and something done early
counts. A bar just above the strip shows the step, with **Skip** (the label goes above it meanwhile). His news (a gift, credits, a paid order, a full set,
"Tap the print to review your order") comes in a bubble of its own: a magenta frame with a "!" on its corner, so
it doesn't pass for the tour, whose bubble steps aside meanwhile. It steps aside while "Add a back?",
the close look or the review is up. It shows by itself once per device; the **?** button (top right) or `?tour` in the address shows it again. In the pretend order, credits, gifts sent and gift codes used
are kept in the browser; in the test shop each is a code the shop's server keeps, and the phone keeps the codes
(step 16c). Credits are used on the next order. To start fresh, run `localStorage.clear()` in the browser
console (in the test shop, save your credits' link first). To try a gift, gift a ticket, then open its
link in a private window or on another phone (your own link is recognised as yours).

## Project layout

```
index.html              the page: the still while it loads, stage, loader, the controls, the first visit's tour bar
src/main.js             start-up and the render loop
src/stage.js            renderer, camera framing, the scene behind him (a plain green while it loads), lights, floor shadow; the frame-rate guard
src/room.js             the 3D room after the mood photo: walls, window, bench, typewriter, its light
src/character.js        loads the rigged model, finds the tee, scales it, plays the idle loop
src/spin.js             swipe / inertia / snap / double-tap / face front or back
src/print.js            print canvas (three bands) + the projected print mesh, front or back
src/graphics.js         the designs from the list: their pieces as layers, drawing order, chip thumbnails
src/catalog.js          the shop's list of designs, read and checked; the full-set rule (pure, tested by npm test)
src/carousel.js         one strip row: snap scroller, live wear, chips fading with distance
src/parts.js            a row for each part on offer (Upper, Center, Bottom), the empty chip, the vertical swipe, lock-in
src/tee.js              t-shirt colour: the tee's own texture, tinted, its light and dark kept
src/review.js           the review sheet: order lines, shipping, the size and size chart, hold to order (or pay), tickets, gifts
src/pricing.js          prices, shipping, credits, gifts, artist pay (pure, tested by npm test)
src/shop.js             the tee's colours and sizes, the shop's server's address, whether the shop is open (pure)
src/checkout.js         the real checkout: ?shop=test, the order to the shop's server and Stripe's page, the way back
src/tokens.css          the design tokens besides the kit's colours: type sizes, spacing (in kit pixels) and the CRT's effect colours
terms.html              the shop's terms and privacy notice (step 16d), linked from the review; src/terms.js fills in the
                        seller's details from the shop's server, src/terms.css is its look
src/codes.js            credit and gift codes (TEE-XXXXX-XXXXX with a check character): made, read, links (pure, tested)
src/wallet.js           the buyer's credits and a friend's gift on the phone: codes the shop's server checks, or the
                        pretend order's count and gift
server/                 the shop's server on Cloudflare (see "The shop's server"): main.js (the logic: the order
                        checked and priced, Stripe's payment page, the order's number, credits and gifts, the
                        10-minute check), store.js (its database: the orders and the codes), worker.js
                        (Cloudflare's side: requests, the timer), countries.js (where a tee can ship),
                        wrangler.toml (its settings), test/ (it in Cloudflare's own runtime)
src/gift.js             the pretend order's gift codes (TEE-XXXXX with a check character), links, redeeming
upload.html             the owner's upload page (not linked from the game; see "Adding a design")
src/upload/             the upload page: main.js (the page), layout.js (where each graphic sits on the print,
                        and the list it publishes; pure, tested), image.js (a page → its art, cropped, scaled,
                        fewer levels), encode-worker.js (lossless WebP: libwebp as WebAssembly, in a worker),
                        github.js (reads the list and publishes it through GitHub), upload.css
test/                   tests for the list of designs, the upload page's arithmetic, the pricing rules, gift and
                        credit codes, the wallet and the shop's server (fake-shop.mjs: a pretend Stripe for it;
                        d1.mjs: a database like Cloudflare's, in memory)
e2e/                    browser checks by hand (Playwright, WebKit), see e2e/README.md
docs/HANDOFF.md         where the work stands, for a new session to pick up
src/style.css           the look: pixel art from the UI kit in the room's colours, on pixel shadows
src/ui/                 the kit's pieces the page uses, at 3x, and kit.css, which names them and the colours
                        (all made by scripts/pixel-ui/build_ui.py)
src/room/env.jpg        the mood photo as a light map (made by scripts/room/build_env.py)
src/look.js             the Scene button: which scene is behind him, remembered on the device
src/room.js             the room after the mood photo (comes with the page)
src/casino.js           the casino: slot machines, neon, a table with chips (loads when first chosen)
src/tents.js            tent city: an LA sidewalk encampment after the end of the world (loads when first chosen)
src/scene-kit.js        what the scenes build with: shapes, canvas textures, bulbs, a dot font, neon, light probe
src/lens.js             every frame goes through it: anti-aliasing, CRT colour fringing, and depth of field in the 3D scenes
src/props.js            what he holds: the cigarette (ember, smoke) and the old leather suitcase
src/props/              the gonzo logo for the suitcase, as an alpha mask (made by scripts/props/)
src/sound.js            the casino's sounds, made with Web Audio (no sound files), and the Sound switch
src/voice.js            his speech bubble: a line typed out by his head
src/tour.js             the tour: his lines, step by step, the bar with Skip, and restart for the ? button
public/models/          the optimized model the app loads (265 KB)
public/designs/         the shop's list (designs.json) and its pieces as the app loads them (made by scripts/designs/)
public/stills/          the stills shown while it loads: one per scene, a wide cut and a phone's (made by scripts/stills/)
assets-src/             character/dr-gonzo.glb, the character as Blender exports it (and the old model,
                        modern_dr_gonzo_v1.1-animated.glb, no longer used); brand/ holds the gonzo logo, room/
                        the mood photo, designs/ the artwork as delivered (A4 pages, 300 dpi)
scripts/character/       Dr Gonzo, built in Blender stage by stage (see "Updating the character")
scripts/optimize-model.mjs   source model → optimized model
scripts/pixel-ui/        the pixel-art UI kit (build_pixel_ui_kit.py) and build_ui.py, which writes src/ui/
scripts/room/            build_env.py: the mood photo → src/room/env.jpg
scripts/designs/         build_designs.py: the artwork pages → public/designs/
scripts/props/           build_logo.py: the gonzo logo → src/props/gonzo-logo.webp
scripts/stills/          capture.mjs and encode.py: the game's first frame in each scene → public/stills/
```

## Updating the character

Dr Gonzo is built in Blender from scripts, stage by stage (`scripts/character/`; Blender 5.3
with the MPFB 2 add-on, from Blender's extensions list):

```bash
scripts/character/build.sh
```

```bash
scripts/character/build.sh paint
```

The first builds every stage from the body up (a few minutes on an M1; close any page that
draws 3D first, as Blender's bakes share the graphics chip); the second starts at one stage
(`body rest clothes shoes head paint props lowpoly lowprops retro retroprops`). Each stage is
saved as `assets-src/character/stage-<name>.blend`. Those files stay out of git: the scripts
make them again.

- `body.py`: the body from MPFB's sliders (tall, thin, a long neck, low sloping shoulders),
  with a game skeleton that has finger bones.
- `pose.py` and `rest.py`: his stance (his weight on his right leg, the left hand closed round
  the case's handle, the right holding the cigarette between two fingers) becomes the
  skeleton's rest pose.
- `clothes.py`, `shoes.py`, `head.py`: the tee, the shorts with their rips, the socks, the skate
  shoes (our own wave stripe), the hair, the bucket hat and the glasses, made round him as he
  stands.
- `paint.py`: their colours and wear: the washed-out tee with its stains, stone-washed denim,
  the dirty socks and soles.
- `lowpoly.py`: the low-poly model. Each part is cut down to a few hundred triangles and its
  look is baked into one texture (the tee into its own), with the shading painted in, as old
  games did. The seat of his shorts and the insides of the legs are lit as if the cloth hung
  straight (`hang_cloth`): they tilt to the floor, whose dim light left them black from
  behind. The shadow between his legs fades down the leg (`shade_crotch`). `retro` is the
  level the game uses (about 2,700 triangles); `lowpoly` is a finer one (about 3,750).
  Look at him from every side after a change, half-turned too, not only front and back.
- `props_preview.py`, `turnaround.py`, `preview.py`, `compare.py`: the case and the cigarette
  for renders, and renders to check him against the owner's sketch (kept on the owner's
  computer, `assets-src/character/reference/`, not in git).

Then export him with his idle and make the game's file:

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b assets-src/character/stage-retro.blend -P scripts/character/export.py -- assets-src/character/dr-gonzo.glb
```

```bash
npm run model
```

`export.py` keeps the skeleton, the body and the tee, and adds the idle: an 8-second loop in
which he breathes, sways a little from the waist, looks about and swings his arms a touch,
with his feet still and his hands keeping their grip. `npm run model`
(`scripts/optimize-model.mjs`) compresses the mesh (meshopt), packs the skin weights into a
byte each, converts the textures to WebP and thins out the idle's keyframes. No mesh
simplification: it would blur the facets and move the tee's edges, which the print is
measured on.

The app plays the first animation whose name contains `idle`, puts the print and the shirt
colour on the mesh named `Tee`, and gives him the case and the cigarette itself
(`src/props.js`), placed from his finger bones.

## Adding a design

What the shop offers is one list, `public/designs/designs.json` (decision 71). It has three
slots, Upper, Center and Bottom, and each holds none to three pieces. A design has a piece in
one, two or all three of them: a line of text at the top, a picture in the middle, a line at
the bottom. Each piece comes as its own A4 page (300 dpi, transparent around the art), drawn
in its place on the shared page, so pieces from different designs line up when stacked.

### On the upload page

Open <https://johnytrip.github.io/teemasher3000/upload.html> (it isn't linked from the game).

1. The first time, sign in with a GitHub key. The page links to GitHub's form for a new key,
   already filled in: its name, one year, and the one permission it needs (Contents: read
   and write). There, under Repository access, choose Only select repositories and pick
   teemasher3000, then Generate token, and paste the key into the page. It goes to GitHub
   only. The tab forgets it when it closes; tick "Keep me signed in on this device" and that
   browser keeps it until you sign out.
2. Each row (Upper, Center, Bottom) has three places. In a place, Add a graphic (the whole
   page as delivered; dropping the file on the place works too), then name its design and
   credit the artist. Graphics with the same design name are one design: worn together they
   are its full set. ← and → move a graphic (the chips' order), Replace swaps its page,
   Remove takes it out. A row with no graphics isn't offered.
3. "Buyers may leave it empty" on a row gives that row an empty chip (decision 75).
   "First look" picks the design the site opens with.
4. The preview stacks one graphic of each row on the tee, in black, cream or olive. Click a
   graphic to show it there, or click it again to leave its row out.
5. Publish saves the pictures and the list to the repository in one change (a commit), and
   the site shows it a few minutes later. Any change can be undone on GitHub.

A page must have the same shape as the others (any resolution of the same layout) and a
transparent background round the art; the page says what's wrong otherwise. It finds the art,
crops it, scales it to print resolution and saves it losslessly, as the script below does.

### From the artwork files (before step 17b)

1. Put the pages in `assets-src/designs/` as `upper_graphicN.png`, `center_graphicN.png` and
   `bottom_graphicN.png`, where N is the design's number. Leave out the pages a design
   doesn't have. A slot takes at most three pieces.
2. Run `python3 scripts/designs/build_designs.py` (Python with `pillow` and `numpy`). It crops
   each piece, scales it to print resolution, writes `public/designs/N-part.webp` and puts
   the pieces and their places in the list, in the order of the design numbers (the order of
   the chips). `ART_WIDTH` sets how wide the widest artwork is on the shirt.
3. In the list, name the design (a new one is called "Design N") and add the artist's handle
   once known. Two more settings there:
   - `"blank": true` on a slot lets buyers leave it empty: its row starts with an empty chip
     (decision 75). Off, they pick one of its pieces.
   - `"start"`: the design the first look shows.

   The script keeps the names, the artists and these settings when it runs again. It
   builds the whole list from `assets-src/designs/`, so once designs come from the upload
   page it stops and says so, unless run with `--force` (which would drop them).

The site checks the list as it loads (`src/catalog.js`); a broken one stops it with "The
designs could not load". A slot with no pieces has no row, and a tee always keeps at least one
piece. Art that is black only (no white) hardly shows on the black tee (its chip gets a cream
disc behind it, so it shows in the strip).

## The shop's server (payments and orders)

The shop's server is a small program on the owner's free Cloudflare account (`server/`).
The game sends it the order; it checks the order and its price, and makes Stripe's payment
page for it. Once the buyer has paid, it gives the order the next number (TM-0001,
TM-0002, …), keeps it in its own small database, and writes the number on the payment in
Stripe with what to print. It also keeps the credit and gift codes (step 16c): which order
earned each, and whether it is used. Stripe's secret key stays in Cloudflare's settings: it
is never in the site or in this repository.

**The orders are in Stripe**, on its website and in its iPhone app. Each payment's
description says what to print, each side from the top row down, for example
`TM-0001 · M · Black · Front: Keep Trashin' / Fuck Around / Play Stupid · Back: none`
(– for an empty row). The address to send it to is on the same payment.

Until the shop opens (step 16d), only a device that opened the site with `?shop=test`
pays, in Stripe's test mode. Everyone else gets the pretend order. `?shop=off` turns the
test shop off on that device.

**Set it up once (about 15 minutes, like the voice server in step 8):**

1. **Stripe:** make an account at stripe.com and stay in test mode (Stripe may call it a
   sandbox). In the Dashboard, open Developers → API keys and copy the **Secret key** (it
   starts with `sk_test_`).
   It is yours alone: it goes into Cloudflare's settings and nowhere else.
2. **Stripe's emails:** in Stripe's settings, open Communication preferences and turn on
   email for **Successful payments**: then you get an email for every order. Under
   Business → Customer emails, turn on **Successful payments** as well, so buyers get a
   receipt (in test mode Stripe doesn't send these by itself). Stripe's iPhone app can
   show each payment too.
3. **The server:** in Terminal, go to this repository's `server` folder (for example
   `cd ~/"Claude Code"/teemasher3000/server`) and run each of these:

   ```bash
   npm install
   ```

   ```bash
   npx wrangler login
   ```

   (a page opens in the browser: allow it)

   ```bash
   npx wrangler deploy
   ```

   The first deploy also makes the server's database. At the end it prints the server's
   address, like `https://teemasher-shop.<you>.workers.dev`.
4. **The key:**

   ```bash
   npx wrangler secret put STRIPE_SECRET_KEY
   ```

   Paste the secret key when it asks. Cloudflare keeps it; it isn't in any file.
5. **Your details for the terms page** (decision 88). EU rules ask a shop to say who
   sells. The terms page (`…/terms.html`) shows these six, from the server's settings:
   public there, but not in GitHub. Run each command and type the answer when it asks:

   ```bash
   npx wrangler secret put SELLER_NAME
   ```

   (your business's name)

   ```bash
   npx wrangler secret put SELLER_ADDRESS
   ```

   (its address, on one line, with the country)

   ```bash
   npx wrangler secret put SELLER_ID
   ```

   (its registration number, as your country writes it)

   ```bash
   npx wrangler secret put SELLER_EMAIL
   ```

   (the email buyers write to)

   ```bash
   npx wrangler secret put SELLER_PHONE
   ```

   (a phone number for buyers)

   ```bash
   npx wrangler secret put SELLER_VAT_NOTE
   ```

   (the note your country asks for when no VAT is charged, in its own words)

   To change one later, run its command again. Stripe also asks for public details
   (in its settings, Public details): put the terms page's address there as both the
   terms of service and the privacy policy, so Stripe's page and receipts link to it.
6. **Check it:** open the server's address in a browser. It should say
   `"stripe": "test mode, the key works"` and `"seller": "all set"`.
7. **Hand over the address.** It isn't secret (the game has to call it). It goes into
   `SHOP_SERVER` in `src/shop.js`, and the site is published again.
8. **Try it:** on your phone, open the site with `?shop=test` at the end of the
   address. Design a tee, pick a size and hold to pay. On Stripe's page, pay with the test
   card `4242 4242 4242 4242`, any future date, any CVC and any address. Back in the game
   you see the order number. In Stripe's Dashboard (test mode), Payments shows the payment
   with that number and what to print.

**Afterwards:**

- **A new version of the server** (when `server/` changes): `npx wrangler deploy` again in
  the `server` folder. The address stays the same.
- **Your orders as a table:** in Cloudflare's dashboard, the D1 database `teemasher-shop`
  has a table `orders`: each order's number, when it was paid, size, colour, the pieces,
  shipping, total and status, but no names, addresses or emails (Stripe keeps those).
  The table `codes` has every credit and gift code: the order that earned it
  (`earned_by`, the order's number), the order that used it (`used_by`), and for a gift,
  the credit it came from (`parent`) and its last day (`until`).
- **A buyer who lost their phone** (decision 86): their credits are in the `codes` table.
  In the database's Console, run `SELECT code, used_by FROM codes WHERE earned_by = 12`
  (their order's number, without `TM-` and the zeros). The codes with no `used_by` are
  still good: send them to the buyer, and they type them under Details → "Have a code?".
- **What the server did:** the Worker `teemasher-shop` in Cloudflare's dashboard, under
  Logs.
- Refunds are made in Stripe's Dashboard (the payment → Refund).
- **A return** (decision 87: within 14 days of delivery, the buyer pays the postage
  back): once the tee is back, refund the whole payment in Stripe. Then its codes, in the
  database's Console (12 being the order's number): `SELECT code FROM codes WHERE
  used_by = 12` lists the codes it used; `UPDATE codes SET used_by = NULL WHERE
  used_by = 12` makes them good again, and you send them to the buyer.
  `UPDATE codes SET used_by = 0 WHERE earned_by = 12 AND used_by IS NULL` cancels the
  credits it earned that are still unused.
- Buyers pay by card (Apple Pay and Google Pay included) or Stripe's Link. Ways to pay
  that take days to clear are left out, because a tee is printed only once it is paid.
- Going live (step 16d): the terms page checked (your details all set, and the words
  read through: they are a plain draft, not legal advice), then the live secret key
  (`sk_live_…`) in place of the test one (step 4 again), and the shop opened in
  `src/shop.js`. Codes made in
  test mode don't work with the live key, nor live ones in test mode.
- Another address for the game (a copy of the site, say): add it to `SITES` in
  `server/wrangler.toml`, comma-separated, and deploy again.

**How it works** (for whoever works on it):

- `server/main.js` is the logic, with no Cloudflare service in it. It checks the order
  against the live `designs.json` (every piece on offer, in its row) and prices it with
  `src/pricing.js`, the page's own rules. Then it makes the Checkout Session: the tee,
  each piece at its price (a free one as a €0 line), shipping as a fixed rate, and the
  countries for the region (`server/countries.js`). It confirms a payment with Stripe
  before it records anything, and records each order once (its Stripe id is unique in the
  database, and its number is the row's), then writes the number on Stripe's payment.
  Every 10 minutes it looks for paid orders the page never reported, and numbers Stripe
  hasn't taken yet: at most 10 orders a run, as Cloudflare's free plan allows a run 50
  calls out.
- Codes (`src/codes.js`, the table in `server/store.js`): a paid order's credits are made
  when the order is recorded, so the same payment always gives the same codes. The page
  sends the codes an order uses; the server checks each, prices the order with them and
  holds them for that payment page. A code held by another page is freed first: that
  page is closed at Stripe, or recorded if it was paid. So a code goes into one payment
  at a time, and it is marked used when the payment is recorded. A gift lends its credit:
  the credit is open again once the gift is used, or an hour after the gift's 30 days, and
  a payment page that uses a gift closes when the gift does.
- `server/worker.js` is Cloudflare's side: the requests (only the game's own pages get an
  answer they can read), the calls to Stripe (its API version pinned), the D1 database
  and the timer. `wrangler.toml` names the database, the timer, `SITES`, and how often one
  internet address may ask (100 requests a minute, 20 of them payment pages or gifts).
- `npm test` checks the logic against a pretend Stripe (`test/fake-shop.mjs`).
  `npm run test:server` runs the bundle a deploy would upload in Cloudflare's own runtime
  (workerd, through Miniflare), with its database, against the same pretend Stripe.
  `e2e/checkout.js` and `e2e/codes.js` run the game against it. These need `npm install`
  in `server/` first.

## The pixel UI kit

The controls' art comes from `scripts/pixel-ui/build_pixel_ui_kit.py` (the kit's shapes),
recoloured in the room's dark green, mint, magenta and cream, which every scene keeps. To
change them, edit the kit (or the extra pieces and the palette in `build_ui.py`), then run:

```bash
python3 scripts/pixel-ui/build_ui.py
```

It needs Python with `pillow` and `numpy` (`pip3 install pillow numpy`). It writes the
pieces to `src/ui/`, at 3x, and `src/ui/kit.css`, which names every piece and colour as a
CSS variable (`--ui-chip`, `--k-ink` …) in one `:root` block. One kit pixel is 3 CSS pixels
on the page; panels are 9-slice border-images, with the slice sizes in `src/style.css`.

### Exporting the UI

To remix the look in an image editor (the owner uses Pixelmator Pro), every piece of
the UI can be exported as transparent PNGs, sorted into folders, at iPhone size (a
screen is 1170 x 2532). Build the game and serve it, then run both scripts:

```bash
npm run build && npx vite preview --port 4180
```

```bash
NODE_PATH=$PWD/e2e/node_modules node scripts/ui-export/capture.cjs http://localhost:4180/ ui-export
```

```bash
python3 scripts/ui-export/kit.py ui-export
```

`capture.cjs` (Playwright, from `e2e/node_modules`) opens each screen and saves it as
seen, its controls alone, each control on its own, the overlays and the three scenes
(empty and with him). `kit.py` adds the kit's pieces from `src/ui/`, the loading stills,
the folder guide (`scripts/ui-export/README.txt`) and an empty `07-my-mockups` folder.
A few minutes with software graphics. `ui-export/` is not kept in git.

## The scenes (background)

Each scene is built in its own file from simple shapes and seeded canvas textures, with
the helpers in `src/scene-kit.js`. Each has its light levels for the lobby and the review
(`LEVELS` at the top of the file), animates its own lights, and holds them still when the
phone asks for reduced motion.

- **Room** (`src/room.js`): after the mood photo (`assets-src/room/reference.png`), which
  only lights it, as an environment map. After changing the photo, run
  `python3 scripts/room/build_env.py`; it mirrors the photo into a small seamless panorama
  and writes `src/room/env.jpg`.
- **Casino** (`src/casino.js`): wine-red damask over dark wood, a busy carpet, a row of slot
  machines whose reels spin now and then (three of a kind makes the bulbs flash), a high
  table with chip stacks and dice, a LUCKY blade and a 7 in neon either side of his head.
- **Tent city** (`src/tents.js`): a Los Angeles sidewalk encampment after the end of the
  world, at dusk. Dome tents (two lit from inside by a lantern), blue tarps strung from a
  chain-link fence with razor wire and dead fairy lights, a lean-to, a beach umbrella, a
  mattress, pallets and cardboard; a fire in a rusty drum beside him (embers, smoke), a
  shopping cart with a cardboard TENT CITY sign on a broom handle, a burned-out car,
  traffic cones, puddles on the asphalt, a sodium street lamp that stutters. Behind: palms
  and a smoky skyline under a red sun, a freeway, fires on the horizon and a helicopter's
  searchlight. Nobody else is in it.

The casino and tent city light the character from a light probe taken of the scene once
it is built (no photo needed). On a portrait phone only a narrow strip shows either side
of him, so what matters sits close beside his head and shoulders.

### The still images

While the 3D view loads, the page shows a still of him in the scene the phone last used
(`public/stills/`), and the live view fades in over it. The stills are the game's own
first frame, so after changing the character, a scene, its light or the first design,
make them again (Playwright from `e2e/`, Pillow):

```bash
npm run build && npx vite preview --port 4180 --strictPort
```

then, in another tab:

```bash
node scripts/stills/capture.mjs http://localhost:4180/ && python3 scripts/stills/encode.py
```

Each scene gets a wide cut (2:1, for screens wider than 3:4) and a phone's cut (its middle,
3:4), 17 to 67 KB each. The camera keeps him the same height on every screen, so the cut,
scaled to the screen's height, lines up with the live view.

## Tuning the feel

- `src/spin.js`: `OMEGA` sets how fast it lands, `LEAD` how far a flick carries, `DEAD_ZONE` how far a finger must move before a touch counts as a swipe.
- `src/print.js`: `PRINT` sets the print area. It is measured on the shirt: the art is centred between collar and hem and across the shirt, `fill` caps its height (share of the shirt, collar to hem) and `fillWidth` its width (times the shirt's middle panel). Front and back take the same size. `facing` says how squarely a surface must face forward to take print. `width` and `lift` only place it from the skeleton when the shirt can't be measured.
- `src/carousel.js`: `CHIP` and `GAP` set the chip size and spacing.
- `src/stage.js`: `FRAME` sets where the head and feet sit on screen. The bottom 30 % is kept free for the thumb-zone controls of step 2. `BLEND_MS` sets how long the camera takes to move to the print for the review. `MAX_PIXELS` caps the drawing buffer on big sharp screens (2.4 million: a Retina laptop draws at about 1.4x, not 2x).
- `src/tee.js`: `COLOURS` lists the tee colours. Each colour keeps the tee texture's light and dark (its fading, stains and painted shading), clamped to `0.45`–`1.6` times its middle lightness. `SLEEVE_BONES` says which of the tee's points are sleeve, for the print's measurements.
- `src/pricing.js`: every price, the artist shares and the credit rules. `CREDIT_RULES.phase` switches from the open launch loop to `'later'` (orders that use credits earn none). Run `npm test` after a change.

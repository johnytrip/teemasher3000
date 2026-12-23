# Tee Lab: deconstruction and next-prototype plan

Vision: a character stands in a mobile-game lobby and the player changes the graphics on its t-shirt.
Swipe, tap and hold do the work. Almost no buttons are visible.

---

## 0. Interview decisions

| # | Question | Decision |
|---|---|---|
| 1 | Grip | **One-handed portrait.** Frequent actions in the bottom 40 % (thumb zone). |
| 2 | Visual style | **Minimal, UI fades away.** The character is the screen; controls appear only when needed. Drop the pixel frames. (Later the pixel frames came back, as the one style: decisions 39, 42.) |
| 3 | Where editing happens | **Directly on the 3D chest.** The flat 2D Print panel goes away. The 2D canvas stays only as an invisible texture. |
| 4 | Drag conflict | **Depends where it starts.** A drag starting on a graphic moves it; anywhere else spins the character. |
| 5 | Character | **Swap the character** for a rigged one (idle animation, poses, emotes possible). |
| 6 | Tee colour | **Later.** Graphics first; the shirt mask comes in a later step. *(Done in step 4, decision 25.)* |
| 7 | Game hook | **Free-graphic credit.** Every customised tee order earns a credit for one free graphic on the next order. The credit can also be given to a friend as a code, so they claim a free graphic. (Reward loop plus referral loop.) |
| 8 | Delivery | **GitHub repo**: each step is a commit you can go back to. |
| 9 | New model | **You upload a rigged model** (ready now). |
| 10 | Pricing | **Base tee + paid graphics.** The blank tee has a price and each artist graphic adds one. The credit makes one graphic free. |
| 11 | Repo | **A new repo you create.** Send me its owner/name. |
| 12 | Credit UI | **After purchase only.** The celebration after buying shows the earned credit and a "send to a friend" swipe. Nothing about credits in the lobby. |

| 13 | Redeeming a gift | **A link that also shows a code.** If the link is lost, the friend can still type the code. |
| — | Model received | `modern_dr_gonzo_v1.1-animated.glb`: 66-bone skeleton, one animation (`Idle_A`, 3.1 s), 195k triangles. The source export labels its PNG textures as WebP, which `npm run model` fixes. Optimized from 17.8 MB to 3.2 MB. |
| — | Repo | `johnytrip/teemasher3000` |

| 14 | Design parts | **Three interchangeable parts: Upper, Center, Bottom.** They are pieces of one picture, "exquisite corpse" style. Every piece keeps the same neck and waist widths at the seams, so any top lines up with any middle and bottom. |
| 15 | Choosing a part | **Swipe up or down on the strip.** It has three rows; sideways browses, vertical switches rows (scroll-style: swipe up moves down the list). |
| 16 | Mixing | **Free mix, plus a set bonus** when all three pieces come from one design. |
| 17 | Placement | **Fixed slots.** Pieces always sit in their band; no dragging or resizing. |
| 18 | Prices | **Tee €20, each design part €5.** Started at €15; raised €5 to cover the launch credit loop (decision 20). The hoodie is dropped for now: t-shirt only. |
| 19 | Credits | **Each order earns 1 credit = one free part.** A full set (all three parts from one design) earns **+1**. Up to **2 credits per order**, and at least one part is always paid. |
| 20 | Credit loop | **Launch: allowed.** A full-set order paid with 2 credits still earns 2 credits, so regulars pay €25 for a full-set tee. **Later:** orders that use any credit earn nothing. |
| 21 | Gifting | **Both sides win.** The friend gets 1 free part on their first order; the giver gets their credit back when the friend buys. (Since 16c: on any order, within 30 days, decisions 84 and 85.) |
| 22 | Artist pay | **50 % of the part price**: €2.50 per paid part. **Half of that on a free part**: €1.25. |
| 23 | Price display | **On the chips.** Each chip shows its €5; the total appears at the buy moment. |
| 24 | Garment | ~~Swipe up/down on the character switches tee ↔ hoodie.~~ Hoodie dropped; the same gesture now switches the tee colour (decision 25). |
| 25 | Tee colours | **Black, Cream, Olive.** Swipe up/down on the character; sideways still spins. Same price for every colour. |
| 26 | Guiding | **Tap the middle chip to lock a piece in.** The order starts on Upper; each lock moves on to the next part (Upper → Center → Bottom). Swiping up/down on the strip still moves freely. |
| 27 | Review | **A separate review screen after Bottom.** The camera moves in until the print fills the top of the screen; the order slides up underneath. Back (button, swipe the sheet down, or the phone's back gesture) returns smoothly to designing. |
| 28 | Shipping | **+€5 to EU countries, +€10 outside the EU.** |
| 29 | Outside the EU | **One t-shirt per order.** |
| 30 | Options per part | **Exactly three designs per part, no empty option.** Every tee carries a full three-part print, so every tee is €35 before credits and shipping. |
| 31 | The tee | **100 % organic cotton, made in the EU, printed with a mix of screen printing and heat transfers.** Shown in the order details. |
| 32 | Review ↔ editing | **Tap the print.** In the review, a tap on the print goes back to editing; in the lobby, a tap on the print returns to the review (once it has been reached for this design). A double-tap turns to the other side, in the editor and in the review. (Changed by 56.) |
| 33 | Back price | **€5 per piece, like the front.** A front + back tee is €20 + 6 × €5 = **€50** before credits and shipping. Artists get €2.50 per paid piece wherever it sits. |
| 34 | Back fill | **Optional, and then all three pieces.** No back, or a full three-piece back (+€15). |
| 35 | Credits and the back | **Anywhere, one bonus.** Credits and gifts work on any piece, front or back (still at most 2 per order, at least one piece paid). An order earns **one** full-set bonus if the front or the back (or both) is a full set. |
| 36 | Getting to the back | **Right after the front.** When the front's Bottom is locked, the character turns round, the back shows faintly with the front's pieces, and a card asks "Add a back? +€15". Add → the guided flow again on the back (Upper → Center → Bottom), then the review. Skip → the review. The review can also add or remove the back (under Details). |
| 37 | Text | **No text input.** The tee is made only of the artists' pieces; there is no text field or font picker. (Step 6b, text in a drawer, is dropped.) |
| 38 | Background | **A 3D room after the mood photo** (step 7c, `assets-src/room/reference.png`): a small dim room, green light through a window at the top left, a teal leather bench, a little table with a typewriter, tiles on the right, a pool of magenta light on the floor round the character, and a film vignette and grain over it. A Room switch turns it off for one plain colour (decision 42). (Before: the live background, the design zoomed in and colour-inverted behind the character, was tried in step 7 and dropped, and plain colours were the stopgap.) |
| 39 | Arcade style | **Pixel art from the UI kit** (`scripts/pixel-ui/build_pixel_ui_kit.py`, blue sci-fi). The first arcade try (neon, slanted plates, modern fonts) looked too modern. Every control now uses the kit's pieces: slots for chips, chamfered panels, the orange button, ribbons, hazard stripes, diamond marks; pixel fonts (Press Start 2P, VT323). One kit pixel = 3 CSS pixels. Now the only style, in the room's colours (decision 42). |

| 40 | Tee colours and pieces | **Three tee colours and 3 × 3 pieces, no colour swatches.** Black, cream and olive (swipe up or down on the character); three designs, each in three pieces. There are no colour swatches anywhere (the pixel kit's swatch pieces are not exported). |
| 41 | Designs | **The artists' artwork, as layers.** Three designs, each three pieces (a top line, a picture, a bottom line) drawn in place on the same A4 page at 300 dpi; the pieces are stacked, not cut into bands, and pair up by the number in their file names. The procedural placeholders and the neck/waist seam rule are gone. |
| 42 | One style, with depth | **The pixel style only, in the room's colours.** The clean style and the Test panel are gone. The kit is redrawn in the room's palette: dark green frames, the window's mint for what is chosen, the floor's magenta for actions, cream text. Chips are round slots. Depth between the controls, the character and the room: the controls float on a hard pixel shadow and a soft one, over a dark band behind the strip, and the room goes a little out of focus behind the character (depth of field, more the further back). One **Room** switch (on/off) at the top right: the 3D room, or one plain dark green. |
| 43 | Double-tap | **Turn round.** A double-tap turns the character to the other side, and the editor (or the review) follows it. With no back yet, it offers one ("Add a back?"); Skip turns back to the front, or back to the review. While the card is up, a double-tap is Skip. |
| 44 | AI character | **Reactions first, from a small server the owner deploys.** The character comments in a speech bubble on what the player just did (a piece locked in, a full set, a colour, a back, an order, a new design, and a hello). Each line is written by Claude when it happens, with his recent lines sent along so none repeats. The key lives in a Cloudflare Worker (`worker/`), deployed with the owner's own Cloudflare account and Anthropic key; the game finds it through the repository variable `AI_URL`. Without it he is quiet (apart from the first visit's tour, decision 48) and nothing else changes. The "emote" is the bubble's colour (his mood) and, now and then, a drag on his cigarette before he speaks. No text input (decision on input): chat stays for later. (Changed by 64.) |
| 45 | Print size and place | **Bigger, centred on the shirt.** The print area is measured on the tee itself, not on the skeleton: the art sits midway between collar and hem and across the shirt, as wide as the shirt's middle panel and a little more. The back takes the same size and is centred the same way (before, it sat high). |
| 46 | Scenes | **Three 3D scenes and a plain one, round on one button.** The Room switch becomes a Scene button that names the scene and moves on: Room → Casino → Tent city (circus big tops at night) → Plain. The controls take each scene's colours (the UI kit is drawn once per scene). The casino and tent city load the first time they are chosen. (Changed by 49, 50, 53 and 67.) |
| 47 | Sound | **A casino's sounds, on by default, with a switch.** Every action has its own short sound, made on the spot with Web Audio (no files to load): a prize wheel's notches as he spins, chips clacking as the strip moves, a coin dropping in on lock-in, a fanfare and a shower of coins on a full set, a till on ordering, a ticket printing. A Sound switch at the top left turns it off; remembered. It mixes with the phone's own audio and, on iPhones, follows the silent switch. (Changed by 51.) |
| 48 | First-visit tour | **He talks you through it.** On the first visit the character says each step in his speech bubble, in fixed lines (no voice server needed), and waits until it is done: spin him, change the tee's colour, try another piece, switch part, lock a piece in. Something done early counts, and a lock counts for the two chip steps. A small bar above the label shows "Step 1 of 5" and **Skip**; on the spin step a knob glides to show the swipe. It steps aside while "Add a back?" or the review is up, and his AI lines wait until it is over. Shown once per device; `?tour` shows it again. It replaces the "Swipe to spin" hint and the "Tap the middle piece" tip. |
| 49 | One palette | **The room's colours in every scene.** The controls, the speech bubble and the browser bar keep the room's palette (dark green, mint, magenta, cream) whatever is behind him; the casino and tent city keep their own 3D lighting. The kit is drawn once (`build_ui.py`); the casino and tent sets are gone. |
| 50 | Scene button | **A tap picks another scene at random**, never the one showing. (Changed by 57 and 58.) |
| 51 | Sound on every phone | **Taps count when the finger lifts, and the sound plays through the silent switch.** An iPhone only lets audio start on a finished tap (lift-off), not when the finger lands, so the first swipe used to leave it silent; the audio now starts on lift-off, a click or a key, and is woken again after a call or a trip to another app. With `audioSession` set to *ambient* it kept to the silent switch, so a phone on silent heard nothing; it is now *playback*, which plays with the switch on and pauses another app's music while Sound is on (Sound off gives it back). |
| 52 | Weak devices | **Step down in order: sharpness, then blur, then shadows.** The frame-rate guard (step 8b) now also turns off the lens's blur and anti-aliasing, the film grain and the rolling band, then the shadows. If a step doesn't make frames faster (a phone capped at 30 fps in low-power mode), it goes back up one and stops there. (Changed by 55.) |
| 53 | Tent city | **An LA sidewalk encampment after the end of the world, not a circus.** Tents and blue tarps along a chain-link fence, a fire in a drum, a shopping cart with a cardboard TENT CITY sign, a burned-out car; palms and a smoky skyline under a red sun, a helicopter's searchlight. No people but him. |
| 54 | Film grain | **As light everywhere as in the review.** The grain over the 3D scenes was heavier in the lobby (.28) than in the order review (.18); it is .18 everywhere now. The lens's blur turns its few taps by interleaved gradient noise instead of random turns, so it reads smooth, not grainy. (The review's "half the scanlines" rule never changed anything: the lines were already alike.) |
| 55 | Load and memory | **Less to download, less to hold, nothing stalling in sight.** The character's colour atlas is 1024 px (it looks the same as 2048 even close up on a laptop), the metal/roughness map 512, the skin weights a byte each: 1.9 MB instead of 3.0, a sixth of the texture memory. The model downloads with the page (a preload), not after the scripts. Big sharp screens draw at most 2.4 million pixels. Shaders are built before the loader goes (in the background where the browser can; Firefox can't, and used to freeze the first seconds after it). The shirt mask is drawn in plain code, a byte a pixel, not as a 2D-canvas path (Firefox took most of a second). The guard counts frames over a second when they keep coming (a very slow GPU used to be ignored), skips steps that change nothing on a capped screen, and tries the lens without its blur before giving up. No mesh simplification: it moves the shirt's edges, which the print is measured on. |
| 56 | Tap the print | **Always a closer look.** A tap on the print zooms in on the design, whatever stage it is at. A finished design opens the review, as before. One still being made gets the same close-up, with "Not finished yet" where the strip was: how many pieces are locked in, the next part, and **Keep editing**. A tap anywhere, a double-tap, Esc or the back gesture also go back, so the close look never traps you; it is a history entry like the review. Finished means the guided flow reached the review and no back is half done. |
| 57 | Scene button | **One round button with a pictogram of the scene, no name.** A lit window for the room, the casino's neon 7, a tent under a red sun, an empty swatch of the plain green; drawn in the kit's pixels and colours, centred on the Sound plate's line, 57 px across. Its name stays for screen readers (and as a tooltip with a mouse). |
| 58 | Scene order | **Not random: the next scene, always in the same order.** Room → Casino → Tent city → Plain → Room. A random pick could come back to where you had just been and made the button hard to predict. (Changed by 67.) |
| 59 | The strip on a computer | **The page moves the strip for a wheel, a trackpad and a mouse drag; the browser's snapping only for a finger.** On a snapping scroller Safari (and Chrome) snap every small step of a trackpad or wheel back to where it was, and Safari could leave the strip stuck between two chips; Firefox let them through, so it only worked there. Snapping is now off while those move it, and it settles after: one notch of a wheel moves one chip however few pixels it sends, a trackpad's stream or a drag goes at least one chip once it is more than a nudge (8 px), further for a long or quick one. Touch on phones is unchanged (native scrolling and snap). |

**Found while optimizing:** the colour texture is an auto-generated patchwork, so the print can't be painted into it. Step 3 uses a projected print that bends with the skeleton.

---

## 0c. Review interview (after v0.8.8, 14 December 2026)

The whole project, gone through in a short questionnaire: what works, what doesn't, what to add or drop. The work it leads to is steps 12 to 17 below.

| # | Question | Decision |
|---|---|---|
| 60 | Overall | **A good base that needs real changes**, not only polish. |
| 61 | What works | **Spinning him, the tee colour swipe and the double-tap to turn round** work well and stay as they are. |
| 62 | The chip strip | **Rework it.** It is the one core control that doesn't work well: (a) in Safari on a Mac, browsing sideways still does nothing at all in v0.8.8, with a trackpad (sideways or up/down) or a click-and-drag, while switching part (up/down) works; (b) switching part is unclear; (c) locking a piece in (a tap on the middle chip) isn't obvious; (d) the round chips are too small to tell the pieces apart. |
| 63 | The 3D model | **Remade: the same character (Dr Gonzo), better.** Today the case floats near his left hand instead of being held, the right hand with the cigarette is mangled, and the detail is poor. The user is not a 3D artist: free tools only, a character creator app first (section 3b). |
| 64 | His AI comments | **Dropped: he speaks only the tour's lines.** No AI server, no API key. The speech bubble stays for the tour. (Changes 44.) |
| 65 | The tour | **Kept as it is, plus a Tutorial button** to see it again at any time (today it shows once per device, or with `?tour`). |
| 66 | Buying flow | **All kept:** "Add a back?", the review with hold to order, the tickets (keep or gift) and the close look on the print. One change: zoomed in, the front view should show **the whole torso**, not just the art (the close look and the review frame the art box tightly). |
| 67 | Scenes | **Room, Casino and Tent city stay; Plain goes.** (Changes 46 and 58: the Scene button cycles three.) |
| 68 | Extras | **All kept:** the CRT look, the casino sounds, the cigarette and smoke, the suitcase. |
| 69 | What comes next | **Share my design, then real checkout.** More designs and the game layer (step 9: daily theme, XP, votes) are parked, not dropped. |
| 70 | Uploading designs | **A back end for uploading designs** (asked during step 12): an admin page with the kit's buttons and sliders, flat, so it reads apart from the game. Step 17. |
| 71 | Graphics per slot (14 December 2026) | **Three slots stay; each holds none to three graphics.** Upper, Center and Bottom stay as they are, and graphics are uploaded per slot on the back end (step 17). A design can have three parts, two, or only one (only a center, say), and sometimes the whole shop offers a single design. The site shows exactly what was uploaded: one to nine graphics in all, at most three per slot. A slot with no graphics has no row. (Designs with four parts, and a top and bottom that act as one graphic, came up first. They were set aside for this simpler rule.) |
| 72 | Payment | **A real payment step.** Today hold-to-order charges nothing. Step 16a; proposed: Stripe Checkout. |
| 73 | Orders to the owner | **Each paid order lands in the owner's email and in a spreadsheet**, so they know what to print and for whom, in the simplest way that works. Step 16b; proposed: one Google Sheet with a small script. (Changed by 82: the orders are read in Stripe, numbered by the shop's server on Cloudflare.) |
| 74 | Codes and credits | **Saved and shared without an account or a login.** Step 16c; proposed: every credit and gift is a code, sent by email and kept on the device, shared as a code or a link, and good for one use on any device. (After 82, an email of the shop's own needs its own web address: see 16c.) **Built in 16c** (v0.10.1): the codes are kept on the device, and a link the buyer sends themselves puts them on another phone; no email. |
| 75 | Empty slots | **The owner decides, slot by slot, depending on the designs.** On the upload page each slot has a switch. When it's on, buyers may leave that slot empty. When it's off, they pick one of its graphics. A slot with no graphics isn't shown at all, so with a single design only its own parts show. A tee always has at least one piece. |

## 0d. Checkout interview (before step 16, 14 December 2026)

Six questions to settle what step 16 builds: who prints, where the shop sells, how buyers pay, sizes, the seller, returns.

| # | Question | Decision |
|---|---|---|
| 76 | Who prints | **The owner, or their own printer.** No print-on-demand company. Each paid order reaches the owner as a print slip, by email and as a row in the order sheet (decision 73): what to print, for whom, where to send it. (Changed by 82: what to print is the payment's description in Stripe, next to the buyer's address, and Stripe emails the owner.) |
| 77 | Where the shop sells | **The EU and the rest of the world**, as the prototype prices it: shipping €5 to the EU, €10 elsewhere, one tee per order outside the EU. The buyer picks the region in the review; Stripe's page then takes only an address in that region. Outside the EU the review says the buyer may pay import charges on delivery. *To check before launch, with an accountant:* some countries ask a foreign seller to register for their VAT (the UK for any sale to a consumer there; Norway above a yearly amount), and a business that is VAT-exempt at home is not always exempt on sales to other EU countries (above €10,000 a year of them). |
| 78 | Payment | **Stripe** (decision 72): cards, Apple Pay and Google Pay on Stripe's own page. A fee per sale, no monthly cost. The owner opens the Stripe account; everything is built and tried in Stripe's test mode first. |
| 79 | Sizes | **S, M, L and XL, one unisex fit.** The review gets a size picker, and no order goes through without a size. A size chart shows the blank's measurements, which the owner sends. |
| 80 | The seller | **A registered business, VAT-exempt** (below its country's VAT limit). Prices carry no VAT, and receipts say that no VAT is charged, with the exemption note the owner's country asks for. The seller's name, address and contact must be on the site (EU rules): the owner gives them at set-up, for the terms page. (Kept in the shop server's settings: decision 88.) |
| 81 | Returns | **14 days, like most shops**, though each tee is made to order: a buyer can send a tee back within 14 days of delivery for a refund. Proposed, to confirm: the buyer pays the postage back, as most small shops do, and the terms and the review say so before payment. (Confirmed: decision 87.) |
| 82 | The shop's server (15 December 2026) | **Cloudflare, not Google.** The owner doesn't use Google, and has a free Cloudflare account from step 8. A small program there (a Worker, `server/`) does what the Google Sheet's script did: it keeps Stripe's secret key, makes the payment page, numbers each paid order in its own database (D1), and finds missed ones every 10 minutes. The orders are read in Stripe, on its website and iPhone app: the number and what to print go on each payment, next to the buyer's address, and Stripe emails the owner at each payment. So there is no spreadsheet with a status column and no print slip of the shop's own. A private orders page can come later, and email of the shop's own would need its own web address. The server keeps no names, addresses or emails: Stripe does. Changes 73 and 76. |

## 0e. The new Dr Gonzo (step 14, 15 December 2026)

The owner sent their own turnaround sketch of Dr Gonzo (front, side, back) and reviewed renders at each round.

| # | Topic | Decision |
|---|---|---|
| 83 | His look | **Low-poly and faceted, like a late-90s console skate game** (the owner pointed to that era's games; the character and his art are our own). Of two levels, the chunkier (B, about 2,700 triangles) was chosen over a finer one (A, about 3,400); the detail is painted into the textures. He follows the sketch's three views: a healthy, natural stance (upright, his weight on one leg, not stooped or stiff), a long neck and low shoulders, angular rather than rounded. Must keep: the black-and-white Vans-style skate shoes (with our own wave stripe, not the brand's) and the rips in the jean shorts. The clothes dirtier than the sketch: a washed-out tee with stains, worn denim, dingy socks. He holds the game's own suitcase and a lit cigarette, not the sketch's long holder (decision 68's props stay the app's). |

## 0f. Codes interview (step 16c, 15 December 2026)

Three questions before credits and gifts moved to the shop's server.

| # | Question | Decision |
|---|---|---|
| 84 | Who a gift is for | **Any order.** A friend's gift takes one piece off their next tee, whether or not they have ordered before. Each gift works once. (The prototype's rule was the first order only, decision 21.) |
| 85 | A gift nobody uses | **Back after 30 days.** A gift lasts 30 days. When the friend uses it, the giver's credit comes back (decision 21); if they don't, it comes back when the 30 days are over. So giving a credit costs the giver nothing. |
| 86 | A lost phone | **The codes are gone with it.** Nothing more is built. The buyer can keep their codes safe with the save link, sent to themselves; and the owner can look up a buyer's codes in Cloudflare's database by their order number and send them by hand (README, "The shop's server"). |

## 0g. Terms interview (step 16d, 15 December 2026)

Three questions before the shop's terms were drafted.

| # | Question | Decision |
|---|---|---|
| 87 | Return postage | **The buyer pays it.** A tee sent back within 14 days of delivery is refunded in full, the tee and its shipping to the buyer; the buyer pays to post it back. (Decision 81's proposal, confirmed.) |
| 88 | The seller's details | **In the shop server's settings.** The owner types their business's name, address, business ID, email, phone and VAT note into Cloudflare's settings for the shop's server, like Stripe's key, and the terms page shows them from there. They stay out of GitHub and can change without a new version; until then the page says they aren't given yet. |
| 89 | Posting time | **Within 3 weeks** of the order. The terms promise it, and the review says it before payment. |

## 0h. Design changes interview (step 18, 18 December 2026)

Three questions before step 18 was built.

| # | Question | Decision |
|---|---|---|
| 90 | Rotate buttons | **Arrows, a half turn each.** A left and a right arrow; a tap turns him that way and lands on the other side, as a swipe does. They replace the Turn plate from v0.10.3. |
| 91 | Where they sit | **Beside him:** one at each screen edge, halfway down, as on a game's character-select screen. |
| 92 | The still image | **The last scene.** One picture per scene (room, casino, tent city); the phone shows the one it last used, so the 3D view fades in over the same scene. |

## 0i. Checks interview (step 19, 19 December 2026)

| # | Question | Decision |
|---|---|---|
| 93 | Real phones | **An iPhone only.** The owner runs the game on their iPhone (Safari, VoiceOver, Reduce Motion, mobile data); Android and TalkBack stay unchecked. |
| 94 | Safari on the Mac | **Yes:** the owner enables `safaridriver` once, so checks can drive the real Safari. |
| 95 | Problems found | **Report first**, then fix. The owner chose to fix all five (v0.11.1). |

## 0j. The owner's to-do list (v0.12, 19 December 2026)

The owner sent a to-do list (layout glitches, graphics, his messages, controls) and was
asked about the matters of style first.

| # | Question | Decision |
|---|---|---|
| 96 | The rotate arrows (decisions 90, 91) | **Leave them out for now:** the owner didn't find them useful. They were there for the UI rule that anything done by dragging also works with one tap; without them a double-tap (or F) still turns him, but nothing on screen shows it. To come back to. |
| 97 | His status messages | **In his speech bubble,** as if he says them, not under his feet; told apart from the tour by **a magenta frame and a small pixel "!"** on the bubble's corner. The tour keeps its mood colours. |
| 98 | The tee's colour hard to see | **More light only:** a brighter front light on him; the tee colours stay as they are. |
| 99 | Fireworks on a full set | **Pixel bursts round the print:** chunky bursts in the kit's magenta, mint and cream pop round the print on his chest for about a second and a half, flat over the 3D view. |
| 100 | The ? button | **Open and close, resuming:** a tap opens the tour where it was left, another closes it; after the last step it starts again from step 1. |
| 101 | Zooming the page (got stuck zoomed in) | Decided in the build: **no page zoom**, as in an app. Pinches are stopped and double-tap zoom is off; if the page is zoomed anyway, pinching works until it's back to normal. The phone's own zoom and text-size settings still work. |

## 0k. Shop review (21 December 2026)

The owner got stuck on the shop's set-up and asked to step back and review the shop's
decisions first. They were summed up in plain words and asked in five questions.

| # | Question | Decision |
|---|---|---|
| 102 | What made the set-up hard | **Too many rules, and not sure it's ready.** Not the business side, nor Stripe and Cloudflare. |
| 103 | How big the first shop is | **Everything as built:** the back, the whole world, credits and gifts from the first sale. |
| 104 | The seller | **The owner's registered business**, as decision 80 has it. |
| 105 | The rules | **Kept, and explained better:** every rule stays (decisions 19 to 21, 29, 33 to 35, 84, 85), and the game gets a short "How credits and gifts work" card. Step 21. |
| 106 | Ready to sell when | **The clearer strip is done:** step 13 comes before the shop's set-up. Then step 21, then the set-up and a test payment, then going live. |

## 0b. Pricing and the game loop

The money rules and the gestures are one system: every gesture that changes the shirt also changes the price, and every purchase feeds the next visit.

### Price of one order

| What | T-shirt (any colour) |
|---|---|
| Garment | €20 |
| + each filled part (Upper, Center, Bottom) | €5 |
| Every tee (three parts, decision 30) | **€35** |
| Front + back (six parts, decisions 33–34) | **€50** |
| … with 2 credits or a gift (the most per order) | €10 off: €25, or €40 with a back |
| + shipping | €5 to the EU, €10 outside it (one t-shirt per order there) |

Every part is always filled, so the price only changes with credits, gifts and shipping. (`src/pricing.js` still handles empty slots, should they come back.)

### Artist pay

| Part | Artist gets |
|---|---|
| Paid part (€5) | €2.50 (50 %) |
| Free part (a credit) | €1.25 (half of that) |

A full-set tee pays its artist €7.50; with two credits, €5.

### Credits (one credit = one free part, €5)

| Event | Credits |
|---|---|
| Any order | +1 |
| The order is a full set (all three parts from one design, on the front or the back; one bonus per order) | +1 more |
| A friend uses your gift | your gifted credit comes back (and after 30 days if they don't: decision 85) |
| Your friend's next order, within 30 days | 1 free part for them (any order: decision 84) |
| Using credits | at most 2 per order, on any piece (front or back), at least one part paid |

**Launch phase:** credits used and credits earned don't affect each other, so the loop is open on purpose (decision 20). The €5 garment increase pays for it.
**Later phase:** an order that uses any credit earns none, and referrals become the main source of credits.
The phase is one setting in the code, so the switch needs no redesign.

### How it maps onto gestures

| Moment | Gesture | Money shown |
|---|---|---|
| Browsing pieces | swipe the strip sideways (three designs per part) | each chip shows €5 |
| Switching part | swipe the strip up/down | none |
| Locking a piece in | tap the middle chip | none; the next part comes up |
| Tee colour | swipe up/down on the character | none (same price) |
| Spinning, flipping | swipe sideways, double-tap on the character | none |
| Adding a back | after the front's Bottom, the character turns round: "Add a back?" (Add / Skip). With a back, the strip edits the side that faces you | +€15 on the card |
| Review | locking Bottom opens it: the print fills the screen, the order sheet slides up | every line, credits, shipping (EU / outside EU), the total, before paying (EU rules) |
| Buying | hold the order button until it fills (1.2 s), so a stray tap never orders | the total is on the button |
| After buying | the character twirls; one ticket per credit earned; swipe it up to keep, right to gift as a link with a code | credits earned |
| Arriving with a gift | open the friend's link (or type the code under Details) | "Gift from a friend −€5" in the receipt |

### Open

- ~~A new background idea to replace the dropped live background.~~ Decided: the room (decision 38).
- Check the unit cost: at €25 for a full-set tee (the launch loop, plus €5 shipping), what remains after the blank, printing, shipping and €5 of artist pay?
- Real payment and addresses (the prototype only pretends: nothing is charged).
- More than one t-shirt per EU order: the rules allow it, the prototype orders one.
- **A server for the credit loop:** credits and gift codes live on the device for now. A server would keep codes single-use, return the giver's credit when the friend buys, and keep credits when the phone or browser changes.
- **The chips and gifts:** a friend arriving with a gift still sees €5 on every chip; the free part shows in the receipt. A "1 free" mark on the chips would make the gift visible while designing, but goes against "nothing about credits in the lobby" (decision 12).
- ~~Front and back: pricing to reconsider.~~ Decided: decisions 33–36.
- **Artist credits:** the designs have no artist name yet, so the strip and receipt show only the design's name (the "by …" part is left out until there is one).
- **The grinning cat on dark tees:** *Play Stupid*'s picture is black ink only (no white), so it almost disappears on the black tee, is faint on olive (its chip shows it on a cream disc, so it can be seen in the strip). A version with a white fill (like the pug's) would fix it; or it could be offered on cream only.
- **Unit cost of a back:** a second print run (screen or transfer) on every tee with a back; check that €15 covers it after €7.50 of artist pay.

## 1. What the current prototype is

| Part | How it works now | Keep? |
|---|---|---|
| 3D character | GLB model embedded as base64 (about 8 MB), three.js r128 from a CDN | Keep the character. Change how it loads. |
| Print | A 512×512 2D canvas. It is the only source for the 3D print (CanvasTexture). | **Keep.** This is the smart core. |
| Print items | `{k or t, x, y, s, r, c}` in normalized 0–1 coordinates | **Keep.** |
| Graphics | 6 procedural vector graphics (sun, wave, dots, bolt, star, heart), drawn in code | Keep them as placeholders. |
| Editing | Drag on the flat 2D canvas, sliders for size and rotation, a Remove button | **Replace** with gestures on the character |
| Rotate and zoom | Drag rotates the model, mouse wheel zooms, Auto-spin and Face front buttons | Replace with swipe plus inertia. Drop the buttons. |
| Social | Leaderboard, Upvote, Remix, artist credit, "free hoodie" badge | Keep. These are the start of the gamification. |
| Commerce | Buy, Save draft, Share (all demos) | Keep, redesigned as gestures |
| Look | Pixel-art 9-slice frames, VT323 and Press Start 2P fonts | To decide (interview) |

### Problems found
1. **Built for desktop.** It uses 3 columns. On a phone it stacks into a scroll about 2000 px long, and the character gets a box about 400 px tall.
2. **About 20 visible controls:** 2 tabs, 4 filter chips, 6 tiles, a text field, a font picker, Add text, Auto-spin, Face front, 2 sliders, a colour picker, Remove, Save, Share, Buy.
3. **The edit happens away from the character.** You move the graphic on a flat square, then look at the 3D figure to see the result.
4. **The print is a flat card** floating 3 cm in front of the chest. Turn the character and it shows as a floating sticker. It doesn't follow the shirt's curve.
5. **The model is one baked mesh.** It has about 199k triangles and one texture, and was exported by trimesh, so it is probably image-to-3D output. It has no skeleton, so it can't play idle animations, poses or emotes. The black shirt is painted into the texture, so tee colour can't be changed yet. The `COLS` list is empty and the swatches are hidden, so the stub is dead.
6. **Heavy startup.** The page decodes a 10 MB base64 string on the main thread before anything shows. Slow phones will hang.
7. **Old stack.** three.js r128 is from 2021, and `examples/js/GLTFLoader` was removed in later versions.
8. **Phones get no pinch, no inertia and no haptics.** Zoom is mouse-wheel only.
9. **Dead CSS.** The first theme is fully overridden by a second pixel theme, and two Google font sets load.

---

## 2. Gesture vocabulary (draft, to confirm in the interview)

| Gesture | Where | Does |
|---|---|---|
| Swipe left/right | Character (not on a graphic) | Spin it, with inertia. Release snaps to front or back. |
| Tap | Graphic on the chest | Select it (soft glow plus haptic tick) |
| Tap | Empty space | Deselect |
| Drag | Selected graphic | Move it on the shirt |
| Pinch / twist (2 fingers) | Anywhere while selected | Scale / rotate |
| Long-press (about 400 ms) | Graphic | "Pick up" (it lifts). Drag off the body to delete. |
| Swipe left/right | Bottom carousel | Browse graphics. The centred one is worn live. |
| Swipe up | Bottom edge | Open the full drawer (filters, collections; no text, decision 37) |
| Double-tap | Character | Turn round to the other side: the editor (or the review) follows. No back yet: offers one |
| Hold (about 1.2 s) | Buy pill | Hold-to-buy ring fills, then a celebration emote |

One-hand rule: every frequent action sits in the bottom 40 % of the screen (the thumb zone).
The top area is for viewing only.

---

## 3. Incremental steps (each one is a small, phone-testable prototype)

1. ✅ **Lobby stage** (v0.1). Full-screen portrait stage with your new rigged model playing its idle animation. Podium or floor shadow, swipe-to-spin with inertia, snap to front. Load the model as a real `.glb` file and update three.js. No panels yet.
2. ✅ **Wear it** (v0.2). A bottom carousel of the 6 graphics. Swipe to browse, and the centred one goes on the chest live. Delete the 2D Print panel. The print is projected from the idle pose onto the shirt's own triangles, keeps their skin weights, and bends with the body.
3. ✅ **Three-part designs** (v0.3). The print is split into fixed Upper, Center and Bottom bands. The strip has a row per part: swipe sideways to pick a piece, up or down to switch rows. The active band glows on the chest. A "Full set" moment shows when all three pieces match. (The earlier free drag, pinch and twist was replaced by fixed slots, decision 17.)
4. ✅ **Price and buy** (v0.4). €5 on each chip. Tee colour (black, cream, olive) by vertical swipe on the character, through a shirt mask in the texture. Guided order: tap the middle chip to lock each part in; after Bottom a review screen zooms in on the print and shows the order sheet (lines, credits, shipping EU / outside EU, total), with hold-to-order. Credits earned are kept on the device and used on the next order. Pricing rules from section 0b live in `src/pricing.js` with a launch/later switch, and are tested (`npm test`).
4b. ✅ **Review polish** (v0.4.1). The whole design, sharp, on the shirt itself: the order sheet starts small (a summary and the hold button) so the shirt gets most of the screen, and swipes up for every line. The print is drawn at twice the resolution while the review is open. Fixed: a hairline at the seams between pieces, and thin dark scratches where shirt creases had no print. (A flat card of the design on a plain background was tried and dropped: the design belongs on the shirt.)
5. ✅ **Credit loop** (v0.5). After ordering, the character twirls and each credit earned shows as a ticket ("Free piece · €5"; a full set gives two). Swipe a ticket up to keep it, right to gift it (or tap Keep / Gift to a friend). A gift becomes a link with a code (`TEE-XXXXX`, with a check character that catches typos), with Share and Copy buttons. A friend who opens the link gets a welcome message and one free part on their first order ("Gift from a friend" in the receipt); the code can also be typed under Details. Rules in `src/gift.js` and `src/pricing.js`, tested (`npm test`).
   *Needs a server later:* giving the giver their credit back when the friend buys, and making a code work only once across all devices (today "used" and "sent" are remembered per device).
5b. ✅ **Laptop controls** (v0.5.1). The strip can be dragged sideways with a mouse (a quick drag carries on and snaps), and the keys work wherever the focus is: ← → browse, ↑ ↓ switch part, Enter or Space locks the piece in. Before, the keys only worked after clicking the strip, and a mouse could only click chips or use the wheel.
5c. ✅ **Review touches** (v0.5.2). Tap the print to go from the review back to editing, and tap it in the lobby to return to the review. Swiping the order sheet no longer fights the hold button: a finger that moves on the button swipes the sheet and the hold stops (the fill now starts 0.1 s in, so a swipe never shows it). The order details say what the tee is (decision 31). Each part now offers exactly three designs, no empty chip (decision 30).
6. ✅ **Front and back** (v0.6). After the front's Bottom, the character turns round and asks "Add a back? +€15" (decision 36). Add runs the guided flow on the back, starting from the front's pieces; Skip goes to the review. The back print is the front's square seen from behind (mirrored, so it reads the right way round). With a back, the strip edits the side that faces you: spin or double-tap to switch. The review lists both sides ("Front upper", "Back upper" …), has a ⟲ Back / ⟲ Front button that turns the character, and can add or remove the back under Details. Pricing (decisions 33–35) in `src/pricing.js`, tested.
   *Seen:* the model's earbud cable crosses the top of the back print. It is part of the character mesh; step 10 can hide it with the other prop fixes.
6b. ~~**Text.** Text in a swipe-up drawer (type, then pick the font by swipe).~~ Dropped: no text input (decision 37).
7. ✅ **Arcade look (test)** (v0.7). A **Test** button at the top right of the lobby switches the style between *Clean* and *Arcade* (also `?ui=arcade` in the address; remembered on the device), so the two can be compared on the phone.
   - *Arcade style:* every control redrawn in a late-90s arcade style, in the spirit of futuristic racers, skate games and fighting games: chips with cut corners and neon edges, yellow slanted price tags, labels on slanted plates with a colour-split shadow, the order sheet and "Add a back?" as dark panels with cut corners, and a slanted HOLD TO ORDER button that fills with hazard stripes and shakes while held. The character gets cyan and magenta rim lights. Our own shapes and two open-licence fonts (Russo One, Chakra Petch; SIL OFL), not those games' logos, fonts or screens. Styles in `src/arcade.css`, the switch in `src/look.js`.
   - *Live background:* ~~behind the character, a cropped, colour-inverted copy of the picked design, changing live as you swipe.~~ Built, tried and dropped (decision 38): the background stays a plain colour, and a different idea comes later.
   - Also fixed: the "Swipe to spin" hint and the "Tap the middle piece" tip could show on top of each other; the tip now hides the hint.
7b. ✅ **Pixel arcade style** (v0.7.1). The arcade style redrawn from the pixel-art UI kit (decision 39), still behind the Test switch:
   - *Pieces:* `scripts/pixel-ui/build_pixel_ui_kit.py` is the kit as received; `scripts/pixel-ui/build_ui.py` takes the pieces the page uses, adds a few in the same style (a taller orange button, a dark button, a price tag, a plain stretchable panel, a label plate, choice buttons, a ticket, an orange ribbon, orange hazard stripes, the speech bubble and its tails in four mood colours) and writes them to `src/ui/` at 3x. (Tee swatches were exported here at first and removed: decision 40.)
   - *Mapping:* chips → slots (lit slot = the centred piece; no smooth zoom); prices → small orange tags; part marks → the kit's diamond on a vertical track (blue = current, orange = locked); "Swipe to spin" → slider track and knob; loading → bar track and fill; labels → plates; the lock-in tip → the blue ribbon (gift news: orange); the order sheet, "Add a back?" and the Test panel → the chamfered panel with a stud as the handle; Details → segment tab; region, Keep/Gift, Add/Remove back → choice buttons; ‹ Edit / ⟲ Back → plates with the orange arrows; Hold to order and Add a back → the orange button, which fills with hazard stripes in steps and shakes a pixel at a time while held; tickets → orange plates. Rim lights in the kit's blue and orange; background the kit's navy, a plain colour.
   - *Type:* Press Start 2P at 8 or 16 px (12 px on narrow 2x phones), VT323 for text; the earlier modern fonts are removed.
7c. ✅ **The room** (v0.7.2). The editor's background is a 3D room built after the mood photo (decision 38); the Test panel gets a second row, *Background: Room / Plain* (also `?bg=plain`).
   - *Built, not pasted:* the photo is 512 px and a portrait phone sees only a narrow slice of the scene, so the photo itself would come out blurry and cropped. The room is modelled from simple shapes and canvas textures in `src/room.js`: walls of old plaster, a window at the top left that blows out into a green glow, a fluorescent tube at the top, a teal leather bench (glossy, clearcoat) at the left, a small table with thin legs and a typewriter at the right, tiles on the right, dark carpet. Things sit close behind the character so they stay in frame on a phone; a laptop sees the whole room.
   - *Light:* the photo lights the scene as its environment map (`src/room/env.jpg`, made by `scripts/room/build_env.py`), so glossy things reflect its greens and pinks. A green light at the window washes the back wall; a magenta spot from high up and a little behind makes the pool on the floor and throws the character's shadow forward across it; a white key and green and magenta rims are spots aimed at the character only, so the room around stays dark. In the review the white key comes up and the colours step back, so the print reads true. Dark green fog.
   - *Film:* a vignette and a little moving grain over the 3D view (CSS, under the controls; still with reduced motion). The clean style's dark text turns light over the room.
   - Also: the tee colour swatches are gone from the pixel kit's export (decision 40).
7d. ✅ **The real designs** (v0.7.3). The placeholders give way to the artwork sent in (decision 41), three designs paired by the number in their file names:
   1. *Fuck Around*: "Fuck around" / a halftone photo of a yawning cat / "and find out";
   2. *Keep Trashin'* (the first look): "keep trashin'" / a pug / "get bashin'";
   3. *Play Stupid*: "play stupid" / a grinning cat with an eye patch / "win stupid".
   - *Layers, not bands:* each piece is drawn in its place on the same A4 page, so a mix lines up when the pieces are stacked: the picture first, the two lines over it. `scripts/designs/build_designs.py` crops each piece, scales it to print resolution and writes its place on the page to `src/designs/layers.json`. The part's outline (when switching part) and a new piece's pop follow the pieces' boxes.
   - *Size on the shirt:* the widest artwork takes about two thirds of the print's square (`ART_WIDTH`), the part of it that faces forward; at full width the lines ran off onto the sides. The review now frames the artwork worn, not the whole square.
   - *Download:* the art is black and white, stored as 16 grey levels and 16 levels of transparency, losslessly (WebP): 340 KB for all nine, which load at the start for the chips.
   - The pages came with the paper already transparent and the holes in the letters see-through; white inside the artwork stays white on the shirt.
7e. ✅ **Polish pass** (v0.7.4).
   - *Rotation:* turning the phone no longer stretches the character: the stage follows its own size (a ResizeObserver, and a check every frame), not the window's resize event, which phones send before the new layout.
   - *Double-tap turns round* (decision 43), in the lobby and the review; F on a keyboard.
   - *One style* (decision 42): the clean style, `src/arcade.css` and the Test panel are gone; one stylesheet, the kit recoloured to the room (`ROOM` in `scripts/pixel-ui/build_ui.py`), round chip slots (the picture clipped round; a line of text spans the chip; dark artwork on a cream disc), chips no longer zoom (pixel art does not scale cleanly), they fade with distance and the centred one lights up.
   - *Depth:* pixel drop shadows under every control, a dark band behind the strip, and depth of field on the room (`src/lens.js`: the scene drawn with its depth, then one pass that blurs what lies behind the focus; the character never smears into the room).
   - *Room switch:* on/off at the top right; plain is one dark green, with mint and magenta rim lights. (Later the Scene button, decision 46.)
8. ✅ **AI character (test)** (v0.8; decision 44). He reacts to your choices with a line in a speech bubble, written fresh each time so no reaction repeats. Later: chatting with him. (Dropped in v0.9 by decision 64, step 12: the server and the reactions are gone, the bubble stays for the tour. What follows is how it was.)
   - *The server* (`worker/`, its README has the steps): a Cloudflare Worker that keeps the Anthropic key, takes `{ event, look, said }` and returns `{ line, mood, puff }` (Claude Opus 5.5 at low effort, a structured JSON reply, the server-side fallback on a refusal). It only answers the game's own pages, cuts every field short, accepts only the game's events and allows 15 lines a minute per visitor; the Console's spend limit is the real cap. `npm test` there runs it against a stand-in for the API.
   - *The game* (`src/voice.js`): reacts to a piece locked in, a full set, a colour (once the swiping stops), adding a back, an order, a new design, and says hello on arrival. One line at a time: while one is on its way or showing, the next event waits (a bigger moment replaces a smaller one; anything older than 7 s is dropped), so fast picking never piles up. "…" shows if a line takes more than half a second. The line types out in a pixel speech bubble, framed in his mood (mint cool, magenta hyped, pink amused, grey unsure). His last 12 lines are kept on the device and sent along. Screen readers get the whole line once.
   - *Where the bubble goes:* beside his head, the tail pointing at his face (on a phone his head is near the top of the screen, so above it would cover it); above his head when the sides are too narrow; at the top, with no tail, when his head is off the screen (the review).
   - *Off until deployed:* the build reads `VITE_AI_URL` (the Pages workflow passes the repository variable `AI_URL`). Without it the voice does nothing at all.
8b. ✅ **Smoothness pass** (v0.8.1).
   - *Frame-rate guard* (`src/stage.js`): when most frames over about 2 s take longer than 24 ms (below ~40 fps), the drawing resolution steps down (pixel ratio 2 → 1.5 → 1.25 → 1), never back up, so it can't flicker. The room and its lens cost the most; a phone that keeps up keeps full sharpness.
   - *Loading:* three.js is built into a file of its own (`vite.config.js`), preloaded alongside the game's 67 kB; it changes far less often, so a returning phone keeps it cached across updates.
   - *Tidy:* an unused decal helper, a class nothing styled, and a leftover alias are gone; the speech bubble writes its position only when it moves.
8c. ✅ **Print and scenes** (v0.8.2).
   - *The print* (decision 45): measured on the shirt (`printLayout` in `src/print.js`): centred between collar and hem and across the shirt, as wide as the shirt's middle panel and a little more; the back the same size, centred the same way.
   - *The Scene button* (decision 46, `src/look.js`): Room → Casino → Tent city → Plain, at the top right; `?bg=` in the address; remembered. The body's class (`bg-room` …) switched the kit's pieces and colours per scene (since v0.8.5 every scene keeps the room's: decision 49).
   - *The casino* (`src/casino.js`) and *tent city* (`src/tents.js`): built like the room, with shared helpers (`src/scene-kit.js`): bulbs that stay bright through the lens's blur, a 5 x 7 dot font for bulb and neon signs, and a light probe taken of the scene itself. Each loads the first time it's chosen (about 5 kB zipped); their kit pieces too.
8d. ✅ **First-visit tour** (v0.8.4; decision 48, `src/tour.js`).
   - *Steps:* spin (a swipe the player started, counted when he comes to rest), colour, piece, part, lock. Each line has a touch and a mouse wording. A line stays up at least 1.4 s before the next, so it can be read. Then "That's it. Lock in all three parts and the tee is yours." and the tour is over (`tm.tour`).
   - *The voice without a server:* `voice.say(line, mood)` shows a fixed line in the bubble, typed out like his AI lines; while it is up, AI reactions are dropped, not queued.
   - *Where things sit:* the bar is above the label plate, in the thumb zone; the bubble now keeps below the Sound and Scene buttons (it used to cover the Sound switch).
8e. ✅ **Every phone** (v0.8.5; decisions 49 to 52).
   - *One palette:* `build_ui.py` writes one set of kit pieces and one `:root` block of colours (`src/ui/kit.css`); `src/ui/casino/` and `src/ui/tents/` are gone. The body carries `data-scene` (for the Plain background) and `scene-3d`.
   - *Random scene* (`src/look.js`): a tap picks among the other three.
   - *Sound* (`src/sound.js`): unlocked on `pointerup`, `touchend`, `click` and `keydown` as well as `pointerdown`, with a one-sample silent buffer (old iOS), `webkitAudioContext` as a fallback, a resume when the page comes back, and `navigator.audioSession.type` = `playback` while Sound is on (`auto` when off). A sound that fails can't stop the game.
   - *Tour layout:* the bubble stays beside his head on a 320 px screen (it covered his face); the bar hides the knob track under 360 px and, on a phone held sideways, sits at the top between the buttons instead of across his body. No extra tick when he lands.
   - *Speed* (`src/stage.js`, `src/lens.js`): the canvas isn't anti-aliased itself (the lens's multisampled target is), the lens has a sharp variant without the blur, and the guard's ladder is 2x → 1.5x → 1.25x → 1x → no blur → no shadows; it waits out a scene being built, and undoes a step that didn't help. Cheaper CSS: the grain has no blend mode, the CRT has no clipping and no flicker layer, the shadow filter sits on the chips instead of the whole strip, and canvases read back for grain stay off the GPU.
   - *Tidy:* unused functions and return values in `spin`, `carousel`, `parts`, `review`, `tee`, `props`, `character` and `voice`, the per-scene kit and its inlining rule in `vite.config.js`, and four exports nothing imported.
8f. ✅ **Lighter and faster** (v0.8.6; decisions 53 to 55).
   - *Tent city* (`src/tents.js`, decision 53): built new. The sky is one painted backdrop (smog, sun, plumes, skyline, freeway, palms); static meshes that share a material are merged into one (`mergeStatic` in `src/scene-kit.js`), so the scene draws in few calls.
   - *Grain* (`src/style.css`, `src/lens.js`, decision 54): .18 everywhere; the blur's dither is interleaved gradient noise.
   - *Model* (`scripts/optimize-model.mjs`, decision 55): atlas 1024 px, metal/roughness 512, weights in bytes; `npm run model` makes it from the source export. The print's collar and hem are the 99.5th and 0.5th percentiles of the shirt down its middle, not the extremes, so a stray hip vertex can't move it.
   - *Firefox on a Mac* (`src/stage.js`, `src/tee.js`, `src/main.js`): measured in Firefox 162 on Linux with software GL (no Mac here): the loader used to go at 8.2 s and the page then froze for 4.8 s while shaders built; now the shaders build behind the loader, which goes at about 3 s, and the very slow GPU steps down to the lightest level instead of staying at full quality. `renderer.debug.checkShaderErrors` is off in the build (each check waits on Firefox's GPU process). The shirt mask: 1024 px, one byte a pixel, triangles filled in code and grown by a pixel (it was a 2048 px canvas path, filled and outlined).
   - *Big screens:* the drawing buffer is capped at 2.4 million pixels (a Retina laptop's 2880 x 1800 at 2x was 5.2 million, through a 4x multisampled half-float buffer).
8g. ✅ **A closer look** (v0.8.7; decisions 56 and 57).
   - *Close look* (`src/main.js`, `index.html`, `src/style.css`): `openPeek` frames the worn art as the review does (`artFocus`), into the band between the top buttons and the hint, sharpens that side's print and locks the spin; the body class `peeking` hides the strip, tip, tour bar and top buttons. The hint reuses the "Add a back?" panel. `finished()` is `flowDone` and all three parts locked; `reviewReached` is gone.
   - *Scene button* (`scripts/pixel-ui/build_ui.py`, `src/look.js`): `SCENE_ICONS` are 11 x 11 pixel drawings on a 19 px disc, written as `scene-room.png` … (inlined in the CSS, half a kilobyte each); the CSS picks one by the body's `data-scene`. The button has no text; `aria-label` and `title` name the scene. The speech bubble keeps below whichever top button is lower.
8h. ✅ **Mac strip** (v0.8.8; decisions 58 and 59).
   - *Strip* (`src/carousel.js`): the wheel listener takes every wheel event (either direction, lines and pages turned into pixels, pinch left alone), turns snapping off, moves `scrollLeft` from its own running total, and 130 ms after the last event calls `go(landing(...))`; `landing` also ends a mouse drag. Checked in Chromium (wheel notches, a 60 Hz trackpad stream, drags) and in WebKitGTK 2.52 through WebDriver, Safari's engine: there v0.8.7 left the strip between chips (`scrollLeft` 46 of 0/76/152) or snapped it back, and v0.8.8 lands on the right chip in every case.
   - *Scene order* (`src/look.js`): the next in `SCENES`.
9. ⏸ **More game layer** (parked by decision 69). Daily theme, XP and unlocks, vote battles (see section 5).
10. ✅ **Character props** (v0.7.5). He holds what he was meant to (`src/props.js`):
    - *Out of the model:* the model's own props were fused into the body mesh: a broken, jagged shape in his right hand and a plain dark case in his left. `npm run model` now takes them out (`dropProps` in `scripts/optimize-model.mjs`): triangles weighted to a hand's bones whose texture is not skin (22k triangles), then loose shards on a hand's bones that are no longer joined to the body. The right fist stays a little rough very close up; at the app's distances it is a few pixels, and the cigarette sits in it.
    - *Cigarette:* between the index and middle fingers of the right hand, pointing forward and down; a filter, white paper, a little ash and an ember that breathes (now and then a drag), a soft additive glow (no extra light), and a thin wisp of smoke: a few soft puffs that rise in the room's space, widen, drift and fade.
    - *Suitcase:* an old light-brown leather case in the left hand, the handle through his curled fingers, turned a little towards the front so the logo shows: grain (also as a bump map), patina, darker worn edges and corner caps, scuffs, stitching, two darker straps with brass buckles, brass clasps and handle mounts, a darker seam at the lid, and the gonzo logo printed in dark brown on both sides, a little worn. All drawn on canvases, no image files but the logo: `scripts/props/build_logo.py` keeps the emblem from `assets-src/brand/gonzo-logo.png` (without a stray letter at its edge) as an alpha mask, `src/props/gonzo-logo.webp` (lossless).
    - Both are placed from the hand's finger joints in the idle pose and then hung on the hand's bone, so they move with the idle animation. (The earbud cable across the back print, step 6, is still there.)
11. **Juice and CRT finish.** Sound, haptics, more emotes, transitions. The final polish: the whole experience looks like playing on an old CRT screen.
    - ✅ *CRT* (v0.7.6). Over the whole page, controls included (CSS, `.crt` in `src/style.css`): fine scanlines, one dark row every 3 px (one per kit pixel; half as many over the print in the review), a faint RGB mask, a dark rounded bezel with the glass's shadow at its edge, a slow lighter band rolling down (the flicker went in v0.8.5); at the start, the power-on: a bright line across the middle opens into the picture. In the 3D view (the room), red and blue drift apart towards the screen's edges (`src/lens.js`). Always on, with no setting (one switch is enough on screen); with reduced motion the band, the flicker and the power-on are off. No curved glass: the page's controls can't bend with it, and taps would miss.
    - ✅ *Sound* (v0.8.3; decision 47, `src/sound.js`). Made with Web Audio from tones, filtered noise and struck-bell partials, through a gentle limiter: *tick* (a prize wheel's notch, every 1/16 turn as he spins, at most one per 45 ms), *land* (he comes to rest), *chip* (the strip moves a piece), *blip* (to another part), *coin* (a piece locked in), *jackpot* (a full set: four notes up, a bell, a shower of coins), *flick* (the tee's colour), *whoosh* (turn round), *ding* ("Add a back?", and sound switched on), *charge* (holding to order: a whirr rising over the hold, cut short if let go), *kaching* (ordered: a till's key, drawer and bell, and coins), *ticket* (a credit ticket printed and torn off), *type* (his speech bubble, a soft blip every other letter), *scene* (a new scene). The audio starts on the first touch or key (browsers allow nothing before). Since v0.8.5 it plays with the silent switch on (decision 51). The Sound switch (top left, the kit's toggle) is remembered on the device (`tm.sound`).
    - Still to come: more emotes, transitions. (A first emote came with step 8: a drag on the cigarette before he speaks.)

**After the review interview (section 0c).** In this order; each is one version.

12. ✅ **Fix pass** (v0.9; decisions 62a, 64 to 67).
    - *The strip in Safari on a Mac* (62a, `src/style.css`): the strip's room to scroll came from `padding-inline` on a flex row, and Safari leaves the end padding out of what can be scrolled ([WebKit bug 236634](https://bugs.webkit.org/show_bug.cgi?id=236634), [316902](https://www2.webkit.org/show_bug.cgi?id=316902)): with three chips the row was then narrower than the screen and couldn't scroll at all. Now `.rail::before` and `::after` are spacers (half the screen less half a chip, less the gap), which every browser counts. Checked in Chromium (every chip lands centred on an iPhone 13, an iPhone SE and a 1440 px desk) and in WebKitGTK through WebDriver. Confirmed on the user's Mac on 14 December 2026: browsing sideways works in Safari 26.6. The strip check (`e2e/wheel6.js`) also passes in Playwright's WebKit on macOS.
    - *Whole torso* (66, `src/print.js`, `src/stage.js`, `src/main.js`): `printLayout` also measures the torso (collar to hem, and as wide as the shirt's middle or the shoulders, whichever is wider), and the decal's focus carries it as `focus.torso`; the close look and the review frame that (`zoomFocus`), and `frameClose` fits a width as well as a height. Front view: collar to hem with the sleeves.
    - *Tutorial button* (65, `index.html`, `src/style.css`, `src/tour.js`, `scripts/pixel-ui/build_ui.py`): a round plate with a pixel "?" (`help.png`, the Scene button's disc with a one-pixel shadow under the glyph) just left of the Scene button, so the round buttons sit together and its place doesn't depend on the Sound switch's width. A tap plays the blip and calls `tour.restart()`: from step 1, whatever was done before, also mid-tour or after Skip. Hidden with the other top buttons while "Add a back?", the close look or the review is up. On a small phone held sideways (up to 660 px wide) the tour bar at the top leaves out the knob track, so it stays clear of the new button.
    - *Plain dropped* (67, `src/look.js`, `src/style.css`, `build_ui.py`): three scenes, Room → Casino → Tent city → Room; `?bg=plain`, or "plain" remembered on a device, falls back to the room. The body's `scene-3d` class is gone (the grain is on in every scene). The plain green stays only behind him while a scene loads or if it fails (`src/stage.js`).
    - *AI comments dropped* (64): `src/voice.js` is the bubble alone (`say`, `hush`, `place`: typed out, placed by his head). `worker/`, `VITE_AI_URL` in the deploy, the reactions in `src/main.js` and the deliberate drag on the cigarette before a line (`puff`) are gone; he still takes a drag now and then. **For the user:** the deployed Cloudflare Worker, its secret (the API key) and the repository variable `AI_URL` are no longer used and can be deleted (Cloudflare dashboard → Workers; GitHub → Settings → Secrets and variables → Actions → Variables).
13. **A clearer strip** (v0.9.x; decisions 62b to 62d). To design with a short follow-up questionnaire first (sketches of two or three layouts). Aims: pieces big enough to read; switching part that shows itself (for example the three part names as tabs above the strip, tappable, besides the swipe); and locking in as a clear action (for example a "Lock in" button under the middle chip, or the middle chip with a check mark), not a hidden tap. Each row holds one to three chips, and a slot with no graphics has no row (decision 71).
14. ✅ **The new Dr Gonzo** (v0.10; decisions 63 and 83). Built in Blender from scripts (`scripts/character/`, run by `build.sh`; README, "Updating the character") after the owner's turnaround sketch, then made low-poly in the late-90s style the owner chose. 2,715 triangles and 265 KB, where the old model had 172,814 and 1.9 MB.
    - *Body and stance* (`body.py`, `pose.py`, `rest.py`): MPFB 2's body from its sliders (tall and thin, a long neck, low sloping shoulders) with its game skeleton (53 bones, fingers included). His stance becomes the skeleton's rest pose, so the clothes are made round him as he stands: his weight on his right leg (a two-bone reach puts the feet back where they stood), the left knee loose, the hips a little tilted, the head turned a touch; the left hand closed round the case's handle, the right holding the cigarette between the index and middle fingers.
    - *Clothes* (`clothes.py`, `shoes.py`, `head.py`): a boxy tee with a low crew neck and a ribbed collar, its own mesh; baggy denim shorts cut above the knee, a torn rip over each knee, a frayed hem; slouchy socks with two rolls; black canvas skate shoes with a white rubber sole, laces and our own wave stripe; the hair, a bucket hat and aviator glasses fitted to the head.
    - *Wear* (`paint.py`): the tee washed out to charcoal and sun-faded on top, with grease spots, sweat marks, dust and pilling, fewer on the chest and back where prints go; stone-washed denim with pale creases, worn back pockets and grease; dingy socks; faded canvas and grimy soles; stubble. The masks follow the pose (`undo_hips`, the `hem` and `top` attributes saved by `clothes.py`).
    - *Low-poly* (`lowpoly.py`, level `low`): each part cut down region by region to its budget (the head 420 triangles, the palms 70, the fingers 240, the arms and legs 360, the tee 338 with its collar kept round, the shorts 220, the hat 140, the glasses 80); the shoes are built low directly (`shoes.py`), as decimating the detailed ones lost their shape. The detailed model's look is baked onto it, one 1024 px texture for everything but the tee and a 512 px one for the tee, with its shading painted in (ambient occlusion per material, the skin's creases), and the faces are flat. The skin under the clothes is cut away; the legs under the socks are thickened so the painted socks have their bulk. The skin round the knees only shows through the rips, and the shorts' crotch, which faces the room's pink floor light, is darkened in the texture.
    - *Idle* (`export.py`): an 8-second loop: he breathes every 4 seconds (chest, shoulders), sways a little from the waist, looks to his left and back, and his arms swing a touch; the hips and legs keep still, so his feet stay put, and the hands keep their grip. The export keeps the skeleton, the body and the tee (`Gonzo`, `Tee`).
    - *In the game*: `npm run model` no longer takes props out of his hands (there are none). `src/character.js` puts the print on the mesh named `Tee`. `src/tee.js` tints the tee's own texture, keeping its light and dark (no mask in texture space any more). `src/print.js` measures the print area on points about a centimetre apart over the tee's triangles (a low-poly tee has too few corners to measure on), and takes a triangle into the print by its middle (a big triangle can reach round the side). `src/props.js` is unchanged: the case and the cigarette are placed from the new finger bones.
    - *v0.12.2:* from behind, a black patch covered the seat of his shorts and part of a back pocket. The darkening meant for the crotch (`paint.py`, `lowpoly.py`) also took in the seat, whose facets face down as well as back, and spilled 3 px onto the faces beside it. It now stops at the faces between the legs. Even without it the seat stayed dark: under the tee it tilts to the floor and caught only the scene's dim floor light, so its 19 facets are now lit as if the cloth hung nearly straight (`hang_seat`: their normals only, his shape is the same). Checked from behind in all three scenes.
    - *v0.12.3:* half-turned, a black strip with a hard edge still showed on the inside of his left leg (v0.12.2 was checked from straight behind only). Seven faces there were dark all over; the shadow is now darkest at the top and fades down the leg and towards the front and back (`shade_crotch`). The insides of the legs, and the seat, are now lit as if the cloth hung straight (`hang_cloth`; 29 facets, normals only), so no facet of the seat goes black while he turns. Also fixed: the build went through his parts in a random order, so the skin in the rips came out bright or brown by chance; it is always bright now, as in v0.10, and repeat builds come out the same. Checked at 20 angles all round, in each of the three scenes. The stills were made again.
15. **Share my design** (decision 69). An image of the tee (front, and back if there is one) to save or share, and a link that opens the same design.
16. **Real checkout** (decisions 69, 72 to 74, 76 to 82 and 84 to 89). Today hold-to-order charges nothing, and credits and gift codes live in one browser only. The aim is the simplest set-up that takes real money and tells the owner what to print, with nothing to pay for but Stripe's fee and no accounts for buyers. **Stripe** takes the payment, and **a small program on the owner's free Cloudflare account** (a Worker: the shop's server, `server/`) does the rest (decision 82; in v0.9.3 it was a Google Sheet with a small Apps Script). Its interview (decisions 76 to 81) settled it: the owner prints; the EU and the rest of the world; Stripe; sizes S to XL, unisex; a VAT-exempt business; 14-day returns. The step comes in four parts, each one version. 16a and 16b share the shop's server and are tried together in Stripe's test mode, once the owner has the Stripe account and the server:
    - ✅ *16a. Payment (Stripe Checkout)* (v0.9.3, built against a pretend Stripe; the owner's test run waits for their set-up). The flow:
      1. Hold to order: the server makes a Stripe payment page for exactly this tee (pieces, colour, size, front and back, shipping, any codes as a discount).
      2. The buyer pays on Stripe's page (cards, Apple Pay, Google Pay), which also asks for their email and delivery address.
      3. They come back to the game, where their tickets show.

      Prices stay in `src/pricing.js`. The server works out the total again itself, so a changed page can't lower it. Stripe's secret key lives only in the server's settings, never in the page. Sizes (S to XL) are picked in the review, and the region picked there limits the addresses Stripe's page takes (decision 77). Everything is built and tried in Stripe's test mode first: the page and the server are built against a pretend Stripe (as the upload page was against a pretend GitHub), then tried with the owner's test account.
    - ✅ *16b. Orders to the owner* (v0.9.3 with 16a; on Cloudflare since v0.9.4). Each paid order gets the next number (TM-0001 on) in the server's database. The number and what to print (size, colour, the front's and back's pieces by slot and design name) go on the payment in Stripe, which also holds the buyer's name, email and delivery address: the owner reads the orders in Stripe's dashboard or iPhone app, and Stripe emails them at each payment. The server asks Stripe whether the payment really went through before it records it. A check every 10 minutes also catches an order whose buyer closed the page before coming back. (In v0.9.3 each order was a row in a Google Sheet, with a Status column, and an email with a print slip.)

      How 16a and 16b were built:
      - *The switch*: `src/shop.js` holds the colours, the sizes (the owner's blank, laid flat, in cm), `SHOP_SERVER` (the server's address: empty until the owner deploys it; a build can name another with `VITE_SHOP_SERVER`) and `SHOP_OPEN` (false until 16d). The real checkout runs when `SHOP_SERVER` is set and the shop is open, or on a device that opened the site with `?shop=test` (remembered; `?shop=off` ends it). Everyone else keeps the pretend order.
      - *Sizes*: S, M, L and XL under the total, so they show in the small sheet too. The hold says "Pick a size" until one is picked, and the size is remembered on the device. "Chart" opens the size chart (width, length and sleeve, in cm or inches), with the picked size lit.
      - *The shop's server* (`server/`, since v0.9.4): `main.js` is the logic, with no Cloudflare service in it, so it is tested in Node; `worker.js` hands it Cloudflare's (the requests, calls out, the D1 database, the timer, the settings). `wrangler deploy` bundles both with `src/pricing.js`, `src/catalog.js` and `src/shop.js`. (In v0.9.3: `sheet/`, the same logic with Google's services, built into one script, `sheet/Code.gs`, for the owner to paste into a sheet.)
      - *To Stripe*: the hold sends the design (each slot's design id, front and back), the colour, size and shipping, and the device's credits and gift, as text (a request browsers send without asking the server first). The server answers only the shop's own pages (`SITES` in `wrangler.toml`; the live site), and the buyer returns to that site's own address. It reads the live `designs.json`, checks every piece is on offer in its row (an empty row only where the list allows it), and prices the order with `quote`, as the page does. Then it makes a Checkout Session with Stripe's API version pinned (2026-11-18):
        - the tee (colour and size), then each piece at €5, a free one at €0 marked "(free)";
        - shipping as a fixed rate (EU €5, outside the EU €10);
        - the countries for the region (`server/countries.js`: the EU's 27, and for the rest every other country Stripe ships to, from its API description);
        - cards (Apple Pay and Google Pay are cards there) and Link only, since a payment that takes days to clear would hold up a print;
        - the order in the payment's notes, and what to print as its description.

        The lines add up to the page's total in all 96 cases the tests try.
      - *Credits and gifts* stayed on the device until 16c: a test key took the device's word for them, and a live key refused an order that used them. Since v0.10.1 they are codes the server checks (16c).
      - *Back from Stripe*: the design waits on the device while the buyer pays (`tm.pending`: pieces, back, colour, size, shipping). Then:
        - `?unpaid=1` (Stripe's back arrow, or a payment page left within the hour) puts the design back in the review, all locked in: "Not paid: nothing was charged."
        - `?paid=…` puts it back and asks the server. Once Stripe has the money, the review shows "Order TM-0001" and the tickets, and the device counts its credits as before.
        - The address is cleaned at once, so a reload asks nothing twice.
        - A paid order whose design this device no longer has gets a short "paid" note instead.
      - *Writing it down*: on the page's word or at the 10-minute check, the server fetches the payment from Stripe and records only a paid one, once: its Stripe id is unique in the database, and its number is the row's (the next after the highest). Then the number goes on Stripe's payment, as its description (`TM-0001 · M · Black · Front: … · Back: none`) and in its notes, and the order is marked done; a number Stripe didn't take is written by the next check.
        - The row: the number, when it was paid, the status "To print", size, colour, each slot front and back, shipping, total, credits used, the Stripe id, and test or live. No name, address or email: those stay in Stripe.
        - The 10-minute check reads the last three days' finished payments, page by page, and takes on at most 10 orders a run, as Cloudflare's free plan allows a run 50 calls out.
        - (In v0.9.3, a row in the sheet under a lock, and a print slip by email.)
      - *Set-up*: the first `wrangler deploy` makes the database, and the server makes its table when it first needs it. Opened in a browser, the server says whether Stripe takes its key. The owner's steps are in README, "The shop's server".
      - Checked (v0.9.4):
        - `npm test` (61 tests): the order checks, the payment page's lines and notes, unpaid and paid, once only, what to print, no personal data kept, a number Stripe didn't take, the status page, and the 10-minute check over many pages within the free plan's calls.
        - `npm run test:server` (7 tests): the bundle `wrangler deploy --dry-run` makes, run in Cloudflare's own runtime (workerd, through Miniflare) with its D1 database and a pretend Stripe: no key yet, a refused key, only the game's pages answered (other sites, no origin, other paths and methods, too much text), paid and numbered once, many payments at once (one number each), and the 10-minute check (missed orders, numbers written later, 10 a run).
        - `e2e/checkout.js` runs the game against that server, with a pretend Stripe (`test/fake-shop.mjs`): the switch, sizes and chart, to the payment page and back unpaid, a Stripe failure, no connection, paid (the number, the database, what to print on Stripe's payment, once), a reload, the narrowest phone, and the pretend order without the switch. 36 checks, in Chromium and Playwright's WebKit.
        - The earlier checks pass; `again6b` picks a size.
    - ✅ *16c. Codes and credits without logging in* (v0.10.1; decisions 74 and 84 to 86). Every credit earned and every gift is a code the shop's server makes and keeps. Nothing to sign up for, and a code works once, on any phone. Like 16a, only in the test shop until 16d.
      - *The codes* (`src/codes.js`): `TEE-XXXXX-XXXXX`, nine random characters and a check character, from 31 that can't be mistaken for each other (no I, L, O, 0 or 1): about 26 trillion codes, so one can't be guessed. A typo, or two characters swapped, is caught on the phone before the server is asked. Typing is forgiving (small letters, spaces, no dashes), and a pasted message gives the codes in it. The prototype's `TEE-XXXXX` stays with the pretend order (`src/gift.js`).
      - *Earned*: when the server records a paid order, it makes the credits it earned (one, two with a full set), and the page gets them with the order's number: a ticket each, as before. The same payment always gives the same codes.
      - *Kept on the phone* (`src/wallet.js`, `tm.wallet`): the codes, and what the server last said each is worth. Each visit asks the server about them: a used one goes, and a lent one that came back is open again, with a word ("Your friend used your gift: your credit is back.").
      - *Saved and moved*: once the tickets are kept, a card offers a link with every credit on the phone (`?code=A,B&shop=test`) to send to oneself. Opening it on another phone puts them there. No email (decision 82: the shop has no web address of its own to send from).
      - *Given*: swiping a ticket right asks the server for a gift, a new code that lends the credit until the gift is used or its 30 days are over (decision 85). The gift card says by when. Asking twice gives the same gift.
      - *Used*: the page sends the codes an order uses, and the server checks each (real, made in this mode, not used, not lent, a gift with more than 35 minutes left) and prices the order with them. A code that can't be used comes back with what it is worth now: the phone drops it, and the review says so with the new total. A code goes into one payment page at a time: a page left open is closed at Stripe (or recorded, if it was paid) before its codes go into another, and two payments at once can't share one. The codes are marked used, with the order's number, when the payment is recorded. A payment page that uses a gift closes when the gift does.
      - *Back another way*: a phone that opened a payment page and came back without Stripe's redirect (the page closed after paying, say) asks the server on its next visit, so the order and its credits reach the phone anyway.
      - *Test and live*: codes made in test mode work only in test mode, and live ones only with the live key.
      - *The database* (`server/store.js`): a table `codes` next to `orders`: the code, credit or gift, test or live, when it was made, the order that earned it and its place there, a gift's credit and last day, the credit's gift, the payment page holding it, and the order that used it. Each write is one statement or one batch, so two requests at once can't use a code twice.
      - Checked (v0.10.1):
        - `npm test` (73 tests): codes (their shape, every character as likely, typos and swaps, links), credits earned once per payment, one payment at a time, gifts (lent, asked twice, used, over, the credit back), the wallet on two phones against the server's logic, and the earlier tests with codes in place of counts.
        - `npm run test:server` (8 tests): the same in Cloudflare's runtime, with two gift taps and two payments with one credit at once.
        - `e2e/codes.js` (53 checks): four phones in one run: earn, keep, give, the friend pays €5 less and comes back another way, the credit back, a page left unpaid, both credits used, the save link, used and mistyped codes, and the prototype's gift; in Chromium and Playwright's WebKit. `e2e/checkout.js` (now on `e2e/shop-kit.js`, shared with codes.js) and the earlier checks pass.
    - *16d. Terms and going live.* The terms are done (✅ v0.10.2; decisions 80, 81 and 87 to 89); going live waits for the owner's set-up.
      - *The page* (`terms.html`, with `src/terms.js` and `src/terms.css`): one plain page in the game's colours, linked from the review: who sells, buying a tee (made to order, prices in euros without VAT, paid on Stripe's page), credits and gifts, delivery, returns, a faulty tee and complaints, and privacy. Drafted in plain words for the owner to check; they are not legal advice. Its prices, times and rules follow the game's own settings: `test/terms.test.mjs` fails when they part.
      - *Who sells* (decisions 80 and 88): the business's name, address, business ID, email and phone, and the note its country asks for when no VAT is charged. They come from the shop server's settings (`SELLER_NAME` and the others, set like Stripe's key; `sellerOf` and `{ do: 'seller' }` in `server/main.js`), so they stay out of GitHub. Until they're set, the page says "not given yet", and it says so too if the server can't be reached. Opened in a browser, the server says which are missing.
      - *Before payment* (the real shop): under the order button, "Posted within 3 weeks. Returns within 14 days of delivery; you pay the postage back.", and **Terms and privacy**, which opens the page in a new tab so the design stays in the game. (The sheet's swipe now leaves links their tap.) Stripe's page and receipts link the page once the owner puts its address in Stripe's public details.
      - *Delivery* (decision 89): posted within 3 weeks of the order; the EU and the rest of the world, one tee an order outside the EU, where import charges are the buyer's. `POSTED_WITHIN` and `RETURN_DAYS` in `src/shop.js` hold the times.
      - *Returns* (decisions 81 and 87): within 14 days of delivery, unworn and unwashed; the buyer writes first and pays the postage back, and gets everything they paid back, shipping included, within 14 days of the tee's return. The credits the order earned are cancelled and the codes it used are sent again (README gives the owner the database lines). A faulty tee is replaced or refunded, postage paid by the shop.
      - *Privacy*: what the phone, the shop's server, Stripe and the hosts (GitHub Pages, Cloudflare) keep, and why; no cookies, analytics or ads; the buyer's rights.
      - *For the owner to check before going live*, with an accountant or lawyer if they like: the whole text, the VAT note's wording, and whether their country asks a shop to name a consumer dispute body.
      - Checked (v0.10.2): `npm test` (76: the seller's details, the status page, the terms against the game's settings), `npm run test:server` (9: the details set like the key, in Cloudflare's runtime), `e2e/terms.js` (14 checks in Chromium and WebKit: the review's line and link, the page filled from the server, 390 and 320 px, no connection, the prototype), and `checkout.js` and `codes.js` again.
      - *Going live*, after the owner's set-up: the live key in the server's settings, and `SHOP_OPEN = true` in `src/shop.js`.
    - *The owner's set-up,* with step-by-step help:
      - a Stripe account, with business details and a bank account for payouts;
      - the shop's server, deployed from `server/` to their Cloudflare account;
      - Stripe's key, put into the server's settings (`wrangler secret put`), and Stripe's emails for successful payments turned on.
17. **Design upload** (decisions 70 and 71). Until v0.9.1 the designs were written into the code (`DESIGNS` in `src/graphics.js`), and every slot offered exactly three. The step comes in two parts, each one version:
    - ✅ *17a. Designs from a list* (v0.9.1). The site reads its graphics from one list (`designs.json`). For each slot (Upper, Center, Bottom) it holds none to three graphics, one to nine in all. Each has an id, its design's name, the artist (or none yet), the image and its place on the print. The strip builds each row from the list:
      - a slot with one graphic shows one chip, and a slot with two shows two;
      - a slot with none has no row and no mark at the left edge, so the tee has fewer parts.

      (The strip's scrolling already works with any number of chips; only the rows' contents assume three.) Everything that assumed three designs of three parts follows the list:
      - the lock-in steps and the words that count parts ("A tee has three parts", "Lock in all three parts");
      - the price: €5 for each filled part, which `src/pricing.js` already counts, so a back costs €5 a part, not always €15;
      - the start look: a full set if the list has one, else the first graphic in each slot;
      - the tour: "try another piece" uses a row with more than one chip and is skipped if none has one, and "switch part" is skipped if there is only one row;
      - a single design: nothing to browse, so its pieces are simply there to lock in;
      - the full set: every part of one design (a two-part design's full set is its two parts), with the jackpot and the bonus credit as today;
      - the label and the receipt: the design's name, as today;
      - the artist's pay: counted per graphic.

      Empty slots (decision 75): the list says, for each slot, whether it may be left empty. If it may, its row gets an empty chip, so a one-part design can be worn alone. If not, the buyer picks one of its graphics, as with every row today (decision 30). An empty slot costs nothing, and a tee always keeps at least one piece.

      Today's 3 × 3 becomes the first list, so nothing changes on screen. Checked with one graphic in all, one design of two parts, uneven rows (three, one, none) and the full 3 × 3.

      How it was built:
      - *The list* is `public/designs/designs.json`: `start`, `designs` (id, name, artist; `n` is the number in the artwork's file names), `slots` (for each slot `blank` and `pieces`, each with its design, file and place) and the artwork's `page`. The pieces moved beside it from `src/designs/`; `layers.json` is gone. `src/graphics.js` fetches the list before anything else is built (a top-level await; `index.html` starts the download with the page). `src/catalog.js` reads and checks it (pure, tested): more than three pieces in a slot, an unknown design, two pieces of one design in a slot, a piece without a file or a place, or no pieces at all stop the site with "The designs could not load".
      - *The strip* (`src/parts.js`): a row for each slot with pieces, in the list's order; the marks at the left edge only with two rows or more. A slot with `blank` starts with the empty chip (a cream ring with a slash, drawn on the kit's pixel grid; no price tag).
      - *The start look*: the `start` design; else the first that fills every row; else the first whose missing rows may be left empty. A row it has no piece for starts empty if it may, else on its first piece.
      - *The full set*: `fullSetOf` in `src/catalog.js`, used by the jackpot (`src/main.js`) and the bonus credit (`src/pricing.js`).
      - *A back's price*: "Add a back? +€15" and the review's "Add a back" say €5 for each piece on the front, since the back starts as a copy of it.
      - *At least one piece*: the last part of a side doesn't lock with nothing on that side (a small bump and "Pick at least one piece"). Should a side end up empty all the same, the review won't take the order and says why (`quote` reports it).
      - *The tour* (`src/tour.js`) counts the rows ("A tee has two parts", "Lock in both parts"; one row: "Lock in your piece"), and the close look says "1 of 1 piece".
      - *The print* is centred on the pieces on offer, and sized to them: a single picture fills the print area as the full design did.
      - `scripts/designs/build_designs.py` writes the list and the pieces into `public/designs/`, for designs of one to three parts (the pages that exist), and keeps the names, artists, `blank` and `start` already in the list. Run again on today's artwork: the same list, the same pixels.
      - Checked: `npm test` (37 tests; new: reading the list, the start look, broken lists, the full set, the price of a two-part design, an empty side). `e2e/lists.js` serves each case its own list (the four above, every row allowed empty, a broken list) and passes in Chromium and in Playwright's WebKit. The earlier checks pass on today's list (flow6, railgeo, wheel6, help1, peek1, peek2, tour1, again6b, dbl, desk6). `help1` and `peek1` now wait for the state they need instead of a fixed time: with this Mac's software GL a frame takes up to 0.7 s, and they failed on v0.9 too.
    - ✅ *17b. The upload page* (v0.9.2). The owner's page, `upload.html`, not linked from the game: three rows (Upper, Center, Bottom), each with three places. In a place you can:
      - add a graphic: an A4 page at 300 dpi, transparent around the art, drawn in its place on the page, as before (or drop the file on the place);
      - name its design and credit the artist;
      - move it, replace it or remove it.

      Each row also has a switch: buyers may leave this slot empty (off at first; decision 75). Places may stay empty. A preview shows the stack on the shirt. Publish is possible once there is at least one graphic and nothing to fix. The page crops and scales each graphic and finds its place, as `build_designs.py` does. Its look: the game's colours and pixel fonts, flat (no bevel, no pixel shadow), so it reads apart from the game.

      Where uploads are kept (decided when 17b was built, 14 December 2026): **the GitHub repository**. It's free and needs no new account. A publish is one commit with the list and the pictures; the deploy puts it live in a few minutes, and every change can be undone. The page signs in with a GitHub key for this repository only, which the owner makes and pastes in; it is kept in the owner's browser and never in the site.

      How it was built:
      - *Signing in*: a fine-grained personal access token. The page links to GitHub's form already filled in (name, a year, Contents: read and write); the repository is the one thing to pick there. The key is kept in the browser's local storage, and Sign out forgets it. A key GitHub refuses (expired, deleted) is forgotten and the page says to make a new one.
      - *Reading*: the main branch's latest commit, then `designs.json` and every picture at that commit, through GitHub's API (it allows calls from any site). `src/upload/layout.js` turns the list into places, with each graphic's box on the page worked back from its place on the print.
      - *A new page* (`src/upload/image.js`): opened as a bitmap; it must have the list's shape within 1 % (another resolution of the same page is scaled to it). The art is found by scanning the page's transparency in bands of 256 rows (no canvas the size of the page), then padded by 4 pixels, cropped and scaled to print resolution (halving first, so nothing is skipped). Then fewer levels, as the script's `compact()` (black-and-white art: 16 greys and 16 steps of transparency; colour: 32 levels a channel), and lossless WebP from libwebp built as WebAssembly (jSquash, Apache-2.0), in a worker, with the script's settings. Browsers have no lossless WebP of their own: Chrome's is lossy and Safari makes PNG. Today's upper 3 page comes out the same size as the script made it, and alike (a mean difference under 1 of 255). The file is named after its content (`upper-1a2b3c4d5e.webp`), so no phone keeps an old picture from its cache.
      - *The list* (`listOf` in `layout.js`, pure, tested): graphics with the same name (case and spaces aside) are one design; it keeps its id and number, and the spelling most of its graphics use. A new design's id comes from its name. The print's square stays as it was unless the art's outer edges moved; then every place is worked out again. The page says what's wrong under the place: no name, or a design twice in a row (said under both). Read back unchanged, today's list comes out byte for byte the same.
      - *Publish* (`src/upload/github.js`): the new pictures as blobs, one tree (the pictures, the list, the pictures no longer used removed), one commit, then the branch moved to it. Its author is the owner's GitHub login with GitHub's private address for them (`id+login@users.noreply.github.com`), so no email goes public. If the branch moved on meanwhile and the list wasn't touched there, it goes on top; if the list changed, it stops and says to reload. The message names what each row offers.
      - *The build*: `upload.html` is the build's second page; the encoder and its WebAssembly (about 0.3 MB, two builds of which a browser loads one) load only on the upload page. The game shares one small file with it (the list's reader).
      - `build_designs.py` now stops when the list has designs from the upload page (designs without a number, or pictures not named `N-part.webp`), since it would drop them; `--force` runs it anyway.
      - Checked: `npm test` (50 tests; new: today's list read and written back byte for byte, the square, a new graphic, renames, the spelling rule, problems, the switch, one row only, the commit message). `e2e/upload.js` runs the page against a pretend GitHub, in Chromium and in Playwright's WebKit (the list above). The game's checks pass on the new build (lists, flow6).
    - *Proposed order* (to confirm with the user): 17a and 17b are done; next step 16, then step 13, so the clearer strip is designed for rows of none to three chips. Step 16's interview can come early, so the Stripe and server set-up can start soon. *Since then:* 16a and 16b are built (v0.9.3), and their server moved from Google to Cloudflare (v0.9.4). 16c followed in v0.10.1 (codes on the server), and 16d's terms in v0.10.2. Next: the owner's set-up and a test payment, then going live, then step 13.

    ✅ **UI review** (v0.10.3, 16 December 2026). The game was checked against the owner's UI rules (`docs/HANDOFF.md`, section 2): the order flow by keyboard only at 390 px, 320 px and 200% zoom, every control's size, name and focus ring, the contrast of every text against what is really behind it, reduced motion, and speed on the live site (taps answered in 56 to 72 ms, layout shift 0.0001, largest paint 0.8 to 1.3 s). Every failure was fixed, keeping the look:
    - *Contrast:* dark text with a light pink bevel on the magenta buttons (5.6:1; cream was 3:1); a disabled order button is the dark button with readable grey text ("Pick a size"), not a faded pink one; chip prices in dark text, never faded with their chip (`carousel.js` fades the slot and picture through `--fade`), and gone once a chip is out in the strip's faded edge.
    - *Targets of 44 px:* the part marks, cm/in, "Have a gift code?", the tour's Skip, the summary with the details open.
    - *Hover:* controls light up under a mouse (only where a pointer hovers).
    - *Keyboard:* "Add a back?", the close look and the review are modal: the lobby's controls behind them are inert. The review takes the focus when it opens and when the order is placed; Esc closes the size chart, then the details, then the review; the focus then goes back where it was, or to the strip. "Keep" reads "Keep credit".
    - *No texture behind text:* the CRT's scanlines, mask, glass shadow and rolling band lie over the scene but under the controls; only the rounded bezel is over everything.
    - *A tap for every drag:* a **Turn** plate under the Scene button turns him round, as a double-tap does.
    - *Tokens:* `src/tokens.css` holds type sizes, spacing (in kit pixels: odd values snapped to the 3 px grid) and the CRT's colours; `--k-hot` (the magenta) joins the kit's colours. `style.css` and `terms.css` type none of their own. (The owner's upload page followed in step 19, v0.11.1.)
18. ✅ **Design changes** (v0.11, 18 December 2026; asked 16 December after the UI review; decisions 90 to 92). (The arrows went in v0.12: step 20.)
    - *A still image while it loads:* a picture of Dr Gonzo in the scene the phone last used shows at once, in the 3D view's place (a small script in `index.html` picks it before the first paint), with the loader bar over it; the live 3D view fades in over the same picture, and the still then goes. The stills are the game's own first frame (`scripts/stills/`): per scene a wide cut and a phone's cut, 17 to 67 KB each (README, "The still images"). The camera keeps him the same height on every screen, so the picture lines up with the live view.
    - *Rotate buttons as well as the swipe:* a left and a right arrow at the screen's edges, halfway down (the kit's plate and arrows, 45 px or more). A tap (or Enter) turns him that way to the other side, as a swipe does (`spin.flip(dir)`); with no back yet, it offers one, turned the way tapped. Their names say what they do ("Turn him left, to the back"). They replace the Turn plate; hidden and out of reach in the review, the close look and the offer. The tour's first line mentions them.
    - Checked: `e2e/still.js` (the still per scene and screen, before the 3D view and gone after it; the arrows' place, size, names, both ways, by keyboard, hidden in the review, at 320 px), the older checks, the keyboard-only flow at 390 px, 320 px and 200% zoom, contrast, and the shop's checks.
19. **Checks still to do** (what the UI review in v0.10.3 couldn't verify; decisions 93 to 95). Started 19 December 2026; v0.11.1 fixes what the checks on this Mac found.
    - ✅ *Every action within 100 ms:* 24 actions on the live site (sound, scene, strip, swipes, close look, arrows, the offer, sizes, chart, details, code entry), timed by the browser from the tap to the next frame: 40 to 72 ms, on a Mac with a real graphics chip. A mid-range phone is slower: the iPhone run says.
    - ✅ *A first visit over mobile data* (829 KB), throttled: on slow 4G the still showed at 1.4 to 3.1 s, because it started only after the stylesheet and shared the line with the 3D files. Fixed: a script at the top of the page picks the still and asks for it first (`<link rel="preload">`, high priority).
    - ✅ *The test shop's screens* (paying, back unpaid, no connection, paid, tickets, the wallet, a gift, a friend's gift used, a code refused): contrast (0 of 57 texts flagged), names, no sideways scroll. Fixed: the "Terms and privacy" link was 38 px tall (now 44); four messages said what happened but not what to do: a used code ("Check it, or order without it."), a used or expired gift ("You can still order without it."), back unpaid ("Hold to pay to try again.").
    - ✅ *Hold to order without holding:* a screen reader's double-tap, a switch or a hand that can't hold sends a quick tap, so the hold never filled. Now a tap turns the button into "Tap again to order" (or pay) for 4 seconds, and a second tap orders; a hold still orders at once.
    - ✅ *The owner's upload page:* contrast and the phone width were fine. Fixed: every button, field, link and the "leave it empty" line is 44 px or more; text fields and the tick box show the focus ring; a disabled button is dark with grey text, not faded; its type, spacing and colours come from `src/tokens.css` (with `--target`, `--sp-9`, `--sp-20` and the preview's colours added).
    - *Still to do, with the owner:* the iPhone run (Safari over mobile data, the whole flow, sideways, VoiceOver, Reduce Motion), and the real Safari on the Mac (`safaridriver --enable`, typed by the owner). Android and TalkBack stay unchecked (decision 93).
20. ✅ **The owner's to-do list** (v0.12, 19 December 2026; decisions 96 to 101).
    - *Layout:* he stands more in the middle (`FRAME` 0.12 to 0.72 of the height, was 0.08 to 0.70); on a short screen (a phone on its side) his feet stay above the strip (`stage.setBottomFree`). The chips are 1.25× bigger: 75 px, the kit's slot redrawn at 25 kit pixels so it stays crisp, the picture 51 px, 21 px apart. The strip sits 39 px above the bottom edge (was 14). The part marks ("the gems") sit beside him, at the left, halfway down, not at the screen's edge; they are no longer inside the strip's box (`#part-dots`, after `#rails`), so the strip's own slide in and out doesn't move them, and a swipe that starts on or just beside them (their pixel shadow) still spins him (`touch-action: none`): in Chrome it went to the page, and he didn't spin. The other parts' rows, out of sight above and below the strip, are now hidden once faded (`visibility`), so Tab doesn't reach them.
    - *The arrows are gone* (decision 96): the buttons, their styles, the tour's mention ("…or tap an arrow") and their checks. The gap they filled is open again: turning round has no on-screen tap (double-tap and F still work). To come back to, with a better idea than arrows.
    - *His news* (decision 97): what was a ribbon under his feet is said in his own bubble, by his head, typed out: a magenta frame and a pixel "!" (`bubble-news`, `tail-news`, `news-badge` in the kit). One at a time; what just happened on the strip ("Full set! …", "Pick at least one piece first.", "Tap the print to review your order.") cuts in first. The tour's bubble steps aside while he says it, and a first visit's tour waits until he's done. The strip's name plate still names the piece and the part.
    - *Light* (decision 98): the front light on him is about three times as bright in the lobby (room 4.5, casino and tent city 4.4; the review's level is unchanged), so black, olive and cream read apart.
    - *Fireworks* (decision 99): five pixel bursts, four frames each, round the print's box on the screen (`fireworks.js`); none with Reduce Motion.
    - *The ? button* (decision 100): opens the tour at the step it was closed on (Skip and a reload too: `tm.tour.at`), closes it on a second tap; after the last step, step 1. It says whether the tour is open (`aria-expanded`).
    - *Glitches:* Enter on a chip that isn't in the middle brings it there and locks it in (it only scrolled there before). No page zoom (decision 101): it got stuck because, zoomed in, the stage filled the screen and takes every touch. The portrait-to-landscape stretch was not seen in Chromium or WebKit here (the picture's size follows the screen every frame); it may be iPhone-only, maybe the zoom: **to check on the owner's iPhone.**
    - *Smaller:* the review's Front/Back plate shows a pixel rotate symbol, not an arrow; the open Chart button stays dark (only a picked size is lit). The stills were made again (he moved).
    - *v0.12.1:* on the live site, at an iPhone's height with Safari's bars (664 px), the tour's bar sat over his legs: the strip, the name plate and the bar together took the bottom 40 %. The bar now sits just above the strip, under his feet (the name plate goes above it while the tour is on), and he keeps clear of that band (`setBottomFree`: the strip plus 50 px), so on such a phone he spans 0.12 to about 0.69 of the height.
    - Checked: `npm test`, `e2e/look12.js` (new: the layout, Enter, fireworks, the news bubble, the ? button, no zoom, sideways and 320 px), `e2e/still.js` (without the arrows), the older checks (help1 and lists follow the new behaviour), the shop's checks in both engines, the keyboard-only flow, 320 px, 200% zoom and contrast.
21. **How credits and gifts work** (decision 105). A short card in the game that explains the shop's rules in plain words: each order earns a credit (one free piece), a full set earns one more, up to two used on an order with one piece always paid; a credit given to a friend as a code or a link, good for 30 days and back to the giver if it isn't used. Where it opens (for example from the review and from the card after paying) and its words to be shown to the owner first. Comes after step 13 and before the shop's set-up (decision 106).

## 3b. Free tools for the new Dr Gonzo (step 14)

Researched in December 2026 for someone who isn't a 3D artist. The route chosen (decision 63) is a character creator app.

**What was done (v0.10):** MPFB 2 in Blender, as planned, but driven by scripts (`scripts/character/`) rather than by hand, so each round of the owner's feedback was a change and a rebuild. Mixamo wasn't needed: the idle is made in Blender (`export.py`). The checklist below held, with one change: the model is low-poly by choice (decision 83), about 2,700 triangles, not 30,000 to 60,000.

**Recommended route: MPFB 2 in Blender, then Mixamo.** All free.

1. **[Blender](https://www.blender.org)** (free, open source): the workshop everything happens in. Only a little of it is needed; I write the steps for each part.
2. **[MPFB 2](https://extensions.blender.org/add-ons/mpfb/)**, the MakeHuman plugin for Blender (free, GPL code, CC0 assets): builds a human from sliders (age, weight, height, proportions, face), adds skin, eyes, hair, eyebrows and clothes from its library, and gives him a skeleton with fingers. What you make with it can be used commercially, in a closed app too ([CG Channel](https://www.cgchannel.com/2025/03/check-out-open-source-blender-character-generation-plugin-mpfb-2), [MakeHuman licence](https://static.makehumancommunity.org/about/license.html)). It needs Blender 4.2 or newer; it installs from Blender's own extensions list. (The community is moving to Discord, so its asset library may take an extra step to download.)
3. **[Mixamo](https://www.mixamo.com)** (Adobe, free with an Adobe account, royalty-free for commercial use): an idle animation, and if needed an automatic skeleton ([Adobe's FAQ](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html)). It still works but isn't updated any more, so it is a helper, not something to depend on.
4. **The case and the cigarette stay the app's own** (`src/props.js`, drawn in code), so the model doesn't need them; his hands only need to be shaped to hold them. **The bucket hat and the glasses:** from MPFB's clothes library if it has a fit, else modelled simply in Blender (a hat and glasses are among the easiest things to make there), or a CC0 model.

**What the app needs from the model** (a checklist for step 14):
- the T-shirt as its own mesh and material, smooth on the front and back (no folds modelled in), so the print sits on it cleanly;
- a standard humanoid skeleton with finger bones, and an idle animation;
- the left hand closed round a handle (the case) and the right hand holding a cigarette between two fingers, in the idle (a finger pose in Blender, or set from code);
- nothing fused into the body (no props in his hands, unlike today's model);
- about 30,000 to 60,000 triangles and 1024 px textures (`npm run model` does the rest);
- exported from Blender as `.glb`.

**Looked at and not chosen:**
- *[Ready Player Me](https://genies.com/blog/ready-player-me-shutdown)*: closed on 31 January 2026.
- *Daz Studio*: free, but a model shown live in an app or game needs a paid "interactive licence" per item, and the free base figures don't come with one ([Daz](https://www.daz3d.com/interactive-license-info)).
- *MetaHuman* (Epic): free under $1 million revenue, but built for Unreal Engine, very heavy for a phone page, and whether it may be shown in a web page through glTF is unclear ([MetaHuman licence](https://www.metahuman.com/license)).
- *VRoid Studio*: free, but anime style only.
- *Selfie avatars* (MetaPerson, Avaturn): made from a photo of a real person, not a designed character; free tiers, terms to check.
- *AI image-to-3D* (decided against in decision 63): fast, but the shirt and hands usually come out fused and lumpy, the very problems to fix.

---

## 4. Reading list: hands, phones, games, swiping

### Hands and how we hold phones
- **Steven Hoober & Eric Berkman, *Designing Mobile Interfaces*** (O'Reilly, 2011). Hoober's later field study, "How Do Users Really Hold Mobile Devices?" (UXmatters, 2013, free online), found 49 % one-handed, 36 % cradled and 15 % two-handed use, with frequent grip shifts. Read the article first.
- **Josh Clark, *Designing for Touch*** (A Book Apart, 2015). Thumb zones, gesture discoverability, and "buttons are a hack". The most directly useful book here.
- **Dan Saffer, *Designing Gestural Interfaces*** (O'Reilly, 2008) and **_Microinteractions_** (O'Reilly, 2013). Microinteractions covers exactly the hold, tap and feedback details.
- **Frank R. Wilson, *The Hand*** (Pantheon, 1998) and **John Napier, *Hands*** (1980; revised Princeton edition 1993). Anatomy and grip: power grip versus precision grip, and why the thumb behaves as it does.
- **Luke Wroblewski, *Mobile First*** (A Book Apart, 2011). Short. Covers designing for the small screen first.

### Game feel and players
- **Steve Swink, *Game Feel*** (Morgan Kaufmann, 2008). Why controls feel "smooth": response, inertia, polish. This is the "smooth" in your brief.
- **Celia Hodent, *The Gamer's Brain*** (CRC Press, 2017). Game UX through cognitive science: attention, memory, onboarding.
- **Jesse Schell, *The Art of Game Design: A Book of Lenses*** (3rd ed., 2019). A toolbox of questions to put to any design.

### Swiping and habit loops (Instagram/TikTok)
- **Nir Eyal, *Hooked*** (2014). The trigger, action, variable reward and investment loop.
- **Adam Alter, *Irresistible*** (2017). The counterweight: where hooks turn manipulative.

### Gamification
- **Yu-kai Chou, *Actionable Gamification*** (2015). The Octalysis framework of 8 core drives, beyond points, badges and leaderboards.
- **Kevin Werbach & Dan Hunter, *For the Win*** (2012; revised 2020). Short and practical.

Free references: Apple Human Interface Guidelines (Gestures; minimum 44 pt targets) and Material Design (Gestures; 48 dp targets).

Suggested order if you read only three: Hoober's article, then *Designing for Touch*, then *Game Feel*.

---

## 5. How to gamify it

**Chosen first hook: the free-graphic credit.** Buy → earn a credit → use it yourself (a reason to come back) or gift it (a friend arrives with a free graphic, buys, earns their own credit). In Octalysis terms it's ownership, accomplishment and social influence. It is also a referral engine that pays in graphics, not cash, so artists can still be credited.

The wider loop for later: **Dress → Show off → Get votes → Earn → Unlock new stuff → Dress again.**

| Idea | Core drive (Octalysis) | Fits Tee Lab because |
|---|---|---|
| **Daily drop**: a theme of the day plus one limited graphic | Scarcity, unpredictability | A reason to open the app every day |
| **Vote battles**: two characters side by side, swipe to pick the better tee | Social influence | Reuses the swipe gesture and feeds the leaderboard (which exists already) |
| **Creator XP and levels**: unlock tee colours, poses, podium backgrounds | Accomplishment | Unlocks are cosmetic for the lobby, not paywalls |
| **Sticker album**: collect artists' graphics, with rarity | Ownership | Artists already earn credit per sale |
| **Remix chains**: a "Remixed 34×" badge that credits the original | Meaning, social | Remix already exists |
| **Quests**: "make a back print", "use only 2 colours" | Accomplishment, creativity | Teaches the gestures without a tutorial |
| **Real-world reward**: the weekly #1 gets printed or a free tee | Epic meaning | The badge already exists |
| **Purchase celebration**: the character does an emote when you buy | Accomplishment | Makes "Buy" feel like a level-up |

Guardrails: earn collectibles by playing; don't sell blind boxes. Several EU countries regulate paid loot boxes. Keep "Buy" honest (price always visible, no fake timers).

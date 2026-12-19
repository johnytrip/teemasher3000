import * as THREE from 'three';
import { createStage } from './stage.js';
import { loadCharacter, HEIGHT } from './character.js';
import { Spin } from './spin.js';
import { createPrint, createPrintDecal, printLayout, PRINT_SPAN } from './print.js';
import { createPartPicker } from './parts.js';
import { createTeeColour } from './tee.js';
import { createReview } from './review.js';
import { createCheckout } from './checkout.js';
import { createWallet } from './wallet.js';
import { PARTS, PART_NAMES, ROWS, START, designsOf, artBox } from './graphics.js';
import { fullSetOf, hasPiece, SLOTS } from './catalog.js';
import { PRICES, euro } from './pricing.js';
import { createLook } from './look.js';
import { addProps } from './props.js';
import { createVoice } from './voice.js';
import { createSound } from './sound.js';
import { createTour } from './tour.js';
import '@fontsource/press-start-2p/latin-400.css';   // the pixel fonts (SIL OFL)
import '@fontsource/vt323/latin-400.css';

const $ = (id) => document.getElementById(id);
const host = $('stage');
const loader = $('loader');
const fill = $('loader-fill');
const rails = $('rails');
// While a panel is up (the review, "Add a back?", the close look), the
// lobby's controls behind it are out of reach: no Tab, no tap.
const lobbyInert = (on) => {
  for (const id of ['rails', 'sound', 'scene', 'help', 'turn-left', 'turn-right', 'tour']) { const e = $(id); if (e) e.inert = on; }
};
// Keyboard focus back on the strip, once a panel has gone.
const focusStrip = () => picker?.rows[picker.part]?.el;
const refocus = (from) => {
  if (from.contains(document.activeElement)) focusStrip()?.focus({ preventScroll: true });
};
const label = $('rail-name');
const tip = $('tip');
const ask = $('ask');
const peek = $('peek');

let stage;
try {
  stage = createStage(host);
} catch (err) {
  // No WebGL (switched off, or a very old device): say so instead of hanging.
  loader.textContent = 'This needs 3D graphics (WebGL), which this browser has switched off.';
  throw err;
}
// Storage can be missing or throw (private mode, sandboxed frames).
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* fine */ } },
};

const tick = (ms) => { try { navigator.vibrate?.(ms); } catch { /* not allowed here */ } };

// The real shop (step 16), on for this device or not; and what came back
// from Stripe's payment page in the address (checkout.js).
const checkout = createCheckout({ store });
// Credits and a friend's gift: codes from the shop's server in the real
// shop, a count on this device in the pretend one (wallet.js).
const wallet = createWallet({ store, shop: checkout.on ? checkout : null });

// The casino's sounds (the Sound switch, top left).
const sound = createSound($('sound'), { store });

// While the character spins, the carousel steps back.
let swiped = false;               // a spin the player started (not a turn the game made)
const spin = new Spin(host, {
  onSwipe: () => { swiped = true; rails.classList.add('dim'); },
  onSettle: () => {
    lastNotch = notchOf(spin.angle);   // the angle was just brought back under a turn: no tick for that
    tick(6);
    sound.play('land');
    if (swiped) tour.did('spin');
    swiped = false;
    rails.classList.remove('dim');
    // With a back, the strip edits the side that faces you.
    if (hasBack && !review.isOpen && !asking) setSide(spin.facing);
    syncTurn();
  },
  onTap: (x, y) => onStageTap(x, y),
  onDoubleTap: () => turnAround(),
  onVertical: (dir) => {
    const tee = character?.tee;
    if (!tee) return;
    const c = tee.step(dir);
    tick(8);
    sound.play('flick');
    tour.did('colour');
    showLabel(`T-shirt · ${c.name}`);
    review.refresh();
  },
});

// The CRT's power-on runs once at the start; then its layer goes.
$('power').addEventListener('animationend', (e) => { if (e.target.id === 'power') e.target.remove(); });

// The scene behind him (the Scene button).
const look = createLook($('scene'), { store, onChange: (s) => stage.setLook(s) });
$('scene').addEventListener('click', () => sound.play('scene'));
// The Tutorial button: the tour again, from the first step.
$('help').addEventListener('click', () => { sound.play('blip'); tour.restart(); });

// Pinch-zooming the page would fight the stage (iOS ignores user-scalable).
document.addEventListener('gesturestart', (e) => e.preventDefault());

// Two prints: the front, and the back (optional, see "Add a back?" below).
const prints = { front: createPrint(), back: createPrint() };
let side = 'front';               // the side the strip edits
let hasBack = false;
let backAsked = false;            // asked once per design, after the front
let flowDone = false;             // the guided flow has reached the review
const print = () => prints[side];
const decalOf = (s) => character?.decals?.[s];

let character = null;

// His speech bubble: the tour's lines, typed out beside his head.
const voice = createVoice($('say'), $('say-live'), {
  onType: () => sound.play('type'),
  clearTop: () => buttonsBottom,
});
// The bubble keeps below the Sound and Scene buttons.
let buttonsBottom = 0;
const measureButtons = () => {
  buttonsBottom = Math.round(Math.max(...['sound', 'scene'].map((id) => $(id).getBoundingClientRect().bottom))) + 8;
};
measureButtons();
addEventListener('resize', measureButtons);
// The first visit: he talks you through it, a step at a time (tour.js).
// Its steps follow the list: is there more than one row, more than one chip in a row?
const tour = createTour($('tour'), {
  voice, store,
  parts: PARTS.length,
  choices: PARTS.some((p) => ROWS[p].ids.length + (ROWS[p].blank ? 1 : 0) > 1),
});
// The bubble follows his face on the screen.
const face = new THREE.Vector3();
const faceSide = new THREE.Vector3();
function placeVoice() {
  const head = character?.head;
  if (!voice.showing || !head) return;
  head.getWorldPosition(face);
  face.y += 0.08;                              // from the neck joint up to the face
  faceSide.setFromMatrixColumn(stage.camera.matrixWorld, 0).multiplyScalar(0.12).add(face);
  const w = host.clientWidth, h = host.clientHeight;
  face.project(stage.camera);
  faceSide.project(stage.camera);
  voice.place((face.x + 1) / 2 * w, (1 - face.y) / 2 * h, Math.abs(faceSide.x - face.x) / 2 * w);
}

// A notch every 1/16 turn, like a prize wheel's: a tick as he spins past it.
const notchOf = (a) => Math.floor(a / (Math.PI / 8));
let lastNotch = 0;
const timer = new THREE.Timer();
timer.connect(document);                     // pauses cleanly in background tabs
stage.renderer.setAnimationLoop((t) => {
  timer.update(t);
  const dt = Math.min(timer.getDelta(), 1 / 20);
  spin.update(dt);
  const now = performance.now();
  prints.front.update(now);
  prints.back.update(now);
  stage.update(now);
  character?.tee?.update(now);
  const notch = notchOf(spin.angle);
  if (notch !== lastNotch) { if (character) sound.play('tick'); lastNotch = notch; }
  if (character) {
    character.mixer.update(dt);
    character.root.rotation.y = spin.angle;
    character.props.update(dt);
  }
  stage.render();
  placeVoice();
});

// ---------- the strip: a row of pieces for each part ----------
let labelTimer = 0;
function showLabel(text, kind = '') {
  label.textContent = text;
  label.className = `rail-name on ${kind}`;
  clearTimeout(labelTimer);
  labelTimer = setTimeout(() => label.classList.remove('on'), kind === 'set' ? 2400 : 1400);
}

// Start on a full set, so the first look is a whole picture (START, from
// the list: graphics.js). It is already there, so it gets no jackpot.
const lastSet = { front: fullSetOf(designsOf(START))?.id ?? null, back: null };
let syncing = 0;                  // the strip is being set to the other side

const picker = createPartPicker(rails, {
  initial: START,
  onPiece: (part, it) => {
    print().setPiece(part, it.id);
    if (!character || performance.now() < syncing) return;
    tick(4);
    sound.play('chip');
    showLabel(`${sideName()}${PART_NAMES[part]} · ${it.name}`);
    tour.did('piece');
  },
  onPart: (part) => {
    print().highlight(part);
    tick(8);
    sound.play('blip');
    tour.did('part');
    showLabel(`${sideName()}${PART_NAMES[part]}`);
  },
  onSettle: () => {
    if (performance.now() < syncing) return;
    spin.face(side);               // see what you just put on
    checkSet();
  },
  // The last lock of a side needs a piece on it: a tee (and a back) always
  // carries at least one (decision 75). Only rows that may be left empty
  // can get here.
  canLock: (part, it, last) => {
    if (!last || hasPiece(print().slots)) return true;
    tick([6, 30, 6]);
    sound.play('blip');
    showLabel('Pick at least one piece');
    return false;
  },
  // Guided order: the middle chip, tapped, locks the piece in and moves on.
  onLock: (part, it, last) => {
    tick(12);
    tour.did('lock');
    sound.play('coin');
    print().pop(part);
    if (!last) {
      showLabel(`✓ ${sideName()}${PART_NAMES[part]}`);
      setTimeout(() => picker.step(1), 320);
      return;
    }
    // The front is done: offer a back, once. Otherwise, the review.
    if (side === 'front' && !backAsked) setTimeout(askBack, 320);
    else setTimeout(openReview, 320);
  },
});
for (const part of PARTS) prints.front.setPiece(part, START[part]);
const sideName = () => (hasBack ? (side === 'back' ? 'Back · ' : 'Front · ') : '');

// The strip edits one side; switching shows that side's pieces in it.
function setSide(s, { quiet = false } = {}) {
  if (s === side) return;
  side = s;
  syncing = performance.now() + 400;
  picker.setSelection(prints[s].slots);
  if (!quiet) { tick(6); showLabel(s === 'back' ? 'Editing the back' : 'Editing the front'); }
}

// ---------- double-tap: turn round ----------
// Turns the character and edits (or reviews) the side that now faces you.
// With no back yet, turning round offers one. While "Add a back?" is up,
// it turns back to the front (as Skip does).
const other = (s) => (s === 'back' ? 'front' : 'back');
// The two arrows at the edges (decisions 90 and 91): each turns him that
// way, to the other side; their names say which side that is.
const turnBtns = { '-1': $('turn-left'), 1: $('turn-right') };
function syncTurn() {
  const to = spin.facing === 'back' ? 'front' : 'back';
  for (const [dir, b] of Object.entries(turnBtns)) b.setAttribute('aria-label', `Turn him ${dir === '1' ? 'right' : 'left'}, to the ${to}`);
}
for (const [dir, b] of Object.entries(turnBtns)) {
  b.addEventListener('click', () => {
    if (!character) return;
    tour.did('spin');
    turnAround(Number(dir));
    syncTurn();
  });
}
function turnAround(dir = 1) {
  if (peeking) { closePeek(); return; }
  sound.play('whoosh');
  if (asking) { skipBack(); return; }
  if (review.isOpen) {
    if (hasBack) switchReviewSide();
    else { review.close(); setTimeout(() => askBack('review'), 380); }
    return;
  }
  if (!character) return;
  if (!hasBack) { spin.flip(dir); askBack('tap'); return; }   // the offer turns him the way asked
  spin.flip(dir);
  setSide(spin.facing);
  syncTurn();
}

// ---------- "Add a back?" ----------
// After the front's last piece the character turns round and the back
// shows, faint, with the front's pieces: add it (three more pieces, guided
// like the front) or skip. Also offered on a double-tap, or from the review.
// Skip goes to the review at the end of the front (or back to it), and
// turns back to the front when it was a double-tap.
let asking = false;
let askFrom = 'flow';             // 'flow' | 'tap' | 'review'
// A back costs €5 a piece; it starts as a copy of the front, so that's its price.
const backPrice = () => PRICES.part * PARTS.filter((p) => prints.front.slots[p]).length;
function askBack(from = 'flow') {
  dropPeek();
  sound.play('ding');
  askFrom = from;
  if (from === 'flow') backAsked = true;
  asking = true;
  ask.querySelector('.ask-price').textContent = `+${euro(backPrice() * 100)}`;
  for (const part of PARTS) prints.back.setPiece(part, prints.front.slots[part]);
  lastSet.back = null;
  showBack('ghost');
  spin.face('back');
  tour.pause(true);
  ask.hidden = false;
  document.body.classList.add('asking');
  lobbyInert(true);
  requestAnimationFrame(() => ask.classList.add('on'));
  if (matchMedia('(hover: hover)').matches) ask.querySelector('.ask-yes').focus({ preventScroll: true });
}
function closeAsk() {
  asking = false;
  ask.classList.remove('on');
  document.body.classList.remove('asking');
  lobbyInert(false);
  refocus(ask);
  syncTurn();
  tour.pause(false);
  setTimeout(() => { if (!asking) ask.hidden = true; }, 350);
}
function addBack() {
  closeAsk();
  hasBack = true;
  showBack('on');
  prints.back.popAll();
  tick([8, 40, 8]);
  side = 'back';
  picker.setSelection(prints.back.slots);
  picker.restart();
  showLabel(`Back · ${PART_NAMES[PARTS[0]]}`);
  review.refresh();
}
function skipBack() {
  closeAsk();
  hasBack = false;
  showBack('off');
  if (askFrom === 'tap') spin.face('front');
  else openReview();
}
ask.querySelector('.ask-yes').addEventListener('click', addBack);
ask.querySelector('.ask-skip').addEventListener('click', skipBack);
ask.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); skipBack(); } });

// The back print: 'off', 'ghost' (a preview while asking) or 'on'.
function showBack(mode) {
  const d = decalOf('back');
  if (!d) return;
  d.visible = mode !== 'off';
  d.material.opacity = mode === 'ghost' ? 0.45 : 1;
}

// The review frames the side that faces you (with no back, the front).
let reviewSide = 'front';
function openReview() {
  dropPeek();
  reviewSide = hasBack ? spin.facing : 'front';
  flowDone = true;
  review.open();
}

// Keyboard, wherever the focus is (except fields, not in the review or the
// close look):
// ← → browse pieces, ↑ ↓ switch part, Enter or Space locks the piece in.
// Keys the focused strip already handled are skipped (defaultPrevented).
addEventListener('keydown', (e) => {
  if (peeking && e.key === 'Escape') { e.preventDefault(); closePeek(); return; }
  if (review.isOpen || asking || peeking || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const row = picker.rows[picker.part];
  if (e.key === 'ArrowLeft') row.go(row.index - 1);
  else if (e.key === 'ArrowRight') row.go(row.index + 1);
  else if (e.key === 'ArrowUp') picker.step(-1);
  else if (e.key === 'ArrowDown') picker.step(1);
  else if (e.key === 'f' || e.key === 'F') turnAround();
  else if (e.key === 'Enter' || e.key === ' ') {
    if (e.target.closest?.('button')) return;       // a focused button acts by itself
    row.pick();
  } else return;
  e.preventDefault();
});

// Free mix, with a small moment for a full set: every part of one design
// (a two-part design's is its two parts; catalog.js).
function checkSet() {
  const d = fullSetOf(designsOf(print().slots));
  const full = d?.id ?? null;
  if (full && full !== lastSet[side]) {
    print().popAll();
    tick([10, 50, 10]);
    sound.play('jackpot');
    showLabel(`Full set · ${d.name}${d.artist ? ` by ${d.artist}` : ''}`, 'set');
  }
  lastSet[side] = full;
}

// The print's square is larger than the artwork in it: frame the pieces
// actually worn (their box, from the unit box to metres on the shirt).
function artFocus(focus, pr) {
  const [, y, w, h] = artBox(pr.slots);
  const metres = (focus.size * PRINT_SPAN) / 2;     // per unit of the box
  const center = focus.center.clone();
  center.y -= (y + h / 2) * metres;                 // the box's y points down
  return { center, size: Math.max(w, h) * metres };
}

// Zoomed in (the review, the close look), the camera frames the whole
// torso, collar to hem and shoulder to shoulder (decision 66); the art's
// box if the shirt couldn't be measured.
function zoomFocus(s) {
  const f = decalOf(s)?.userData.focus;
  return f ? (f.torso ?? artFocus(f, prints[s])) : null;
}

// ---------- tap on the print: a close look ----------
// A tap on the print zooms in on the design. A finished one (the guided
// flow has reached the review) opens the review; one still being made gets
// a close look, with a hint at the bottom to go back to editing. In the
// review, a tap on the print goes back to editing. A double-tap turns round
// (see turnAround).
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function hitsPrint(x, y) {
  // Only the print on the side that faces the camera (the other one is
  // behind the body, which the ray would pass through).
  const decal = decalOf(spin.facing);
  if (!decal?.visible) return false;
  const r = host.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, stage.camera);
  decal.computeBoundingSphere();               // the idle pose moves it a little
  return raycaster.intersectObject(decal, false).length > 0;
}
// Finished: every part of the guided flow locked in, and the review
// reached (a back added later starts the flow again, for the back).
const finished = () => flowDone && picker.locked.size === PARTS.length;
function onStageTap(x, y) {
  if (peeking) { closePeek(); return; }       // anywhere on the stage
  if (!hitsPrint(x, y)) return;
  if (review.isOpen) {
    review.close();
    showLabel('Tap the print to review your order');
  } else if (asking) {
    // "Add a back?" is up: the answer comes first.
  } else if (finished()) {
    tick(8);
    openReview();
  } else {
    openPeek();
  }
}

// The close look: the print fills the screen above the hint. A history
// entry (#look), so the phone's back gesture ends it, as in the review.
let peeking = false;
let peekSide = 'front';
function peekBand() {
  const H = innerHeight;
  const top = Math.max(0.09, buttonsBottom / H);
  // where the hint's top will be once it is in place (its slide-in aside)
  const hintTop = H - parseFloat(getComputedStyle(peek).bottom) - peek.offsetHeight;
  return { top, bottom: Math.max(top + 0.25, (hintTop - 16) / H) };
}
function framePeek() {
  const focus = peeking && zoomFocus(peekSide);
  if (focus) stage.focusOn({ ...focus, ...peekBand() });
}
function openPeek() {
  if (peeking || !zoomFocus(spin.facing)) return;
  peeking = true;
  peekSide = spin.facing;
  // How far the guided flow is (with a back, it is the back's flow).
  const left = PARTS.filter((p) => !picker.locked.has(p));
  const done = PARTS.length - left.length;
  peek.querySelector('.peek-sub').textContent =
    `${done} of ${PARTS.length} ${PARTS.length === 1 ? 'piece' : 'pieces'} locked in${hasBack ? ' on the back' : ''}. Next: ${PART_NAMES[left[0]]}.`;
  tick(8);
  sound.play('blip');
  tour.pause(true);
  spin.locked = true;
  prints[peekSide].setSharp(true);
  peek.hidden = false;
  document.body.classList.add('peeking');
  lobbyInert(true);
  history.pushState({ peek: true }, '', '#look');
  framePeek();
  requestAnimationFrame(() => peek.classList.add('on'));
  if (matchMedia('(hover: hover)').matches) peek.querySelector('button').focus({ preventScroll: true });
}
function hidePeek() {
  if (!peeking) return;
  peeking = false;
  peek.classList.remove('on');
  document.body.classList.remove('peeking');
  lobbyInert(false);
  refocus(peek);
  spin.locked = false;
  tour.pause(false);
  stage.focusOn(null);
  prints.front.setSharp(false);
  prints.back.setSharp(false);
  setTimeout(() => { if (!peeking) peek.hidden = true; }, 350);
}
function closePeek() {
  tick(6);
  if (history.state?.peek) history.back();     // popstate does the rest
  else hidePeek();
}
// Something else takes over now (the review, "Add a back?", due from a
// piece just locked in): end the close look at once, entry and all.
function dropPeek() {
  if (!peeking) return;
  if (history.state?.peek) history.replaceState(null, '', location.pathname + location.search);
  hidePeek();
}
addEventListener('popstate', () => { if (!history.state?.peek) hidePeek(); });
// A reload on #look starts in the lobby.
if (location.hash === '#look') history.replaceState(null, '', location.pathname + location.search);
peek.querySelector('button').addEventListener('click', closePeek);

// ---------- the order review ----------
// The design as the shop's server takes it: design ids, null for empty.
const design = () => ({
  front: { ...prints.front.slots },
  back: hasBack ? { ...prints.back.slots } : null,
  colour: character?.tee?.colour.id ?? 'black',
});
const review = createReview($('review'), {
  store,
  wallet,
  shop: checkout.on ? { test: checkout.test, pay: (choice) => checkout.pay({ ...design(), ...choice }) } : null,
  getOrder: () => ({
    parts: designsOf(prints.front.slots),
    back: hasBack ? designsOf(prints.back.slots) : null,
    colour: character?.tee?.colour.name ?? 'Black',
    viewing: reviewSide,
    backPrice: backPrice(),
  }),
  focusBack: focusStrip,
  onOpen: (band) => {
    lobbyInert(true);
    tour.pause(true);
    prints.front.setSharp(true);
    if (hasBack) prints.back.setSharp(true);
    spin.locked = true;
    spin.face(reviewSide);
    // His torso, the print on it, fills the screen above the sheet.
    const focus = zoomFocus(reviewSide);
    if (focus) stage.focusOn({ ...focus, ...band });
  },
  onClose: () => {
    lobbyInert(false);
    spin.locked = false;
    tour.pause(false);
    stage.focusOn(null);
    prints.front.setSharp(false);
    prints.back.setSharp(false);
    if (hasBack) setSide(spin.facing, { quiet: true });
  },
  onOrdered: () => {
    tick([12, 60, 12, 60, 30]);
    sound.play('kaching');
    reviewSide = 'front';
    spin.twirl();
    popAll();
  },
  onAgain: () => {
    // A new design: front first, and the back is offered again.
    hasBack = false;
    backAsked = false;
    flowDone = false;
    showBack('off');
    setSide('front', { quiet: true });
    picker.restart();
  },
  onHold: (ms) => sound.charge(ms),
  onTicket: (kind) => {
    sound.play('ticket');
    if (kind === 'keep') tick(10);
    else { tick([8, 40, 8]); popAll(); }
  },
  onSide: () => switchReviewSide(),
  onBack: (what) => {
    if (what === 'remove') {
      hasBack = false;
      showBack('off');
      reviewSide = 'front';
      setSide('front', { quiet: true });
      tick(8);
      review.reframe();
      return;
    }
    // Add a back from the review: back to the lobby for the guided back.
    review.close();
    setTimeout(() => askBack('review'), 380);
  },
});
// A rotated phone: frame the print again.
stage.onResize = () => { review.reframe(); framePeek(); };
function switchReviewSide() {
  reviewSide = other(reviewSide);
  tick(6);
  review.reframe();
}
function popAll() {
  prints.front.popAll();
  if (hasBack) prints.back.popAll();
}

// News for the buyer, one after another once the character is in.
const tips = [];
let tipping = false;
let loaded = false;
function tell(text, gift = false) {
  tips.push({ text, gift });
  if (loaded && !tipping) nextTip();
}
function nextTip() {
  const t = tips.shift();
  tipping = !!t;
  if (!t) return;
  tip.textContent = t.text;
  tip.classList.toggle('gift', t.gift);
  tip.classList.add('on');
  setTimeout(() => tip.classList.remove('on'), 5200);
  setTimeout(nextTip, 5600);
}

// A code link: a friend's gift, or credits sent from another phone
// (?code=TEE-…; the prototype's gift links: ?gift=TEE-XXXXX). Take it, say
// so once the character is in, and drop it from the address bar.
const params = new URLSearchParams(location.search);
const linked = params.get('code') ?? params.get('gift');
let taking = null;
if (linked != null) {
  taking = wallet.take(linked).then((r) => { tell(r.text, r.ok); review.refresh(); });
  const url = new URL(location.href);
  url.searchParams.delete('code');
  url.searchParams.delete('gift');
  history.replaceState(history.state, '', url);
}
// The real shop: what this phone's codes are worth now (a gift used by a
// friend, or over, gives the credit back).
wallet.refresh()
  .then((news) => { for (const n of news) tell(n, true); review.refresh(); })
  .catch(() => { /* asked again next time */ });

// ---------- back from Stripe's payment page ----------
// The design as it went to the payment page, if the shop still has every
// piece of it: pieces, back, colour, size and shipping, all locked in.
const fits = (ids) => !!ids && typeof ids === 'object' && SLOTS.every((s) => {
  const id = ids[s] ?? null;
  if (!PARTS.includes(s)) return id === null;
  return id === null ? ROWS[s].blank : ROWS[s].ids.includes(id);
});
function restore(o) {
  if (!o || !fits(o.front) || (o.back && !fits(o.back))) return false;
  for (const p of PARTS) prints.front.setPiece(p, o.front[p] ?? null);
  lastSet.front = fullSetOf(designsOf(prints.front.slots))?.id ?? null;
  hasBack = !!o.back;
  backAsked = true;
  if (o.back) {
    for (const p of PARTS) prints.back.setPiece(p, o.back[p] ?? null);
    lastSet.back = fullSetOf(designsOf(prints.back.slots))?.id ?? null;
  }
  showBack(hasBack ? 'on' : 'off');
  side = 'front';
  syncing = performance.now() + 400;
  picker.setSelection(prints.front.slots);
  picker.lockAll();
  flowDone = true;
  if (o.colour) character?.tee?.setId(o.colour);
  if (o.size) store.set('tm.size', o.size);
  if (o.region) store.set('tm.region', o.region);
  return true;
}
// Paid: the shop confirms it and numbers the order, and the review shows
// it placed. Not paid: the review, to try again. A payment page opened and
// left another way ('check'): asked first whether it was paid.
async function welcomeBack(a) {
  if (a.kind === 'check') {
    let r = null;
    try {
      r = await checkout.confirm(a.session);
    } catch { /* the shop can't say: asked again next time */ }
    if (r?.paid) return welcomeBack({ kind: 'paid', order: a.fresh ? a.order : null, spent: a.order, session: a.session, answer: r });
    if (r) checkout.done();
    if (a.fresh) welcomeBack({ kind: 'unpaid', order: a.order, keep: !r });
    return;
  }
  const restored = restore(a.order);
  if (a.kind === 'unpaid') {
    if (!a.keep) checkout.done();
    if (restored) {
      openReview();
      // (`keep`: the shop couldn't say whether it was paid; a reload asks again.)
      review.setPay('idle', a.keep ? '' : 'Not paid: nothing was charged. Hold to pay to try again.');
    }
    return;
  }
  if (restored) {
    openReview();
    review.setPay('checking');
  }
  try {
    const r = a.answer ?? await checkout.confirm(a.session);
    checkout.done();
    // The codes it used and the credits it earned (the real shop's wallet).
    const o = a.spent ?? a.order;
    const codes = {
      earned: Array.isArray(r.codes) ? r.codes : [],
      spent: [...(Array.isArray(o?.credits) ? o.credits : []), ...(typeof o?.gift === 'string' ? [o.gift] : [])],
    };
    if (!r.paid) {
      if (restored) review.setPay('idle', 'The payment didn\'t go through: nothing was charged.');
    } else if (restored) {
      if (!review.isOpen) openReview();
      review.paid(r.order, codes);
    } else {
      wallet.placed(codes);
      const n = codes.earned.length;
      tell(`Order ${r.order} is paid. Thank you!${n ? ` ${n === 1 ? 'A credit' : `${n} credits`} for your next tee: kept on this phone.` : ''}`, true);
    }
  } catch (err) {
    // The order keeps waiting on this device: a reload asks again.
    if (restored) review.setPay('checking', err.message);
    else tell(err.message);
  }
}

// ---------- loading ----------
// VITE_MODEL_URL lets a host that serves the model elsewhere point at it.
const url = import.meta.env.VITE_MODEL_URL || `${import.meta.env.BASE_URL}models/dr-gonzo.glb`;
loadCharacter(url, (p) => { fill.style.width = `${Math.round(p * 100)}%`; })
  .then((c) => {
    character = c;
    c.root.visible = false;                     // until its shaders are built (stage.warm)
    stage.scene.add(c.root);
    stage.setCharacterHeight(HEIGHT);
    c.props = addProps(c, stage.scene);
    c.head = c.model.getObjectByName('head');
    if (c.body) {
      // The tee first: it finds the shirt, which the print is measured on.
      c.tee = createTeeColour(c.body);
      const layout = printLayout(c.body, c.root, c.tee?.shirt);
      c.decals = {
        front: createPrintDecal(c.body, prints.front.texture, c.root, 'front', layout),
        back: createPrintDecal(c.body, prints.back.texture, c.root, 'back', layout),
      };
      c.decals.back.visible = false;
    }
    fill.style.width = '100%';
    return stage.warm(c.root);
  })
  .then(() => {
    requestAnimationFrame(() => {
      host.classList.add('ready');
      rails.classList.add('ready');
      loader.classList.add('done');
      // The live view fades in over the still (style.css: .6 s); then it goes.
      setTimeout(() => $('still')?.remove(), 800);
    });
    loaded = true;
    if (tips.length) setTimeout(nextTip, 700);
    const back = checkout.arrival();
    if (back) setTimeout(() => welcomeBack(back), 400);
    // The first visit: he talks you through it, after a code link's news
    // (waiting a moment for the shop's answer).
    else if (!tour.seen) {
      const wait = new Promise((r) => setTimeout(r, 2500));
      Promise.race([taking ?? Promise.resolve(), wait]).then(() => {
        const busy = tips.length + (tipping ? 1 : 0);      // tips still to show
        setTimeout(() => tour.start(), busy ? 700 + 5600 * busy : 1200);
      });
    }
  })
  .catch((err) => {
    console.error(err);
    loader.querySelector('.loader-bar')?.remove();
    loader.textContent = 'The character could not load. Reload to try again.';
  });

// For testing in the browser console: tee.spin.flip(), tee.picker.step(1) …
window.tee = {
  spin, stage, prints, picker, review, checkout, wallet, hitsPrint, look, voice, sound, tour, askBack, addBack, skipBack, setSide,
  openPeek, closePeek, get peeking() { return peeking; },
  get print() { return print(); }, get side() { return side; }, get hasBack() { return hasBack; },
  get character() { return character; },
};

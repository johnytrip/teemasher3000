import * as THREE from 'three';
import { createStage } from './stage.js';
import { loadCharacter, HEIGHT } from './character.js';
import { Spin } from './spin.js';
import { createPrint, createChestDecal } from './print.js';
import { createPartPicker } from './parts.js';
import { createTeeColour } from './tee.js';
import { createReview } from './review.js';
import { redeem, REDEEM_MESSAGES } from './gift.js';
import { PARTS, PART_NAMES, designById } from './graphics.js';

const $ = (id) => document.getElementById(id);
const host = $('stage');
const loader = $('loader');
const fill = $('loader-fill');
const hint = $('hint');
const rails = $('rails');
const label = $('rail-name');
const tip = $('tip');

let stage;
try {
  stage = createStage(host);
} catch (err) {
  // No WebGL (switched off, or a very old device): say so instead of hanging.
  loader.textContent = 'This needs 3D graphics (WebGL), which this browser has switched off.';
  throw err;
}
const HINT_KEY = 'tm.hint.spin';
const TIP_KEY = 'tm.hint.lock';
// Storage can be missing or throw (private mode, sandboxed frames).
const seen = (k = HINT_KEY) => { try { return !!localStorage.getItem(k); } catch { return false; } };
const markSeen = (k = HINT_KEY) => { try { localStorage.setItem(k, '1'); } catch { /* fine */ } };
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* fine */ } },
};

const tick = (ms) => { try { navigator.vibrate?.(ms); } catch { /* not allowed here */ } };

// While the character spins, the carousel steps back.
const spin = new Spin(host, {
  onSwipe: () => { hideHint(); rails.classList.add('dim'); },
  onSettle: () => { tick(6); rails.classList.remove('dim'); },
  onTap: (x, y) => onStageTap(x, y),
  onVertical: (dir) => {
    const tee = character?.tee;
    if (!tee) return;
    const c = tee.step(dir);
    tick(8);
    showLabel(`T-shirt · ${c.name}`);
    review.refresh();
  },
});

// Pinch-zooming the page would fight the stage (iOS ignores user-scalable).
document.addEventListener('gesturestart', (e) => e.preventDefault());

const print = createPrint();

let character = null;
const timer = new THREE.Timer();
timer.connect(document);                     // pauses cleanly in background tabs
stage.renderer.setAnimationLoop((t) => {
  timer.update(t);
  const dt = Math.min(timer.getDelta(), 1 / 20);
  spin.update(dt);
  const now = performance.now();
  print.update(now);
  stage.update(now);
  character?.tee?.update(now);
  if (character) {
    character.mixer.update(dt);
    character.root.rotation.y = spin.angle;
  }
  stage.renderer.render(stage.scene, stage.camera);
});

// ---------- the strip: three rows of pieces ----------
let labelTimer = 0;
function showLabel(text, kind = '') {
  label.textContent = text;
  label.className = `rail-name on ${kind}`;
  clearTimeout(labelTimer);
  labelTimer = setTimeout(() => label.classList.remove('on'), kind === 'set' ? 2400 : 1400);
}

// One-time tip, after the first piece the player picks: how to lock it in.
let tipShown = false;
function maybeTip() {
  if (tipShown || seen(TIP_KEY)) return;
  tipShown = true;
  setTimeout(() => {
    tip.classList.add('on');
    setTimeout(() => tip.classList.remove('on'), 3600);
  }, 900);
}

// Start on a full set, so the first look is a whole picture.
const START = { upper: 'robot', center: 'robot', bottom: 'robot' };
let lastSet = 'robot';
let userPicked = false;

const picker = createPartPicker(rails, {
  initial: START,
  startPart: 'upper',
  onPiece: (part, it) => {
    print.setPiece(part, it.id);
    if (!character) return;
    tick(4);
    showLabel(`${PART_NAMES[part]} · ${it.name}`);
    if (!userPicked) { userPicked = true; maybeTip(); }
  },
  onPart: (part) => {
    print.highlight(part);
    tick(8);
    showLabel(PART_NAMES[part]);
  },
  onSettle: () => {
    spin.faceFront();              // see what you just put on
    checkSet();
  },
  // Guided order: the middle chip, tapped, locks the piece in and moves on.
  onLock: (part, it, last) => {
    tip.classList.remove('on');
    markSeen(TIP_KEY);
    tick(12);
    print.pop(part);
    if (!last) {
      showLabel(`✓ ${PART_NAMES[part]}`);
      setTimeout(() => picker.step(1), 320);
      return;
    }
    setTimeout(() => review.open(), 320);
  },
});
for (const part of PARTS) print.setPiece(part, START[part]);

// Keyboard, wherever the focus is (except fields, and not in the review):
// ← → browse pieces, ↑ ↓ switch part, Enter or Space locks the piece in.
// Keys the focused strip already handled are skipped (defaultPrevented).
addEventListener('keydown', (e) => {
  if (review.isOpen || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const row = picker.rows[picker.part];
  if (e.key === 'ArrowLeft') row.go(row.index - 1);
  else if (e.key === 'ArrowRight') row.go(row.index + 1);
  else if (e.key === 'ArrowUp') picker.step(-1);
  else if (e.key === 'ArrowDown') picker.step(1);
  else if (e.key === 'Enter' || e.key === ' ') {
    if (e.target.closest?.('button')) return;       // a focused button acts by itself
    row.pick();
  } else return;
  e.preventDefault();
});

// Free mix, with a small moment when all three pieces come from one design.
function checkSet() {
  const ids = PARTS.map((p) => print.slots[p]);
  const full = ids[0] && ids.every((id) => id === ids[0]) ? ids[0] : null;
  if (full && full !== lastSet) {
    const d = designById(full);
    print.popAll();
    tick([10, 50, 10]);
    showLabel(`Full set · ${d.name} by ${d.artist}`, 'set');
  }
  lastSet = full;
}

// ---------- tap on the print: review ↔ editing ----------
// In the review, a tap on the print goes back to editing. Back in the lobby,
// a tap on the print opens the review again (once it has been reached for
// this design). A double-tap still flips the character.
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let reviewReached = false;
function hitsPrint(x, y) {
  const decal = character?.decal;
  if (!decal) return false;
  const r = host.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, stage.camera);
  decal.computeBoundingSphere();               // the idle pose moves it a little
  return raycaster.intersectObject(decal, false).length > 0;
}
function onStageTap(x, y) {
  if (!hitsPrint(x, y)) return;
  if (review.isOpen) {
    review.close();
    showLabel('Tap the print to review your order');
  } else if (reviewReached) {
    tick(8);
    review.open();
  }
}

// ---------- the order review ----------
const review = createReview($('review'), {
  store,
  getOrder: () => ({
    parts: Object.fromEntries(PARTS.map((p) => [p, print.slots[p] ? designById(print.slots[p]) : null])),
    colour: character?.tee?.colour.name ?? 'Black',
  }),
  onOpen: (band) => {
    hideHint();
    reviewReached = true;
    print.setSharp(true);
    spin.locked = true;
    spin.faceFront();
    const focus = character?.decal?.userData.focus;
    // The print fills the screen above the sheet.
    if (focus) stage.focusOn({ ...focus, ...band });
  },
  onClose: () => {
    spin.locked = false;
    stage.focusOn(null);
    print.setSharp(false);
  },
  onOrdered: () => {
    reviewReached = false;           // a new order starts from the guided flow
    tick([12, 60, 12, 60, 30]);
    spin.twirl();
    print.popAll();
  },
  onAgain: () => picker.restart(),
  onTicket: (kind) => {
    if (kind === 'keep') tick(10);
    else { tick([8, 40, 8]); print.popAll(); }
  },
});

// A friend's gift link (?gift=TEE-XXXXX): take the gift, say so once the
// character is in, and drop the code from the address bar.
const giftParam = new URLSearchParams(location.search).get('gift');
let giftNews = null;
if (giftParam != null) {
  const why = redeem(giftParam, store);
  giftNews = { text: REDEEM_MESSAGES[why], ok: why === 'ok' };
  const url = new URL(location.href);
  url.searchParams.delete('gift');
  history.replaceState(history.state, '', url);
}
function showGiftNews() {
  if (!giftNews) return;
  const lockTip = tip.textContent;
  tip.textContent = giftNews.text;
  tip.classList.toggle('gift', giftNews.ok);
  tip.classList.add('on');
  giftNews = null;
  setTimeout(() => {
    tip.classList.remove('on');
    setTimeout(() => { tip.textContent = lockTip; tip.classList.remove('gift'); }, 400);
  }, 5200);
}

// ---------- loading ----------
// VITE_MODEL_URL lets a host that serves the model elsewhere point at it.
const url = import.meta.env.VITE_MODEL_URL || `${import.meta.env.BASE_URL}models/dr-gonzo.glb`;
loadCharacter(url, (p) => { fill.style.width = `${Math.round(p * 100)}%`; })
  .then((c) => {
    character = c;
    stage.scene.add(c.root);
    stage.setCharacterHeight(HEIGHT);
    if (c.body) {
      c.decal = createChestDecal(c.body, print.texture, c.root);
      c.tee = createTeeColour(c.body);
    }
    fill.style.width = '100%';
    requestAnimationFrame(() => {
      host.classList.add('ready');
      rails.classList.add('ready');
      loader.classList.add('done');
    });
    if (giftNews) setTimeout(showGiftNews, 700);
    else if (!seen()) setTimeout(() => hint.classList.add('on'), 900);
  })
  .catch((err) => {
    console.error(err);
    loader.querySelector('.loader-bar')?.remove();
    loader.textContent = 'The character could not load. Reload to try again.';
  });

function hideHint() {
  hint.classList.remove('on');
  markSeen();
}

// For testing in the browser console: tee.spin.flip(), tee.picker.step(1) …
window.tee = { spin, stage, print, picker, review, hitsPrint, get character() { return character; } };

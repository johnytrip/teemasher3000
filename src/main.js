import * as THREE from 'three';
import { createStage } from './stage.js';
import { loadCharacter, HEIGHT } from './character.js';
import { Spin } from './spin.js';
import { createPrint, createChestDecal } from './print.js';
import { createPartPicker } from './parts.js';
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
const TIP_KEY = 'tm.hint.parts';
// Storage can be missing or throw (private mode, sandboxed frames).
const seen = (k = HINT_KEY) => { try { return !!localStorage.getItem(k); } catch { return false; } };
const markSeen = (k = HINT_KEY) => { try { localStorage.setItem(k, '1'); } catch { /* fine */ } };

const tick = (ms) => { try { navigator.vibrate?.(ms); } catch { /* not allowed here */ } };

// While the character spins, the carousel steps back.
const spin = new Spin(host, {
  onSwipe: () => { hideHint(); rails.classList.add('dim'); },
  onSettle: () => { tick(6); rails.classList.remove('dim'); },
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
  print.update(performance.now());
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

// One-time tip, after the first piece the player picks: rows can switch.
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
  startPart: 'center',
  onPiece: (part, it) => {
    print.setPiece(part, it.id);
    if (!character) return;
    tick(4);
    showLabel(`${PART_NAMES[part]} · ${it.id ? it.name : 'empty'}`);
    if (!userPicked) { userPicked = true; maybeTip(); }
  },
  onPart: (part) => {
    print.highlight(part);
    tick(8);
    showLabel(PART_NAMES[part]);
    tip.classList.remove('on');
    markSeen(TIP_KEY);
  },
  onSettle: () => {
    spin.faceFront();              // see what you just put on
    checkSet();
  },
});
for (const part of PARTS) print.setPiece(part, START[part]);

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

// ---------- loading ----------
// VITE_MODEL_URL lets a host that serves the model elsewhere point at it.
const url = import.meta.env.VITE_MODEL_URL || `${import.meta.env.BASE_URL}models/dr-gonzo.glb`;
loadCharacter(url, (p) => { fill.style.width = `${Math.round(p * 100)}%`; })
  .then((c) => {
    character = c;
    stage.scene.add(c.root);
    stage.setCharacterHeight(HEIGHT);
    if (c.body) c.decal = createChestDecal(c.body, print.texture, c.root);
    fill.style.width = '100%';
    requestAnimationFrame(() => {
      host.classList.add('ready');
      rails.classList.add('ready');
      loader.classList.add('done');
    });
    if (!seen()) setTimeout(() => hint.classList.add('on'), 900);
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
window.tee = { spin, stage, print, picker, get character() { return character; } };

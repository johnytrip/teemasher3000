import * as THREE from 'three';
import { createStage } from './stage.js';
import { loadCharacter, HEIGHT } from './character.js';
import { Spin } from './spin.js';
import { createPrint, createChestDecal } from './print.js';
import { createCarousel } from './carousel.js';
import { GRAPHICS } from './graphics.js';

const $ = (id) => document.getElementById(id);
const host = $('stage');
const loader = $('loader');
const fill = $('loader-fill');
const hint = $('hint');
const rail = $('rail');
const label = $('rail-name');

let stage;
try {
  stage = createStage(host);
} catch (err) {
  // No WebGL (switched off, or a very old device): say so instead of hanging.
  loader.textContent = 'This needs 3D graphics (WebGL), which this browser has switched off.';
  throw err;
}
const HINT_KEY = 'tm.hint.spin';
// Storage can be missing or throw (private mode, sandboxed frames).
const seen = () => { try { return !!localStorage.getItem(HINT_KEY); } catch { return false; } };
const markSeen = () => { try { localStorage.setItem(HINT_KEY, '1'); } catch { /* fine */ } };

const tick = (ms) => { try { navigator.vibrate?.(ms); } catch { /* not allowed here */ } };

// While the character spins, the carousel steps back.
const spin = new Spin(host, {
  onSwipe: () => { hideHint(); rail.classList.add('dim'); },
  onSettle: () => { tick(6); rail.classList.remove('dim'); },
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

// ---------- the carousel: swipe to wear ----------
let labelTimer = 0;
function showLabel(it) {
  label.textContent = it.k ? it.name : 'Blank tee';
  label.classList.add('on');
  clearTimeout(labelTimer);
  labelTimer = setTimeout(() => label.classList.remove('on'), 1400);
}

const START = 1; // Sunset
const carousel = createCarousel(rail, GRAPHICS, {
  start: START,
  onChange: (i, it) => {
    print.wear(it.k);
    if (character) { tick(4); showLabel(it); }
  },
  onSettle: () => spin.faceFront(),   // see what you just put on
});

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
      rail.classList.add('ready');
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

// For testing in the browser console: tee.spin.flip(), tee.carousel.go(3) …
window.tee = { spin, stage, print, carousel, get character() { return character; } };

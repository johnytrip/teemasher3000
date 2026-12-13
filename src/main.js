import * as THREE from 'three';
import { createStage } from './stage.js';
import { loadCharacter, HEIGHT } from './character.js';
import { Spin } from './spin.js';

const host = document.getElementById('stage');
const loader = document.getElementById('loader');
const fill = document.getElementById('loader-fill');
const hint = document.getElementById('hint');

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

const spin = new Spin(host, {
  onSwipe: hideHint,
  onSettle: () => navigator.vibrate?.(6),   // tiny tick where supported
});

// Pinch-zooming the page would fight the stage (iOS ignores user-scalable).
document.addEventListener('gesturestart', (e) => e.preventDefault());

let character = null;
const timer = new THREE.Timer();
timer.connect(document);                     // pauses cleanly in background tabs
stage.renderer.setAnimationLoop((t) => {
  timer.update(t);
  const dt = Math.min(timer.getDelta(), 1 / 20);
  spin.update(dt);
  if (character) {
    character.mixer.update(dt);
    character.root.rotation.y = spin.angle;
  }
  stage.renderer.render(stage.scene, stage.camera);
});

// VITE_MODEL_URL lets a host that serves the model elsewhere point at it.
const url = import.meta.env.VITE_MODEL_URL || `${import.meta.env.BASE_URL}models/dr-gonzo.glb`;
loadCharacter(url, (p) => { fill.style.width = `${Math.round(p * 100)}%`; })
  .then((c) => {
    character = c;
    stage.scene.add(c.root);
    stage.setCharacterHeight(HEIGHT);
    fill.style.width = '100%';
    requestAnimationFrame(() => {
      host.classList.add('ready');
      loader.classList.add('done');
    });
    if (!seen()) setTimeout(() => hint.classList.add('on'), 900);
  })
  .catch((err) => {
    console.error(err);
    loader.querySelector('.loader-bar').remove();
    loader.textContent = 'The character could not load. Reload to try again.';
  });

function hideHint() {
  hint.classList.remove('on');
  markSeen();
}

// For testing in the browser console: tee.spin.flip(), tee.spin.angle …
window.tee = { spin, stage, get character() { return character; } };

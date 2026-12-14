// The strip in WebKit: native wheel (WebDriver wheel actions), a trackpad's
// stream (60 Hz WheelEvents in the page), and mouse drags.
import { session, sleep } from './wk.mjs';
const URL = process.argv[2];
const w = await session();
await w.rect({ width: 1280, height: 860 });
await w.go(URL);
for (let i = 0; i < 60; i++) { if (await w.js('return !!(window.tee && tee.character && tee.character.tee)')) break; await sleep(1000); }
await sleep(1500);
const st = () => w.js('const r = tee.picker.rows[tee.picker.part]; return [r.index, Math.round(r.el.scrollLeft)]');
const [cx, cy] = await w.js('const r = document.getElementById("rails").getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]');
const settle = async () => { let s = await st(); for (let i = 0; i < 20 && s[1] % 76 !== 0; i++) { await sleep(200); s = await st(); } return s; };
const check = async (label, want) => { const s = await settle(); console.log(s[0] === want ? 'ok  ' : 'FAIL', label, JSON.stringify(s)); };
const native = async (dx, dy, n) => {
  for (let i = 0; i < n; i++) {
    await w.actions([{ type: 'wheel', id: 'wh', actions: [{ type: 'scroll', x: cx, y: cy, deltaX: dx, deltaY: dy, duration: 0, origin: 'viewport' }] }]);
  }
  await sleep(900);
};
const pad = async (dx, dy, n) => {
  await w.jsAsync(`const [dx, dy, n, x, y, done] = arguments; const el = document.elementFromPoint(x, y); let i = 0;
    const t = setInterval(() => { el.dispatchEvent(new WheelEvent('wheel', { deltaX: dx, deltaY: dy, deltaMode: 0, bubbles: true, cancelable: true, clientX: x, clientY: y })); if (++i >= n) { clearInterval(t); done(); } }, 16);`, [dx, dy, n, cx, cy]);
  await sleep(900);
};
const drag = async (dx, steps = 8) => {
  const moves = [];
  for (let i = 1; i <= steps; i++) moves.push({ type: 'pointerMove', x: Math.round(cx + (dx * i) / steps), y: cy, duration: 16, origin: 'viewport' });
  await w.actions([{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [
    { type: 'pointerMove', x: cx, y: cy, duration: 0, origin: 'viewport' }, { type: 'pointerDown', button: 0 }, ...moves, { type: 'pause', duration: 150 }, { type: 'pointerUp', button: 0 }] }]);
  await w.release();
  await sleep(900);
};
await check('start', 1);
try { await native(0, 30, 1); await check('native wheel down 30px → 2', 2); } catch (e) { console.log('native wheel not supported:', e.message); }
try { await native(-30, 0, 1); await check('native wheel left 30px → 1', 1); } catch (e) { console.log('native wheel not supported:', e.message); }
await pad(-6, 0, 10); await check('trackpad stream left 10x6px → 0', 0);
await pad(0, 8, 12); await check('two fingers up/down 12x8px → 1 or 2', (await st())[0] >= 1 ? (await st())[0] : -1);
await pad(-3, 0, 60); await check('slow glide left 60x3px → 0', 0);
await drag(-30); await check('mouse drag left 30px → 1', 1);
await drag(30); await check('mouse drag right 30px → 0', 0);
await drag(-60); await check('mouse drag left 60px → 1', 1);
console.log('snap', await w.js('return tee.picker.rows[tee.picker.part].el.style.scrollSnapType || "css"'));
await w.quit();

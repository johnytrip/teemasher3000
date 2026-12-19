// Swipe-to-spin with inertia, landing softly on the front or the back.
//
// While the finger is down the character follows it 1:1. On release the
// flick speed decides where it lands: the projected stop point is rounded to
// the nearest face (front = 0, back = π, plus whole turns), and a critically
// damped spring carries it there, so a lazy swipe settles back to the same
// face and a hard flick spins a few times first. A double-tap is reported
// (onDoubleTap; without one it flips 180°). A single tap is reported (onTap)
// once it is clear no second tap follows.

const TAU = Math.PI * 2;
const DEAD_ZONE = 6;        // px of movement before a touch counts as a swipe
const LEAD = 0.28;          // s of flick speed used to pick the landing face
const OMEGA = 8.5;          // spring stiffness; higher lands faster
const MAX_SPEED = 28;       // rad/s cap on flick speed
const TAP_TIME = 260;       // ms a tap may last
const DOUBLE_TAP = 320;     // ms between taps of a double-tap
const VERTICAL = 34;        // px of mostly vertical travel for a vertical swipe

export class Spin {
  constructor(el, { onSettle, onSwipe, onVertical, onTap, onDoubleTap } = {}) {
    this.el = el;
    this.angle = 0;
    this.vel = 0;
    this.target = 0;
    this.mode = 'rest';          // rest | drag | glide
    this.onSettle = onSettle;
    this.onSwipe = onSwipe;
    this.onVertical = onVertical;   // a mostly vertical swipe: dir -1 (down) or 1 (up)
    this.onTap = onTap;             // a single tap: (clientX, clientY)
    this.onDoubleTap = onDoubleTap; // a double-tap, also while locked
    this.tapTimer = 0;
    this.locked = false;            // true: no spinning by hand (taps and sideways swipes)
    this.pointer = null;
    this.lastTap = 0;

    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.up(e, true));
    el.addEventListener('lostpointercapture', (e) => this.up(e, true));
  }

  // Radians per pixel: a swipe across a phone screen is close to one turn.
  get gain() {
    return TAU / (Math.min(this.el.clientWidth || 400, 640) * 1.1);
  }

  down(e) {
    if (this.pointer) return;                    // first finger only, for now
    this.pointer = {
      id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, t0: e.timeStamp,
      swiping: false, vertical: false, samples: [{ x: e.clientX, t: e.timeStamp }],
    };
    try { this.el.setPointerCapture(e.pointerId); } catch {}
  }

  move(e) {
    const p = this.pointer;
    if (!p || e.pointerId !== p.id) return;
    if (p.vertical) return;
    if (!p.swiping) {
      const dx = e.clientX - p.x0, dy = e.clientY - p.y0;
      if (Math.abs(dy) >= VERTICAL && Math.abs(dy) > Math.abs(dx) * 1.3) {
        p.vertical = true;                       // one vertical swipe = one step
        this.onVertical?.(dy < 0 ? 1 : -1);
        return;
      }
      if (this.locked) return;
    }
    if (!p.swiping && Math.abs(e.clientX - p.x0) < DEAD_ZONE) return;
    if (!p.swiping) {
      p.swiping = true;
      p.x = e.clientX;                           // start without a jump
      this.mode = 'drag';
      this.vel = 0;
      this.onSwipe?.();
    }
    this.angle += (e.clientX - p.x) * this.gain;
    p.x = e.clientX;
    p.samples.push({ x: e.clientX, t: e.timeStamp });
    while (p.samples.length > 2 && e.timeStamp - p.samples[0].t > 90) p.samples.shift();
  }

  up(e, cancelled = false) {
    const p = this.pointer;
    if (!p || e.pointerId !== p.id) return;
    this.pointer = null;

    if (!p.swiping) {
      if (!cancelled && !p.vertical && e.timeStamp - p.t0 < TAP_TIME) this.tap(e.timeStamp, e.clientX, e.clientY);
      return;
    }

    // Flick speed from the last ~90 ms of movement.
    const a = p.samples[0], b = p.samples[p.samples.length - 1];
    const dt = (b.t - a.t) / 1000;
    let v = dt > 0.008 ? ((b.x - a.x) * this.gain) / dt : 0;
    if (e.timeStamp - b.t > 80) v = 0;           // finger stopped before lifting
    v = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, v));
    this.glideTo(this.nearestFace(this.angle + v * LEAD), v);
  }

  tap(t, x, y) {
    clearTimeout(this.tapTimer);
    if (t - this.lastTap < DOUBLE_TAP) {
      this.lastTap = 0;
      if (this.onDoubleTap) this.onDoubleTap(x, y);
      else if (!this.locked) this.flip();
    } else {
      this.lastTap = t;
      if (this.onTap) this.tapTimer = setTimeout(() => this.onTap(x, y), DOUBLE_TAP);
    }
  }

  // Half a turn to the other side: dir 1 the way a swipe to the right
  // turns him, -1 the other way.
  flip(dir = 1) {
    const base = this.mode === 'glide' ? this.target : this.nearestFace(this.angle);
    this.glideTo(base + dir * Math.PI, this.vel);
  }

  // Turn to a side, 'front' or 'back' (half a turn), the shortest way.
  face(side) {
    if (this.mode === 'drag') return;
    const off = side === 'back' ? Math.PI : 0;
    // from where a glide is going, so a turn already under way (an arrow's)
    // keeps its way round
    const from = this.mode === 'glide' ? this.target : this.angle;
    const to = Math.round((from - off) / TAU) * TAU + off;
    if (Math.abs(this.angle - to) < 0.01 && this.mode === 'rest') return;
    if (this.mode === 'glide' && Math.abs(this.target - to) < 0.01) return;
    this.glideTo(to, this.vel);
  }

  // Which side faces the camera now (or will, once a glide lands).
  get facing() {
    const a = this.mode === 'glide' ? this.target : this.angle;
    const r = ((a % TAU) + TAU) % TAU;
    return Math.abs(r - Math.PI) < Math.PI / 2 ? 'back' : 'front';
  }

  // One full turn, landing on the front: a small celebration.
  twirl() {
    const front = Math.round(this.angle / TAU) * TAU;
    this.glideTo(front + TAU, this.vel);
  }

  nearestFace(a) {
    return Math.round(a / Math.PI) * Math.PI;
  }

  glideTo(target, v) {
    this.target = target;
    this.vel = v;
    this.mode = 'glide';
  }

  update(dt) {
    if (this.mode !== 'glide') return;
    const d = this.target - this.angle;
    this.vel += (OMEGA * OMEGA * d - 2 * OMEGA * this.vel) * dt;
    this.angle += this.vel * dt;
    if (Math.abs(d) < 0.01 && Math.abs(this.vel) < 0.15) {
      // Keep the number small so it never drifts after many spins.
      this.angle = this.target = ((this.target % TAU) + TAU) % TAU;
      this.vel = 0;
      this.mode = 'rest';
      this.onSettle?.(this.angle);
    }
  }
}

// Sound: a casino's clicks, clinks and bells, made on the spot with Web
// Audio (no sound files). Each event in the game has its own:
//
//   tick     the character spinning past a notch, like a prize wheel
//   land     he comes to rest
//   chip     a chip clacks as the strip moves to the next piece
//   blip     the strip moves to another part
//   coin     a piece locked in: a coin drops in
//   jackpot  a full set: a little fanfare, a bell, a shower of coins
//   flick    the tee's colour changes, a card flicked
//   whoosh   he turns round
//   ding     a question ("Add a back?"), and the switch turning sound on
//   charge   holding to order: a rising whirr while the hold runs
//   kaching  the order placed: a till's bell and drawer
//   ticket   a credit ticket printed and torn off
//   type     his speech bubble typing, a soft blip every other letter
//   scene    a new scene
//
// Browsers only let a page make sound after a tap or a key, and count only
// the end of a tap (the finger lifting, the click), not its start: the
// audio starts then, and any later tap starts it again if the phone
// stopped it (a call, Siri, another app). On iPhones it plays even with
// the silent switch on: most phones are on silent, and the sound would
// never be heard. The cost: music from another app pauses while the sound
// is on. The Sound switch turns it off and lets the music go on; it's
// remembered on the device.
const KEY = 'tm.sound';

export function createSound(button, { store }) {
  let on = store.get(KEY) !== 'off';
  let ctx = null, out = null, noiseBuf = null;
  let lastTick = 0;

  // Safari 16.4+: 'playback' plays through the silent switch; 'auto' leaves
  // other apps' music alone while the sound is off.
  const session = () => {
    try { if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'auto'; } catch { /* fine */ }
  };
  session();

  function start() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (ctx || !Context) return;
    try {
      ctx = new Context({ latencyHint: 'interactive' });
    } catch {
      try { ctx = new Context(); } catch { return; }   // older Safari takes no options
    }
    // everything through a gentle limiter, so stacked sounds never clip
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.ratio.value = 8;
    limit.attack.value = 0.002;
    limit.release.value = 0.12;
    out = ctx.createGain();
    out.gain.value = 0.55;
    out.connect(limit).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  // Within a tap or a key: start the audio, or start it again ('suspended',
  // or 'interrupted' on iPhones). A silent sound played right away is what
  // older iPhones need to let the rest through.
  const unlock = () => {
    if (!on) return;
    start();
    if (!ctx || ctx.state === 'running') return;
    ctx.resume().catch(() => {});
    try {
      const s = ctx.createBufferSource();
      s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      s.connect(ctx.destination);
      s.start(0);
    } catch { /* fine */ }
  };
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    addEventListener(ev, unlock, { capture: true, passive: true });
  }
  // Back from another app: try at once (a tap will, if this can't).
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && on && ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  });

  const ready = () => on && ctx && ctx.state === 'running';

  // ---------- the building blocks ----------

  // A tone: a wave from `freq` (gliding to `to`), shaped by a fast attack
  // and an exponential fall over `dur` seconds, `at` seconds from now.
  function tone({ type = 'sine', freq, to = freq, dur = 0.1, gain = 0.2, at = 0, attack = 0.003 }) {
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // A burst of noise through a filter: clicks, clacks, rattles, swishes.
  function noise({ dur = 0.03, gain = 0.2, at = 0, type = 'bandpass', freq = 3000, q = 1, to = freq }) {
    const t = ctx.currentTime + at;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (to !== freq) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  // A struck metal bell: partials that aren't whole multiples, the high
  // ones dying first.
  function bell(freq, { dur = 0.8, gain = 0.18, at = 0 } = {}) {
    [[1, 1], [2.76, 0.5], [5.4, 0.28], [8.93, 0.14]].forEach(([m, k], i) => {
      if (freq * m > ctx.sampleRate * 0.45) return;          // above what can be heard (or played)
      tone({ freq: freq * m, dur: dur / (1 + i * 0.8), gain: gain * k, at, attack: 0.002 });
    });
  }

  // A coin: a small bright bell, and a second, quieter strike as it bounces.
  function coin(at = 0, pitch = 2600 + Math.random() * 900, gain = 0.12) {
    bell(pitch, { dur: 0.32, gain, at });
    bell(pitch * 1.06, { dur: 0.2, gain: gain * 0.45, at: at + 0.06 + Math.random() * 0.03 });
    noise({ dur: 0.012, gain: gain * 0.8, at, freq: 6000, q: 2 });
  }

  // ---------- the sounds ----------

  const SOUNDS = {
    tick() {
      noise({ dur: 0.012, gain: 0.22, freq: 3200, q: 7 });
      tone({ type: 'square', freq: 1700, dur: 0.012, gain: 0.025 });
    },
    land() {
      noise({ dur: 0.05, gain: 0.25, type: 'lowpass', freq: 1200 });
      tone({ freq: 190, to: 120, dur: 0.09, gain: 0.25 });
    },
    chip() {
      noise({ dur: 0.016, gain: 0.32, freq: 4200, q: 3 });
      noise({ dur: 0.014, gain: 0.2, freq: 5200, q: 4, at: 0.028 });
      tone({ freq: 2500 + Math.random() * 200, dur: 0.03, gain: 0.04 });
    },
    blip() {
      tone({ type: 'square', freq: 660, to: 990, dur: 0.07, gain: 0.05 });
    },
    coin() {
      noise({ dur: 0.04, gain: 0.12, freq: 1800, q: 1.5 });     // into the slot
      coin(0.05, 2900);
      coin(0.16, 3150, 0.07);
    },
    jackpot() {
      [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
        tone({ type: 'square', freq: f, dur: 0.12, gain: 0.05, at: i * 0.085 });
        tone({ type: 'triangle', freq: f / 2, dur: 0.14, gain: 0.08, at: i * 0.085 });
      });
      bell(2093, { dur: 1.2, gain: 0.16, at: 0.36 });
      bell(2637, { dur: 1.0, gain: 0.1, at: 0.36 });
      for (let i = 0; i < 16; i++) coin(0.45 + Math.random() * 0.9, undefined, 0.06 + Math.random() * 0.05);
    },
    flick() {
      noise({ dur: 0.035, gain: 0.18, type: 'highpass', freq: 2400 });
      tone({ freq: 900, to: 1400, dur: 0.05, gain: 0.03 });
    },
    whoosh() {
      noise({ dur: 0.32, gain: 0.16, freq: 380, to: 2200, q: 1.2 });
    },
    ding() {
      bell(1568, { dur: 0.7, gain: 0.14 });
    },
    kaching() {
      noise({ dur: 0.06, gain: 0.28, freq: 1500, q: 1.2 });               // the key
      tone({ freq: 110, to: 70, dur: 0.12, gain: 0.3, at: 0.02 });         // the drawer's thud
      noise({ dur: 0.12, gain: 0.12, freq: 4000, q: 0.8, at: 0.05 });     // its rattle
      bell(2093, { dur: 1.1, gain: 0.18, at: 0.09 });                      // the bell
      bell(2637, { dur: 0.9, gain: 0.12, at: 0.09 });
      for (let i = 0; i < 7; i++) coin(0.25 + Math.random() * 0.5, undefined, 0.05);
    },
    ticket() {
      for (let i = 0; i < 7; i++) noise({ dur: 0.01, gain: 0.14, freq: 2600, q: 5, at: i * 0.028 });
      noise({ dur: 0.09, gain: 0.16, type: 'highpass', freq: 1500, to: 5000, at: 0.22 });   // torn off
    },
    type() {
      tone({ type: 'square', freq: 1100 + Math.random() * 400, dur: 0.018, gain: 0.018 });
    },
    scene() {
      tone({ type: 'square', freq: 440, to: 330, dur: 0.08, gain: 0.04 });
      noise({ dur: 0.05, gain: 0.08, type: 'lowpass', freq: 900, at: 0.02 });
    },
  };

  // A sound that fails never breaks what asked for it.
  function play(name) {
    if (!ready()) return;
    const now = performance.now();
    if (name === 'tick') {                    // at most one notch per 45 ms
      if (now - lastTick < 45) return;
      lastTick = now;
    }
    try { SOUNDS[name]?.(); } catch { /* fine */ }
  }

  // Holding to order: a whirr rising over `ms`. Returns a stop() for when
  // the finger lets go too soon (the order's own sound follows otherwise).
  function charge(ms) {
    if (!ready()) return () => {};
    try { return whirr(ms); } catch { return () => {}; }
  }
  function whirr(ms) {
    const t = ctx.currentTime, end = t + ms / 1000;
    const o = ctx.createOscillator(), lfo = ctx.createOscillator(), depth = ctx.createGain(), g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(720, end);
    lfo.frequency.setValueAtTime(9, t);
    lfo.frequency.linearRampToValueAtTime(22, end);
    depth.gain.value = 18;
    lfo.connect(depth).connect(o.frequency);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(3200, end);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.06);
    g.gain.setValueAtTime(0.05, end - 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(f).connect(g).connect(out);
    o.start(t); lfo.start(t);
    o.stop(end + 0.05); lfo.stop(end + 0.05);
    return () => {
      try {
        const n = ctx.currentTime;
        g.gain.cancelScheduledValues(n);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), n);
        g.gain.exponentialRampToValueAtTime(0.0001, n + 0.06);
        o.stop(n + 0.08); lfo.stop(n + 0.08);
      } catch { /* already stopped */ }
    };
  }

  // ---------- the switch ----------
  function show() {
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? 'Sound on' : 'Sound off');
  }
  // Off: the audio stops altogether, so other apps' music can play.
  button.addEventListener('click', () => {
    on = !on;
    store.set(KEY, on ? 'on' : 'off');
    show();
    session();
    if (on) { unlock(); setTimeout(() => play('ding'), 30); } else ctx?.suspend().catch(() => {});
  });
  show();

  return { play, charge, get on() { return on; }, get state() { return ctx?.state ?? 'none'; } };
}

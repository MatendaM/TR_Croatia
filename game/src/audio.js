// Procedural sound engine for the Krka game: everything is synthesised with Web Audio.
// Nothing here throws; if Web Audio is missing every method is a no-op.

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp01 = (x) => Math.max(0, Math.min(1, x || 0));
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Short original pieces. Notes are [start, length, midi] in units of `u` seconds.
// p = plucked melody, b = bell tones, l = soft bass.
const PIECES = {
  // 6/8, G major, eighth note = 0.2 s, 8 bars (about 9.6 s)
  theme: {
    u: 0.2,
    p: [
      [0, 2, 71], [2, 1, 74], [3, 3, 79], [6, 2, 78], [8, 1, 76], [9, 3, 74],
      [12, 2, 72], [14, 1, 74], [15, 1, 76], [16, 1, 74], [17, 1, 72], [18, 3, 71], [21, 3, 69],
      [24, 2, 67], [26, 1, 71], [27, 1, 74], [28, 2, 72], [30, 2, 76], [32, 1, 74], [33, 1, 72],
      [34, 2, 71], [36, 2, 69], [38, 1, 72], [39, 1, 74], [40, 2, 78], [42, 6, 79],
    ],
    l: [
      [0, 3, 43], [3, 3, 50], [6, 3, 50], [9, 3, 57], [12, 3, 48], [15, 3, 55], [18, 3, 50], [21, 3, 57],
      [24, 3, 43], [27, 3, 50], [30, 3, 48], [33, 3, 55], [36, 3, 50], [39, 3, 57], [42, 6, 43],
    ],
  },
  // 2.5 s rising figure in C major
  fanfare: {
    u: 1,
    p: [
      [0, 0.2, 72], [0.15, 0.2, 76], [0.3, 0.2, 79], [0.45, 0.35, 84],
      [0.8, 0.2, 79], [0.95, 0.2, 84], [1.1, 0.2, 88], [1.25, 1.2, 91],
    ],
    l: [[0, 0.7, 48], [0.8, 0.4, 55], [1.25, 1.2, 48]],
  },
  // about 4.5 s: wandering bells in A minor-ish, resolving to A major
  seal: {
    u: 1,
    b: [[0, 1.6, 69], [0.7, 1.6, 75], [1.5, 1.4, 72], [2.7, 1.8, 73], [3.0, 1.8, 76], [3.3, 1.6, 81]],
    p: [[1.2, 0.5, 57], [2.0, 0.4, 64], [2.7, 0.5, 61], [3.0, 0.5, 64], [3.3, 1.2, 69]],
    l: [[0, 2.6, 45], [2.7, 2.0, 45]],
  },
};

export function createAudio() {
  const audio = {
    muted: false,
    unlock() {}, setMuted(b) { audio.muted = !!b; }, update() {}, play() {}, music() {},
    debug: () => ({ state: 'none', rms: 0, peak: 0 }),
  };
  try { setup(audio); } catch (e) { /* keep the no-op methods */ }
  return audio;
}

function setup(audio) {
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return;

  let ctx = null, now = 0;
  let master, an, anBuf;
  const bufs = {}, g = {}, L = {};
  let nextBird = 0, curMusic = null;
  const last = {};

  // ---------- small helpers ----------
  const gain = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const filt = (type, f, q = 1) => {
    const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n;
  };
  const to = (p, v, tc = 0.2) => p.setTargetAtTime(v, now, tc);
  const chain = (nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); };
  const osc = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
  // slow modulator: sine LFO scaled by depth, added to an AudioParam
  const lfo = (f, depth, param) => { const o = osc('sine', f), d = gain(depth); o.connect(d); d.connect(param); return o; };

  function makeNoise(type, secs) {
    const n = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let l = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'white') d[i] = w * 0.8;
      else if (type === 'brown') { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; }
      else { // pink (Paul Kellet)
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      }
    }
    return b;
  }
  const loopNoise = (type) => {
    const s = ctx.createBufferSource(); s.buffer = bufs[type]; s.loop = true; s.start(0, Math.random() * 2); return s;
  };
  // noise source -> filters -> gain -> out; returns the output gain (starts silent)
  const layer = (type, filters, out) => {
    const o = gain(0); chain([loopNoise(type), ...filters, o]); o.connect(out); return o;
  };

  // percussive envelope without ever touching 0 (exponential ramps need > 0)
  function env(e, t0, atk, peak, dur) {
    e.gain.setValueAtTime(0.0001, t0);
    e.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + atk);
    e.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(dur, atk + 0.01));
  }
  // o: { type, g, atk, f2, lp, det, out }
  function tone(f, t0, dur, o = {}) {
    const s = ctx.createOscillator(), e = gain(0.0001);
    s.type = o.type || 'sine'; s.frequency.setValueAtTime(f, t0); s.detune.value = o.det || 0;
    if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t0 + dur);
    env(e, t0, o.atk || 0.005, o.g ?? 0.2, dur);
    if (o.lp) { const l = filt('lowpass', o.lp); s.connect(l); l.connect(e); } else s.connect(e);
    e.connect(o.out || g.sfx);
    s.start(t0); s.stop(t0 + dur + 0.05);
  }
  // o: { src, ft, f1, f2, q, g, atk, out }
  function nz(t0, dur, o) {
    const s = ctx.createBufferSource(), f = filt(o.ft || 'bandpass', o.f1, o.q || 1), e = gain(0.0001);
    s.buffer = bufs[o.src || 'white'];
    f.frequency.setValueAtTime(o.f1, t0);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t0 + dur);
    env(e, t0, o.atk || 0.005, o.g ?? 0.3, dur);
    chain([s, f, e, o.out || g.sfx]);
    s.start(t0, Math.random() * 0.4, dur + 0.05); // buffer is 3 s, so offset + dur always fits
  }

  // ---------- graph construction (called once from unlock) ----------
  function build() {
    ctx = new AC();
    for (const t of ['white', 'pink', 'brown']) bufs[t] = makeNoise(t, 3);

    master = gain(audio.muted ? 0 : 0.8);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -8; comp.knee.value = 8; comp.ratio.value = 6;
    comp.attack.value = 0.004; comp.release.value = 0.25;
    master.connect(comp); comp.connect(ctx.destination);
    an = ctx.createAnalyser(); an.fftSize = 2048; anBuf = new Float32Array(an.fftSize); comp.connect(an);
    const levels = { amb: 1, eng: 1, sfx: 0.9, mus: 0.8 };
    for (const k in levels) { g[k] = gain(levels[k]); g[k].connect(master); }

    // lapping water, wobbling slowly
    const wob = gain(0.7); lfo(0.3, 0.3, wob.gain);
    L.water = layer('brown', [filt('lowpass', 600), wob], g.amb);
    // rapids
    const rf = filt('bandpass', 1200, 0.6); lfo(0.13, 500, rf.frequency);
    L.rapids = layer('pink', [rf], g.amb);
    // waterfall: rumble + hiss
    L.fallsLow = layer('brown', [filt('lowpass', 250)], g.amb);
    L.fallsHi = layer('white', [filt('highpass', 1500)], g.amb);
    // cicadas: narrow noise band, pulsed ~8 Hz, slowly swelling
    const pulse = gain(0.5); lfo(8, 0.5, pulse.gain);
    const swell = gain(0.6); lfo(0.15, 0.4, swell.gain);
    L.cicada = layer('white', [filt('bandpass', 5500, 4), pulse, swell], g.amb);
    // wind, always there
    const wind = gain(0.05); lfo(0.05, 0.03, wind.gain);
    const windOut = gain(1); chain([loopNoise('pink'), filt('lowpass', 400), wind, windOut]); windOut.connect(g.amb);
    // hull water
    L.hull = layer('pink', [filt('bandpass', 900, 0.7)], g.amb);

    // car: two detuned saws + sub through a lowpass
    L.car = { lp: filt('lowpass', 500), out: gain(0), o: [osc('sawtooth', 60), osc('sawtooth', 60), osc('sine', 30)] };
    L.car.o[1].detune.value = 9;
    [0.5, 0.5, 0.6].forEach((v, i) => { const m = gain(v); L.car.o[i].connect(m); m.connect(L.car.lp); });
    chain([L.car.lp, L.car.out, g.eng]);
    // moto: square + saw through a bandpass
    L.moto = { bp: filt('bandpass', 900, 0.8), out: gain(0), o: [osc('square', 120), osc('sawtooth', 120)] };
    [0.3, 0.4].forEach((v, i) => { const m = gain(v); L.moto.o[i].connect(m); m.connect(L.moto.bp); });
    chain([L.moto.bp, L.moto.out, g.eng]);
    // boat: 55 Hz sine + brown noise, amplitude-pulsed putt-putt
    const bmix = gain(1), pulseB = gain(0.5), nG = gain(0.4);
    L.boatLfo = lfo(10, 0.5, pulseB.gain);
    const sine = osc('sine', 55), sG = gain(0.8); chain([sine, sG, bmix]);
    chain([loopNoise('brown'), nG, bmix]);
    L.boat = { lp: filt('lowpass', 350), out: gain(0) };
    chain([bmix, pulseB, L.boat.lp, L.boat.out, g.eng]);
  }

  // car/moto pitch: pretend gearbox, rpm drops back at each shift
  function rpm(speed, top, gears, throttle) {
    const span = top / gears, gr = Math.min(gears - 1, Math.floor(speed / span));
    const r = Math.min(1, (speed - gr * span) / span);
    return Math.min(1, 0.3 + 0.55 * r + 0.04 * gr + 0.12 * throttle);
  }

  function chirp(nat) {
    const t0 = ctx.currentTime + 0.05, n = 2 + Math.floor(Math.random() * 3), base = rnd(2000, 3600);
    for (let i = 0; i < n; i++) {
      const f = base * rnd(0.9, 1.25), up = Math.random() < 0.6;
      tone(f, t0 + i * rnd(0.11, 0.16), 0.09, { f2: Math.min(4500, f * (up ? 1.3 : 0.75)), g: 0.03 + 0.04 * nat, atk: 0.015, out: g.amb });
    }
  }

  // ---------- per-frame control ----------
  audio.update = (dt, s) => {
    if (!ctx || !s) return;
    now = ctx.currentTime;
    const mode = s.mode, sp = s.speed || 0, th = clamp01(s.throttle);
    to(L.water.gain, clamp01(s.water) * 0.16);
    to(L.rapids.gain, clamp01(s.rapids) * 0.6);
    to(L.fallsLow.gain, clamp01(s.falls) * 0.55);
    to(L.fallsHi.gain, clamp01(s.falls) * 0.1);
    const nat = clamp01(s.nature);
    to(L.cicada.gain, nat * 0.14, 0.4);
    const waterMode = mode === 'boat' || mode === 'canoe';
    to(L.hull.gain, waterMode ? clamp01(sp / (mode === 'boat' ? 13 : 6)) * 0.3 : 0, 0.25);

    const car = mode === 'car', moto = mode === 'moto', boat = mode === 'boat';
    to(L.car.out.gain, car ? 0.1 + 0.08 * th : 0, 0.15);
    to(L.moto.out.gain, moto ? 0.22 + 0.16 * th : 0, 0.15);
    to(L.boat.out.gain, boat ? 0.17 + 0.1 * th : 0, 0.2);
    if (car) {
      const f = 30 + rpm(sp, 27, 4, th) * 90;
      L.car.o[0].frequency.setTargetAtTime(f, now, 0.08); L.car.o[1].frequency.setTargetAtTime(f, now, 0.08);
      L.car.o[2].frequency.setTargetAtTime(f / 2, now, 0.08);
      to(L.car.lp.frequency, 350 + th * 900 + sp * 15, 0.15);
    } else if (moto) {
      const f = 55 + rpm(sp, 34, 5, th) * 230;
      L.moto.o[0].frequency.setTargetAtTime(f, now, 0.07); L.moto.o[1].frequency.setTargetAtTime(f, now, 0.07);
      to(L.moto.bp.frequency, 600 + rpm(sp, 34, 5, th) * 1400 + th * 500, 0.15);
    } else if (boat) {
      L.boatLfo.frequency.setTargetAtTime(10 + 16 * clamp01(sp / 13), now, 0.2);
      to(L.boat.lp.frequency, 300 + 100 * th, 0.2);
    }

    // sparse birdsong, scheduled on the audio clock
    if (nat > 0.3) {
      if (nextBird === 0) nextBird = now + rnd(1, 3);
      if (now >= nextBird) { chirp(nat); nextBird = now + rnd(3, 9); }
    }
  };

  // ---------- one-shots ----------
  const SFX = {
    step: (o, t) => nz(t, 0.1, { ft: 'lowpass', f1: rnd(250, 420), f2: 120, src: 'brown', g: 0.75, atk: 0.008, out: o }),
    stepWood: (o, t) => {
      const f = rnd(180, 260);
      nz(t, 0.07, { f1: f * 2, q: 5, g: 0.5, out: o, src: 'pink' });
      tone(f, t, 0.09, { f2: f * 0.7, g: 0.35, out: o });
    },
    swim: (o, t) => nz(t, 0.5, { src: 'pink', f1: 500, f2: 900, q: 1.2, g: 0.42, atk: 0.12, out: o }),
    paddle: (o, t) => {
      tone(320, t, 0.12, { f2: 110, g: 0.3, out: o });
      nz(t + 0.03, 0.35, { src: 'pink', f1: 1800, f2: 400, q: 1, g: 0.3, atk: 0.06, out: o });
    },
    splash: (o, t) => {
      nz(t, 0.5, { src: 'white', f1: 2200, f2: 600, q: 0.8, g: 0.35, atk: 0.02, out: o });
      nz(t, 0.35, { src: 'brown', ft: 'lowpass', f1: 700, f2: 250, g: 0.4, out: o });
    },
    bump: (o, t) => {
      tone(95, t, 0.3, { f2: 45, g: 0.6, out: o });
      nz(t, 0.15, { src: 'brown', ft: 'lowpass', f1: 300, g: 0.5, out: o });
    },
    door: (o, t) => {
      tone(150, t, 0.12, { f2: 75, g: 0.4, out: o });
      nz(t, 0.08, { src: 'brown', ft: 'lowpass', f1: 600, g: 0.35, out: o });
    },
    click: (o, t) => tone(1800, t, 0.03, { type: 'triangle', g: 0.15, out: o }),
    objective: (o, t) => {
      tone(523.25, t, 0.6, { g: 0.22, out: o });
      tone(783.99, t + 0.16, 0.8, { g: 0.22, out: o });
      tone(1567.98, t + 0.16, 0.5, { g: 0.04, out: o });
    },
    stone: (o, t) => {
      nz(t, 0.12, { src: 'brown', ft: 'lowpass', f1: 400, g: 0.4, out: o });
      tone(1174.7, t + 0.02, 1.2, { g: 0.1, out: o });
      tone(1568, t + 0.02, 0.8, { g: 0.05, out: o });
    },
    jam: (o, t) => {
      tone(110, t, 0.28, { type: 'sawtooth', f2: 70, lp: 400, g: 0.3, out: o });
      nz(t, 0.08, { src: 'brown', ft: 'lowpass', f1: 300, g: 0.3, out: o });
    },
    success: (o, t) => [523.25, 659.25, 783.99].forEach((f, i) => {
      tone(f, t + i * 0.12, 0.7, { type: 'triangle', g: 0.2, out: o });
      tone(f * 2, t + i * 0.12, 0.4, { g: 0.05, out: o });
    }),
    sluice: (o, t) => {
      tone(70, t, 0.4, { type: 'sawtooth', f2: 100, lp: 350, g: 0.15, atk: 0.1, out: o });
      nz(t, 0.4, { src: 'pink', f1: 400, f2: 700, q: 4, g: 0.12, atk: 0.1, out: o });
      for (let i = 0; i < 5; i++) nz(t + 0.3 + i * 0.08, 0.025, { f1: 2500, q: 3, g: 0.45, out: o });
    },
    flame: (o, t) => {
      nz(t, 0.9, { src: 'pink', ft: 'lowpass', f1: 250, f2: 1700, g: 0.3, atk: 0.08, out: o });
      tone(196, t + 0.05, 0.6, { type: 'triangle', f2: 294, g: 0.05, out: o });
    },
    slab: (o, t) => {
      nz(t, 2.5, { src: 'brown', ft: 'lowpass', f1: 170, f2: 330, g: 0.6, atk: 0.3, out: o });
      tone(55, t, 3, { type: 'sawtooth', f2: 46, lp: 160, g: 0.14, atk: 0.3, out: o });
      nz(t + 3, 0.15, { src: 'brown', ft: 'lowpass', f1: 300, g: 0.5, out: o });
    },
    speedboat: (o, t) => {
      tone(58, t, 7, { type: 'sawtooth', f2: 150, lp: 520, g: 0.16, atk: 0.5, out: o });
      nz(t, 2.5, { src: 'pink', ft: 'lowpass', f1: 400, f2: 1300, g: 0.12, atk: 0.5, out: o });
    },
    veil: (o, t) => nz(t, 2.5, { src: 'pink', ft: 'lowpass', f1: 2500, f2: 150, g: 0.4, atk: 0.1, out: o }),
    beep: (o, t) => tone(660, t, 0.15, { g: 0.25, atk: 0.01, out: o }),
    go: (o, t) => {
      tone(990, t, 0.5, { g: 0.28, atk: 0.01, out: o });
      tone(1980, t, 0.3, { g: 0.05, out: o });
    },
    gate: (o, t) => {
      tone(1318.5, t, 0.35, { g: 0.2, out: o });
      tone(1975.5, t, 0.2, { g: 0.07, out: o });
    },
    miss: (o, t) => {
      tone(330, t, 0.13, { type: 'sawtooth', lp: 900, g: 0.18, out: o });
      tone(247, t + 0.12, 0.2, { type: 'sawtooth', lp: 900, g: 0.18, out: o });
    },
    finish: (o, t) => [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      const long = i === 4;
      tone(f, t + i * 0.09, long ? 0.7 : 0.25, { type: 'triangle', g: 0.2, out: o });
      if (long) tone(f * 2, t + i * 0.09, 0.4, { g: 0.05, out: o });
    }),
  };
  const MIN_GAP = { step: 0.06, stepWood: 0.06, click: 0.03 };

  audio.play = (name, opts) => {
    if (!ctx || !SFX[name]) return;
    now = ctx.currentTime;
    if (now - (last[name] ?? -1) < (MIN_GAP[name] || 0.04)) return;
    last[name] = now;
    const out = gain(opts && opts.gain != null ? opts.gain : 1);
    out.connect(g.sfx);
    SFX[name](out, now + 0.005);
  };

  // ---------- music ----------
  // mandolin-like pluck: detuned triangle pair; long notes get a quick tremolo of re-picks
  function pluck(f, t0, dur, out) {
    const hit = (t, d, v) => {
      for (const det of [-5, 5]) tone(f, t, d, { type: 'triangle', det, lp: 3200, g: v, atk: 0.004, out });
      tone(f * 2, t, d * 0.4, { g: v * 0.25, atk: 0.004, out });
    };
    hit(t0, Math.min(dur + 0.2, 0.9), 0.11);
    if (dur > 0.5) for (let t = 0.12; t < dur - 0.1; t += 0.1) hit(t0 + t, 0.25, 0.04);
  }
  function bell(f, t0, dur, out) {
    tone(f, t0, dur + 0.5, { g: 0.1, atk: 0.003, out });
    tone(f * 2.76, t0, dur * 0.5, { g: 0.03, atk: 0.003, out });
    tone(f * 5.4, t0, 0.2, { g: 0.015, atk: 0.003, out });
  }
  const bass = (f, t0, dur, out) => tone(f, t0, dur, { type: 'triangle', g: 0.16, atk: 0.02, out });

  audio.music = (name) => {
    const P = PIECES[name];
    if (!ctx || !P) return;
    now = ctx.currentTime;
    if (curMusic) {
      const old = curMusic;
      old.gain.setTargetAtTime(0, now, 0.1);
      setTimeout(() => { try { old.disconnect(); } catch (e) { /* already gone */ } }, 1500);
    }
    const bus = (curMusic = gain(1)), t0 = now + 0.05;
    bus.connect(g.mus);
    const voices = { p: pluck, b: bell, l: bass };
    for (const v in voices) for (const [t, d, m] of P[v] || []) voices[v](midi(m), t0 + t * P.u, d * P.u, bus);
  };

  // ---------- master, debug, unlock ----------
  audio.setMuted = (b) => {
    audio.muted = !!b;
    if (!ctx) return;
    now = ctx.currentTime;
    to(master.gain, audio.muted ? 0 : 0.8, 0.03);
  };

  audio.debug = () => {
    if (!ctx) return { state: 'none', rms: 0, peak: 0 };
    an.getFloatTimeDomainData(anBuf);
    let sum = 0, peak = 0;
    for (let i = 0; i < anBuf.length; i++) { const v = Math.abs(anBuf[i]); sum += v * v; if (v > peak) peak = v; }
    return { state: ctx.state, rms: Math.sqrt(sum / anBuf.length), peak };
  };

  audio.unlock = () => {
    try {
      if (!ctx) build();
      if (ctx.state === 'suspended') { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); }
    } catch (e) { ctx = null; }
  };

  // Guard the public methods: an unexpected failure must never reach the game loop.
  for (const k of ['update', 'play', 'music', 'setMuted', 'unlock']) {
    const fn = audio[k];
    audio[k] = (...a) => { try { return fn(...a); } catch (e) { /* ignore */ } };
  }
}

// The drum sounds. None of them is a recording: every hit is worked out sample by sample from how the real thing
// behaves. A drumhead rings at a handful of unrelated pitches that sag as the head settles after the stick
// stretches it. A snare's wires buzz in time with the bottom head. A cymbal is a few hundred partials whose top end
// blooms a moment after the hit. A shaker is a couple of thousand beads knocking about.
//
// Each sound is rendered once at startup, a few times over: at different strengths (velocity layers; a ghost note
// is a different sound from a rimshot, not just a quieter one) and with small differences each time (takes, so
// sixteen hats in a row don't sound like a machine gun). The engine picks a take per hit.
//
// It's plain math on Float32Arrays, so it runs in a worker, on the page, or in node for the tests.

const TAU = Math.PI * 2;

// A seeded random number generator (mulberry32), so a seed always makes the same take
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Building blocks ----
const buf = (sr, seconds) => new Float32Array(Math.round(sr * seconds));

// Add a ringing partial into `out`: frequency f, amplitude a, fading to -60 dB over t60 seconds. Options: `from`, a
// start time; `phase`; `rise`, a time constant to swell in over (a cymbal's top end blooms after the hit); `bend`
// and `tau`, a pitch that starts (1 + bend) times higher and sags back with time constant tau (a drumhead
// stretched by the stick).
function ring(out, sr, f, a, t60, o = {}) {
  if (f >= sr * 0.48 || a === 0) return;
  const start = Math.round((o.from || 0) * sr), decay = Math.pow(0.001, 1 / (t60 * sr));
  const end = Math.min(out.length, start + Math.ceil(Math.log(1e-5 / Math.abs(a)) / Math.log(decay)));
  if (o.bend) {
    const k = Math.exp(-1 / (o.tau * sr));
    let ph = o.phase || 0, g = a, b = o.bend;
    for (let i = start; i < end; i++) { out[i] += g * Math.sin(ph); ph += TAU * f * (1 + b) / sr; b *= k; g *= decay; }
    return;
  }
  // A phasor that turns a little and shrinks a little every sample: cheap enough for hundreds of partials
  const c = Math.cos(TAU * f / sr) * decay, s = Math.sin(TAU * f / sr) * decay;
  let re = a * Math.cos(o.phase || 0), im = a * Math.sin(o.phase || 0), t;
  if (o.rise) {
    const q = Math.exp(-1 / (o.rise * sr));
    let w = 1;
    for (let i = start; i < end; i++) { out[i] += im * (1 - w); w *= q; t = re * c - im * s; im = re * s + im * c; re = t; }
  } else for (let i = start; i < end; i++) { out[i] += im; t = re * c - im * s; im = re * s + im * c; re = t; }
}

// The stick or beater landing: a smooth bump `width` seconds wide
function pulse(out, sr, a, width, at = 0) {
  const n = Math.max(2, Math.round(width * sr)), s0 = Math.round(at * sr);
  for (let i = 0; i < n && s0 + i < out.length; i++) out[s0 + i] += a * (0.5 - 0.5 * Math.cos(TAU * i / n));
  return out;
}

// White noise shaped by an envelope (a function of time in seconds)
function noise(sr, seconds, r, env) {
  const x = buf(sr, seconds);
  for (let i = 0; i < x.length; i++) x[i] = (r() * 2 - 1) * env(i / sr);
  return x;
}
const decays = (tau) => (t) => Math.exp(-t / tau);
const swells = (attack, tau) => (t) => (1 - Math.exp(-t / attack)) * Math.exp(-t / tau);

// A biquad filter (the usual cookbook ones), run over a buffer in place
function filter(x, type, f, q, sr, db = 0) {
  const w = TAU * Math.min(f, sr * 0.45) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), A = Math.pow(10, db / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else { b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const x0 = x[i], y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x0; y2 = y1; y1 = y0; x[i] = y0;
  }
  return x;
}

// Scale a part so its loudness (RMS over its first `window` seconds) is 1, so parts can be mixed by ear
function unit(x, sr, window = 0.1) {
  const n = Math.min(x.length, Math.round(window * sr));
  let s = 0;
  for (let i = 0; i < n; i++) s += x[i] * x[i];
  const k = s ? 1 / Math.sqrt(s / n) : 0;
  for (let i = 0; i < x.length; i++) x[i] *= k;
  return x;
}
function add(out, x, g = 1, at = 0) {
  const s0 = Math.round(at);
  for (let i = 0; i < x.length && s0 + i < out.length; i++) out[s0 + i] += x[i] * g;
  return out;
}
// Tape-ish saturation: rounds the peaks, thickens the sound
function soft(x, drive) {
  const k = 1 / Math.tanh(drive);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) * k;
  return x;
}
function peak(x) { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p; }

// ---- The drums ----
// A round drumhead rings at these multiples of its lowest pitch (the zeros of the Bessel functions)
const HEAD = [1, 1.594, 2.136, 2.296, 2.653, 2.918, 3.156, 3.501, 3.6, 3.652, 4.06, 4.154];

// Above those, a drumhead has more and more modes, closer and closer together: a cloud of short rings between lo and
// hi that gives a real drum its crack (a drum with only its low modes sounds like a synth). The pitches belong to
// the drum (seed), so it's the same drum every hit; how hard each one rings changes by take.
function cloud(out, sr, r, seed, lo, hi, count, amp, t60, bend, tau) {
  const fr = seeded(seed);
  for (let k = 0; k < count; k++) {
    const f = lo * Math.pow(hi / lo, Math.sqrt(fr())), d = 0.5 + fr();
    ring(out, sr, f, amp * Math.sqrt(lo / f) * (0.3 + r()), t60 * d * Math.pow(lo / f, 0.3), { phase: r() * TAU, bend, tau });
  }
}

// Kick: a damped 22" head (a pillow inside, so the higher modes die fast) whose pitch sags after the beater stretches
// it; the front head answering a hair later; a puff of air from the port; the felt beater's click.
function kick(sr, v, r) {
  const head = buf(sr, 0.8), f0 = 50 * (1 + (r() - 0.5) * 0.015), stretch = 0.5 + 1.2 * v;
  ring(head, sr, f0, 1, 0.42 + 0.18 * v, { bend: stretch, tau: 0.014 });
  HEAD.slice(1, 7).forEach((m, i) => ring(head, sr, f0 * m, 0.4 / (i + 1.5) * (0.7 + 0.6 * r()), 0.12 / (1 + 0.35 * i), { bend: stretch * 0.6, tau: 0.01, phase: r() * TAU }));
  ring(head, sr, f0 * 1.03, 0.3, 0.6, { from: 0.0015, bend: stretch * 0.35, tau: 0.02 });
  cloud(head, sr, r, 5, 220, 3000, 24, 0.05 + 0.05 * v, 0.04, stretch * 0.3, 0.008);
  const air = filter(noise(sr, 0.08, r, decays(0.014)), 'lp', 140, 0.9, sr);
  const click = pulse(buf(sr, 0.03), sr, 1, 0.0013 - 0.0006 * v);
  add(click, noise(sr, 0.03, r, decays(0.0016)), 0.4);
  filter(click, 'hp', 700, 0.7, sr); filter(click, 'pk', 3500, 1.2, sr, 7); filter(click, 'lp', 5000 + 7000 * v, 0.7, sr);
  const x = add(unit(head, sr, 0.15), unit(air, sr, 0.04), 0.35);
  add(x, unit(click, sr, 0.004), 0.5 + 0.9 * v);
  soft(x, 0.45);
  return [filter(x, 'hp', 28, 0.7, sr)];
}

// Snare: a 14" head struck off-center (so every mode rings), a stick that's brighter the harder it lands, and the
// wires: noise and crackle that start a moment after the hit and buzz at the head's own pitch, because they slap
// against the bottom head every time it moves. Ghost notes are mostly wires. Full hits are rimshots.
function snare(sr, v, r) {
  const head = buf(sr, 0.6), f0 = 184 * (1 + (r() - 0.5) * 0.02);
  HEAD.forEach((m, i) => ring(head, sr, f0 * m, (i ? 0.8 / Math.sqrt(i + 1) : 1) * (0.6 + 0.8 * r()), 0.24 / (1 + 0.22 * i), { bend: 0.04 + 0.08 * v, tau: 0.02, phase: r() * TAU }));
  cloud(head, sr, r, 3, 600, 5000, 60, 0.18 + 0.12 * v, 0.09, 0.03 + 0.06 * v, 0.02);
  const stick = pulse(buf(sr, 0.03), sr, 1, 0.0008 - 0.0005 * v);
  add(stick, noise(sr, 0.03, r, decays(0.0018)), 0.5);
  filter(stick, 'hp', 1000, 0.7, sr); filter(stick, 'lp', 3500 + 11000 * v, 0.7, sr);
  const wires = buf(sr, 0.6), tau = 0.045 + 0.045 * v;
  for (let i = 0; i < wires.length; i++) {
    const t = i / sr - 0.0012;
    if (t < 0) continue;
    const e = (1 - Math.exp(-t / 0.0012)) * (Math.exp(-t / tau) + 0.1 * Math.exp(-t / 0.14));
    const crackle = r() < 0.05 ? (r() * 2 - 1) * 3 : 0;
    wires[i] = ((r() * 2 - 1) + crackle) * e * (1 + 0.6 * Math.sin(TAU * f0 * t));
  }
  filter(wires, 'hp', 320, 0.7, sr); filter(wires, 'pk', 3800, 0.8, sr, 4); filter(wires, 'lp', 3500 + 7500 * v, 0.6, sr);
  const x = unit(head, sr, 0.08);
  unit(wires, sr, 0.08);
  for (let i = 0; i < x.length; i++) x[i] = x[i] * (0.45 + 0.55 * v) + wires[i] * (1.15 - 0.35 * v);
  add(x, unit(stick, sr, 0.004), 0.35 + 0.5 * v);
  // A rimshot: the stick hits the rim and the head together, which cracks and rings like a bit of metal
  if (v > 0.9) {
    const rim = buf(sr, 0.15);
    [[1170, 1, 0.07], [1715, 0.8, 0.06], [2590, 0.6, 0.05], [3960, 0.4, 0.04], [5230, 0.25, 0.03]].forEach((p) => ring(rim, sr, p[0], p[1], p[2], { phase: r() * TAU }));
    add(rim, filter(noise(sr, 0.05, r, decays(0.004)), 'hp', 1800, 0.7, sr), 2);
    add(x, unit(rim, sr, 0.02), 0.55);
  }
  soft(x, 0.35);
  return [filter(x, 'hp', 60, 0.7, sr)];
}

// Toms: like the snare without wires, with a deeper pitch sag and a longer ring; the snare wires buzz along a
// little, the way they do on a real kit.
function tom(sr, v, r, f0, t60) {
  f0 *= 1 + (r() - 0.5) * 0.015;
  const head = buf(sr, t60 + 0.3);
  HEAD.slice(0, 8).forEach((m, i) => ring(head, sr, f0 * m, (i ? 0.55 / (i + 0.6) : 1) * (0.7 + 0.6 * r()), t60 / (1 + 0.6 * i), { bend: 0.05 + 0.13 * v, tau: 0.05, phase: r() * TAU }));
  ring(head, sr, f0 * 1.012, 0.45, t60 * 0.9, { from: 0.001, bend: 0.04 + 0.08 * v, tau: 0.06 });
  cloud(head, sr, r, Math.round(f0), f0 * 4.4, Math.min(7000, f0 * 30), 40, 0.12 + 0.08 * v, t60 * 0.18, 0.03 + 0.08 * v, 0.04);
  const stick = pulse(buf(sr, 0.03), sr, 1, 0.0009 - 0.0005 * v);
  add(stick, noise(sr, 0.03, r, decays(0.002)), 0.5);
  filter(stick, 'hp', 500, 0.7, sr); filter(stick, 'lp', 3000 + 8000 * v, 0.7, sr);
  const buzz = noise(sr, 0.4, r, (t) => Math.exp(-t / 0.08) * (1 + 0.6 * Math.sin(TAU * 184 * t)));
  filter(buzz, 'hp', 1500, 0.7, sr); filter(buzz, 'lp', 7000, 0.7, sr);
  const x = unit(head, sr, 0.15);
  add(x, unit(stick, sr, 0.004), 0.3 + 0.5 * v);
  add(x, unit(buzz, sr, 0.1), 0.05);
  soft(x, 0.5);
  return [filter(x, 'hp', f0 * 0.6, 0.7, sr)];
}

// ---- The cymbals ----
// Each cymbal's partials are fixed (it's the same cymbal every hit); what changes per take is how hard each one is
// excited, as if the stick landed in a slightly different spot. `shape` weights the spectrum; d scales each
// partial's ring time; higher partials ring a bit shorter.
function partials(seed, count, lo, hi, shape) {
  const r = seeded(seed), list = [];
  for (let k = 0; k < count; k++) {
    const f = lo * Math.pow(hi / lo, r());
    list.push({ f, a: shape(f) * (0.4 + r()), d: (0.5 + r()) * Math.pow(3000 / f, 0.2) });
  }
  return list;
}
const hump = (center, width) => (f) => 1 / (1 + Math.pow(Math.log2(f / center) / width, 2));
// The hi-hat is two cymbals pressed together: bright, dense, and choked short. The open hat is the same pair, loose.
const HAT = partials(14, 110, 1700, 17000, hump(8500, 1.2));
const CRASH = partials(16, 300, 320, 18000, hump(4500, 2));
const RIDE = partials(20, 240, 550, 15000, hump(6000, 1.6));

// Ring a list of partials into one or two channels (two: the same cymbal, heard from two overhead mics a few feet
// apart, which shifts every partial's phase and level a little)
function cymbal(chs, sr, r, list, t60, rise) {
  list.forEach((p) => {
    const a = p.a * (0.5 + r()), riseT = rise ? rise * (0.3 + r()) * (p.f / 8000) : 0;
    chs.forEach((x) => ring(x, sr, p.f, a * (0.75 + 0.5 * r()), t60 * p.d, { phase: r() * TAU, rise: riseT }));
  });
}
function stickTip(sr, r, width, hp) {
  const x = pulse(buf(sr, 0.02), sr, 1, width);
  add(x, noise(sr, 0.02, r, decays(0.001)), 0.5);
  return filter(x, 'hp', hp, 0.7, sr);
}
function hat(sr, v, r) {
  const x = buf(sr, 0.3);
  cymbal([x], sr, r, HAT, 0.05 + 0.06 * v);
  const wash = filter(noise(sr, 0.3, r, decays(0.01 + 0.012 * v)), 'hp', 6000, 0.7, sr);
  const out = unit(x, sr, 0.03);
  add(out, unit(wash, sr, 0.03), 0.8);
  add(out, unit(stickTip(sr, r, 0.00025, 2500), sr, 0.002), 0.25);
  filter(out, 'hp', 1500 + 1500 * (1 - v), 0.7, sr);
  return [filter(out, 'lp', 9000 + 9000 * v, 0.7, sr)];
}
// The open hat sizzles: the two cymbals rattle against each other, which wobbles the noise
function open(sr, v, r) {
  const L = buf(sr, 1.4), R = buf(sr, 1.4);
  cymbal([L, R], sr, r, HAT, 0.75 + 0.35 * v, 0.004);
  const rate = 30 + r() * 25;
  return [L, R].map((x) => {
    const sizzle = noise(sr, 1.4, r, (t) => Math.exp(-t / (0.16 + 0.08 * v)) * (1 + 0.35 * Math.sin(TAU * rate * t + r() * TAU)));
    filter(sizzle, 'hp', 5500, 0.7, sr);
    const out = unit(x, sr, 0.1);
    add(out, unit(sizzle, sr, 0.1), 0.7);
    add(out, unit(stickTip(sr, r, 0.0003, 2000), sr, 0.002), 0.2);
    return filter(out, 'hp', 1200, 0.7, sr);
  });
}
// The crash: a few hundred partials, the top end blooming in over the first few tens of milliseconds, a wash of noise
function crash(sr, v, r) {
  const L = buf(sr, 3.2), R = buf(sr, 3.2);
  cymbal([L, R], sr, r, CRASH, 1.8 + 0.8 * v, 0.03);
  return [L, R].map((x) => {
    const wash = filter(noise(sr, 3.2, r, swells(0.008, 0.4 + 0.15 * v)), 'bp', 5500, 0.45, sr);
    const out = unit(x, sr, 0.3);
    add(out, unit(wash, sr, 0.3), 0.6);
    add(out, unit(stickTip(sr, r, 0.0004, 1200), sr, 0.002), 0.25);
    return filter(out, 'hp', 250, 0.7, sr);
  });
}
// The ride: the same kind of wash, quieter and longer, and on top of it the clear "ping" of the stick on the bow
function ride(sr, v, r) {
  const L = buf(sr, 3.4), R = buf(sr, 3.4), ping = buf(sr, 3.4);
  cymbal([L, R], sr, r, RIDE, 2.6, 0.012);
  [[452, 0.5, 2.2], [1063, 0.6, 1.8], [2290, 0.9, 1.4], [3410, 1, 1.2], [4870, 0.7, 0.9], [6220, 0.45, 0.6]].forEach((p) => ring(ping, sr, p[0] * (1 + (r() - 0.5) * 0.004), p[1], p[2], { phase: r() * TAU }));
  unit(ping, sr, 0.1);
  return [L, R].map((x) => {
    const out = unit(x, sr, 0.3);
    for (let i = 0; i < out.length; i++) out[i] = out[i] * (0.35 + 0.45 * v) + ping[i] * 0.55;
    add(out, unit(stickTip(sr, r, 0.0002, 2500), sr, 0.002), 0.35);
    return filter(out, 'hp', 300, 0.7, sr);
  });
}

// ---- Hands, wood and metal ----
// A cowbell: a few strong, clashing modes that clank and drop fast, then ring on quieter
function bell(sr, v, r) {
  const x = buf(sr, 0.6);
  [[562, 1, 0.5], [845, 0.85, 0.42], [1186, 0.4, 0.3], [1664, 0.35, 0.25], [2335, 0.22, 0.18], [2901, 0.15, 0.14], [3565, 0.1, 0.1]].forEach((p) => {
    const ph = r() * TAU;
    ring(x, sr, p[0], p[1] * 0.35, p[2], { phase: ph });
    ring(x, sr, p[0], p[1] * 0.65, p[2] * 0.12, { phase: ph });
  });
  const stick = filter(pulse(buf(sr, 0.02), sr, 1, 0.0004), 'bp', 2400, 1, sr);
  const out = unit(x, sr, 0.05);
  add(out, unit(stick, sr, 0.002), 0.3);
  soft(out, 0.6);
  return [filter(out, 'hp', 300, 0.7, sr)];
}
// A clap is four or five people clapping a few milliseconds apart: each clap a burst of noise ringing in the
// pocket of cupped hands, then the room they're standing in
function clap(sr, v, r) {
  const x = buf(sr, 0.5), hands = 4 + Math.floor(r() * 2);
  let at = 0;
  for (let h = 0; h < hands; h++) {
    const fc = 850 + r() * 1100, c = noise(sr, 0.06, r, (t) => (1 - Math.exp(-t / 0.0003)) * Math.exp(-t / (0.0035 + r() * 0.003)));
    filter(c, 'bp', fc, 1.1, sr);
    ring(c, sr, fc, 0.002 + r() * 0.002, 0.03, { phase: r() * TAU });
    add(x, unit(c, sr, 0.008), h === hands - 1 ? 1 : 0.55 + 0.35 * r(), at * sr);
    at += 0.005 + r() * 0.007;
  }
  const room = noise(sr, 0.5, r, (t) => (t < at ? 0 : Math.exp(-(t - at) / 0.055)));
  filter(room, 'bp', 1300, 0.6, sr); filter(room, 'lp', 4500, 0.7, sr);
  add(x, unit(room, sr, 0.15), 0.35);
  return [filter(x, 'hp', 380, 0.7, sr)];
}
// Cross-stick: the stick laid across the snare, clicked against the rim. A woody tock, with the head under it.
function rim(sr, v, r) {
  const x = buf(sr, 0.3);
  [[455, 0.55, 0.06], [1080, 0.7, 0.05], [1630, 1, 0.045], [2470, 0.7, 0.035], [3300, 0.4, 0.025]].forEach((p) => ring(x, sr, p[0] * (1 + (r() - 0.5) * 0.02), p[1], p[2], { phase: r() * TAU }));
  ring(x, sr, 184, 0.25, 0.14, { phase: r() * TAU });
  const click = filter(noise(sr, 0.03, r, decays(0.0018)), 'bp', 2200, 1.4, sr);
  const out = unit(x, sr, 0.03);
  add(out, unit(click, sr, 0.004), 0.5);
  return [filter(out, 'hp', 250, 0.7, sr)];
}
// A shaker, the way Perry Cook modeled maracas: the shake gives the beads energy, which they lose a little at a
// time in random collisions; each collision rings the shell's resonances
function shaker(sr, v, r) {
  const n = Math.round(sr * 0.3), hits = new Float32Array(n), shift = 0.95 + r() * 0.1;
  for (let i = 0; i < n; i++) {
    const t = i / sr, energy = t < 0.025 ? t / 0.025 : Math.exp(-(t - 0.025) / (0.03 + 0.02 * v));
    if (r() < 0.05 * energy * (0.6 + 0.6 * v)) hits[i] = (r() * 2 - 1) * energy;
  }
  const out = buf(sr, 0.3);
  [[3300, 5, 0.6], [5700, 5, 0.9], [8200, 4, 0.6]].forEach((p) => add(out, filter(hits.slice(), 'bp', p[0] * shift, p[1], sr), p[2]));
  add(out, filter(hits.slice(), 'hp', 9000, 0.7, sr), 0.15);
  return [filter(unit(out, sr, 0.08), 'hp', 1800, 0.7, sr)];
}
// The 808: a sine that drops from twice its pitch, driven hard enough to growl, with a click on the front.
// It's meant to sound like a drum machine, so it does.
function boom(sr, v, r) {
  const x = buf(sr, 1.8), f = 49;
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / sr;
    ph += TAU * f * (1 + 1.3 * Math.exp(-t / 0.011) + 0.05 * Math.exp(-t / 0.3)) / sr;
    x[i] = Math.sin(ph) * (1 - Math.exp(-t / 0.0007)) * Math.exp(-t / 0.42);
  }
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 2.6) / Math.tanh(2.6);
  add(x, filter(pulse(buf(sr, 0.01), sr, 1, 0.0003), 'hp', 1000, 0.7, sr), 0.4);
  return [x];
}
// A scratch is a record pushed back and forth under a hand: a voice saying "ahh" (a buzzing throat through the
// mouth's resonances), played at whatever speed the hand moves it. A record's output also gets louder the faster it
// moves. The takes are three different scratches: a baby scratch, a chirp, a transformer.
function scratch(sr, v, r, take) {
  const src = buf(sr, 0.5);
  let ph = 0;
  for (let i = 0; i < src.length; i++) {
    const t = i / sr, f0 = 150 * (1 - 0.15 * t) * (1 + 0.01 * Math.sin(TAU * 5 * t));
    ph = (ph + f0 / sr) % 1;
    src[i] = (ph < 0.6 ? Math.sin(Math.PI * ph / 0.6) ** 2 : 0) - 0.3 + (r() * 2 - 1) * 0.08;
  }
  const voice = buf(sr, 0.5);
  [[760, 7, 1], [1150, 9, 0.6], [2500, 11, 0.35], [3500, 12, 0.15]].forEach((p) => add(voice, filter(src.slice(), 'bp', p[0], p[1], sr), p[2]));
  const kind = take % 3, dur = [0.28, 0.24, 0.34][kind], x = buf(sr, dur + 0.08), reach = 0.16;
  let last = 0;
  for (let i = 0; i < x.length; i++) {
    const u = Math.min(1, i / sr / dur);
    // How far into the record the needle is: out and back, with a smooth push and pull
    const pos = reach * (0.5 - 0.5 * Math.cos(TAU * u)), speed = Math.abs(pos - last) * sr;
    last = pos;
    const j = pos * sr, j0 = Math.floor(j), fr = j - j0;
    let s = (voice[j0] || 0) * (1 - fr) + (voice[j0 + 1] || 0) * fr;
    s *= Math.min(1, speed * 0.9);
    // The crossfader: a chirp cuts out at the top of the push; a transformer flicks it four times
    if (kind === 1 && u > 0.45 && u < 0.6) s = 0;
    if (kind === 2 && Math.floor(u * 8) % 2 === 1) s *= 0.03;
    x[i] = s;
  }
  add(x, noise(sr, dur, r, (t) => (r() < 0.002 ? 6 : 0.02) * Math.min(1, (dur - t) / 0.02)), 0.05);
  filter(x, 'hp', 160, 0.7, sr); filter(x, 'lp', 9000, 0.7, sr);
  return [soft(unit(x, sr, dur), 0.6)];
}
// An air horn: three reedy, slightly out-of-tune horns blasting the same note (sawtooths, added up a harmonic at a
// time so nothing aliases), scooping up into pitch, through the horn's bell, driven into distortion
function horn(sr, v, r) {
  const dur = 0.6, x = buf(sr, dur + 0.05);
  [[466, 1], [469.5, 0.8], [463, 0.7]].forEach(([f, a]) => {
    let ph = r() * TAU;
    const n = Math.floor(9000 / f);
    for (let i = 0; i < x.length; i++) {
      const t = i / sr;
      ph += TAU * f * (1 - 0.12 * Math.exp(-t / 0.03)) / sr;
      let s = 0;
      for (let k = 1; k <= n; k++) s += Math.sin(k * ph) / k;
      x[i] += s * a;
    }
  });
  add(x, filter(noise(sr, dur, r, () => 1), 'bp', 2000, 0.7, sr), 0.6);
  filter(x, 'pk', 1300, 1.5, sr, 6); filter(x, 'pk', 2900, 2, sr, 4);
  for (let i = 0; i < x.length; i++) {
    const t = i / sr, e = Math.min(1, t / 0.012) * (t > dur - 0.06 ? Math.max(0, (dur - t) / 0.06) : 1) * (1 - 0.15 * t / dur);
    x[i] = Math.tanh(x[i] * 0.9) * e;
  }
  return [filter(x, 'lp', 8000, 0.7, sr)];
}

// ---- The kit ----
// layers: the velocities each take is rendered at; takes: how many different hits per layer; peak: how loud the
// hardest take is.
export const SOUNDS = {
  kick: { make: kick, layers: [0.45, 1], takes: 3, peak: 0.95 },
  snare: { make: snare, layers: [0.3, 0.7, 1], takes: 4, peak: 0.85 },
  clap: { make: clap, layers: [1], takes: 3, peak: 0.75 },
  rim: { make: rim, layers: [1], takes: 3, peak: 0.6 },
  hat: { make: hat, layers: [0.4, 1], takes: 4, peak: 0.45 },
  open: { make: open, layers: [1], takes: 3, peak: 0.42 },
  shaker: { make: shaker, layers: [1], takes: 4, peak: 0.4 },
  bell: { make: bell, layers: [1], takes: 2, peak: 0.45 },
  tomHi: { make: (sr, v, r) => tom(sr, v, r, 196, 0.7), layers: [0.5, 1], takes: 2, peak: 0.8 },
  tomMid: { make: (sr, v, r) => tom(sr, v, r, 147, 0.85), layers: [0.5, 1], takes: 2, peak: 0.8 },
  tomLo: { make: (sr, v, r) => tom(sr, v, r, 98, 1.15), layers: [0.5, 1], takes: 2, peak: 0.85 },
  crash: { make: crash, layers: [1], takes: 3, peak: 0.5 },
  ride: { make: ride, layers: [1], takes: 3, peak: 0.42 },
  boom: { make: boom, layers: [1], takes: 1, peak: 0.85 },
  scratch: { make: scratch, layers: [1], takes: 3, peak: 0.6 },
  horn: { make: horn, layers: [1], takes: 1, peak: 0.45 }
};

// Render one sound: [{ v, takes: [[left, right?], ...] }, ...], scaled so the hardest take peaks at `peak` and the
// softer layers keep their place below it
export function render(kind, sr) {
  const s = SOUNDS[kind], seed = [...kind].reduce((h, c) => h * 31 + c.charCodeAt(0), 7);
  const layers = s.layers.map((v, li) => ({ v, takes: Array.from({ length: s.takes }, (_, k) => s.make(sr, v, seeded(seed + li * 101 + k * 7), k)) }));
  const r = seeded(seed);
  layers.forEach((l) => l.takes.forEach((chs) => {
    // Each take sits at its layer's level, give or take a decibel, the way no drummer hits twice the same
    const k = s.peak * l.v / Math.max(...chs.map(peak)) * (1 + (r() - 0.5) * 0.2);
    chs.forEach((x) => { for (let i = 0; i < x.length; i++) x[i] *= k; });
    chs.forEach((x) => fadeTail(x, sr));
  }));
  return layers;
}
// Trim the silence off the end and fade the last few milliseconds, so nothing clicks off
function fadeTail(x, sr) {
  const n = Math.round(sr * 0.008);
  for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n;
}

// The room the kit is in, as an impulse response for a convolver: a few early reflections off the walls, then a
// diffuse tail that darkens as it fades (walls soak up the highs first)
export function room(sr, seconds = 1.6) {
  const r = seeded(99);
  return [[7.1, 11.3, 16.9, 23.4, 31, 38.7], [8.3, 12.9, 18.2, 25.1, 29.5, 41.2]].map((taps) => {
    const x = buf(sr, seconds), pre = 0.008;
    let lp = 0;
    for (let i = Math.round(pre * sr); i < x.length; i++) {
      const t = i / sr - pre, k = 0.6 * Math.exp(-t / 0.35) + 0.08;
      lp += k * ((r() * 2 - 1) - lp);
      x[i] = lp * Math.exp(-t / 0.11) * Math.min(1, t / 0.02);
    }
    taps.forEach((ms, j) => pulse(x, sr, (j % 2 ? -1 : 1) * (0.9 - j * 0.12), 0.0004, ms / 1000));
    return x;
  });
}

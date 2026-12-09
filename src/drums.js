// The drum sounds. None of them is a recording: every hit is worked out sample by sample from how the real thing
// behaves. A drumhead rings at a handful of unrelated pitches that sag as the head settles after the stick
// stretches it. A snare's wires buzz in time with the bottom head. A cymbal is a few hundred partials whose top end
// blooms a moment after the hit. A shaker is a couple of thousand beads knocking about.
//
// Each sound is rendered once at startup, a few times over: at different strengths (velocity layers; a ghost note
// is a different sound from a rimshot, not just a quieter one) and with small differences each time (takes, so
// sixteen hats in a row don't sound like a machine gun). The engine picks a take per hit.
//
// There are three kits (KITS at the bottom): the studio kit; a dusty one, as if sampled off old records into an old
// sampler; and an electro one, the circuits of an early-80s drum machine. Also here: an electric piano for chords,
// and the surface noise of a record.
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
// o: { f0, decay, click (how much), clickTone } for other kits' kicks
function kick(sr, v, r, k, o = {}) {
  const head = buf(sr, 0.8), f0 = (o.f0 || 50) * (1 + (r() - 0.5) * 0.015), stretch = 0.5 + 1.2 * v;
  ring(head, sr, f0, 1, (o.decay || 0.42) + 0.18 * v, { bend: stretch, tau: 0.014 });
  HEAD.slice(1, 7).forEach((m, i) => ring(head, sr, f0 * m, 0.4 / (i + 1.5) * (0.7 + 0.6 * r()), 0.12 / (1 + 0.35 * i), { bend: stretch * 0.6, tau: 0.01, phase: r() * TAU }));
  ring(head, sr, f0 * 1.03, 0.3, 0.6, { from: 0.0015, bend: stretch * 0.35, tau: 0.02 });
  cloud(head, sr, r, 5, 220, 3000, 24, 0.05 + 0.05 * v, 0.04, stretch * 0.3, 0.008);
  const air = filter(noise(sr, 0.08, r, decays(0.014)), 'lp', 140, 0.9, sr);
  const click = pulse(buf(sr, 0.03), sr, 1, 0.0013 - 0.0006 * v);
  add(click, noise(sr, 0.03, r, decays(0.0016)), 0.4);
  filter(click, 'hp', 700, 0.7, sr); filter(click, 'pk', 3500, 1.2, sr, 7); filter(click, 'lp', (o.clickTone || 5000) + 7000 * v, 0.7, sr);
  const x = add(unit(head, sr, 0.15), unit(air, sr, 0.04), 0.35);
  add(x, unit(click, sr, 0.004), (0.5 + 0.9 * v) * (o.click === undefined ? 1 : o.click));
  soft(x, 0.45);
  return [filter(x, 'hp', 28, 0.7, sr)];
}

// Snare: a 14" head struck off-center (so every mode rings), a stick that's brighter the harder it lands, and the
// wires: noise and crackle that start a moment after the hit and buzz at the head's own pitch, because they slap
// against the bottom head every time it moves. Ghost notes are mostly wires. Full hits are rimshots.
// o: { f0, decay, wires (how much) } for other kits' snares
function snare(sr, v, r, k, o = {}) {
  const head = buf(sr, 0.6), f0 = (o.f0 || 184) * (1 + (r() - 0.5) * 0.02);
  HEAD.forEach((m, i) => ring(head, sr, f0 * m, (i ? 0.8 / Math.sqrt(i + 1) : 1) * (0.6 + 0.8 * r()), 0.24 * (o.decay || 1) / (1 + 0.22 * i), { bend: 0.04 + 0.08 * v, tau: 0.02, phase: r() * TAU }));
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
  const w = (1.15 - 0.35 * v) * (o.wires === undefined ? 1 : o.wires);
  for (let i = 0; i < x.length; i++) x[i] = x[i] * (0.45 + 0.55 * v) + wires[i] * w;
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
const CRASH = partials(16, 150, 420, 16000, hump(5500, 1.7));
// The ride: a wash, a few low body modes (a big, heavy cymbal), and the ping of the stick on the bow, a handful of
// clear, high partials that ring for about a second
const RIDE = partials(20, 130, 1200, 13000, hump(5500, 1.4));
const RIDE_BODY = partials(21, 14, 330, 1200, () => 1);
const PING = [[2960, 1], [3880, 0.85], [4620, 0.7], [5490, 0.5], [6940, 0.35]].map(([f, a]) => ({ f, a, d: 1 }));

// A closed hat is over quickly enough to be steady partials (cymbal(), below). Anything that rings longer is played
// by shimmer(): a cymbal's modes keep trading energy, so each partial wavers like noise rather than holding still,
// and steady sines ringing for seconds sound like wind chimes. So each partial is noise rung through a narrow
// resonance (bw Hz wide) fading over t60 seconds; with `rise`, the high partials swell in after the hit (the
// bloom). Every call draws fresh noise, so the two overhead channels come out naturally different.
function shimmer(x, sr, r, list, t60, bw, rise) {
  const n = x.length, src = new Float32Array(n), R = Math.exp(-Math.PI * bw / sr);
  for (let i = 0; i < n; i++) src[i] = r() * 2 - 1;
  for (const p of list) {
    if (p.f >= sr * 0.45) continue;
    const w = TAU * p.f / sr, a1 = 2 * R * Math.cos(w), a2 = R * R;
    // Scaled so each resonance peaks at its partial's own amplitude
    const g = p.a * (0.5 + r()) * (1 - R) * Math.sqrt(1 - 2 * R * Math.cos(2 * w) + R * R);
    const decay = Math.pow(0.001, 1 / (t60 * p.d * sr)), end = Math.min(n, Math.ceil(Math.log(1e-4) / Math.log(decay)));
    const q = rise ? Math.exp(-1 / (rise * (0.3 + r()) * (p.f / 8000) * sr)) : 0;
    let e = g, b = rise ? 1 : 0, y1 = 0, y2 = 0;
    for (let i = 0; i < end; i++) {
      const y = src[i] * e * (1 - b) + a1 * y1 - a2 * y2;
      x[i] += y; y2 = y1; y1 = y; e *= decay; b *= q;
    }
  }
  return x;
}

// Steady partials, for the closed hat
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
// o: { decay } for a tighter or looser hat
function hat(sr, v, r, k, o = {}) {
  const x = buf(sr, 0.3), d = o.decay || 1;
  cymbal([x], sr, r, HAT, (0.05 + 0.06 * v) * d);
  const wash = filter(noise(sr, 0.3, r, decays((0.01 + 0.012 * v) * d)), 'hp', 6000, 0.7, sr);
  const out = unit(x, sr, 0.03);
  add(out, unit(wash, sr, 0.03), 0.8);
  add(out, unit(stickTip(sr, r, 0.00025, 2500), sr, 0.002), 0.25);
  filter(out, 'hp', 1500 + 1500 * (1 - v), 0.7, sr);
  return [filter(out, 'lp', 9000 + 9000 * v, 0.7, sr)];
}
function open(sr, v, r, k, o = {}) {
  const d = o.decay || 1;
  return [0, 1].map(() => {
    const out = unit(shimmer(buf(sr, 1.4 * d), sr, r, HAT, (0.7 + 0.35 * v) * d, 110, 0.003), sr, 0.1);
    add(out, unit(stickTip(sr, r, 0.0003, 2000), sr, 0.002), 0.2);
    return filter(out, 'hp', 1500, 0.7, sr);
  });
}
// The crash: the top end blooming in over the first few tens of milliseconds, over a wash of noise
function crash(sr, v, r) {
  return [0, 1].map(() => {
    const out = unit(shimmer(buf(sr, 3.2), sr, r, CRASH, 1.7 + 0.8 * v, 70, 0.025), sr, 0.3);
    add(out, unit(filter(noise(sr, 3.2, r, swells(0.006, 0.35 + 0.15 * v)), 'bp', 5000, 0.4, sr), sr, 0.3), 0.45);
    add(out, unit(stickTip(sr, r, 0.0004, 1200), sr, 0.002), 0.25);
    return filter(out, 'hp', 220, 0.7, sr);
  });
}
// The ride: the ping on top, the wash under it (more of it the harder the hit), the body under that, and the tick
// of the stick
// o: { ping (pitch of the ping, 1 = as is), pingLevel, pingWidth (Hz: wider is less bell-like), wash (how much more of it), t60 }
function ride(sr, v, r, k, o = {}) {
  const ping = PING.map((p) => ({ f: p.f * (o.ping || 1), a: p.a, d: 1 }));
  return [0, 1].map(() => {
    const out = unit(shimmer(buf(sr, 3.2), sr, r, ping, 0.9, o.pingWidth || 12), sr, 0.15);
    for (let i = 0; i < out.length; i++) out[i] *= o.pingLevel === undefined ? 1 : o.pingLevel;
    add(out, unit(shimmer(buf(sr, 3.2), sr, r, RIDE, o.t60 || 2.6, 55, 0.012), sr, 0.3), (0.3 + 0.35 * v) * (o.wash || 1));
    add(out, unit(shimmer(buf(sr, 3.2), sr, r, RIDE_BODY, 1.8, 20), sr, 0.3), 0.08);
    add(out, unit(filter(stickTip(sr, r, 0.00018, 2500), 'pk', 7000, 1, sr, 4), sr, 0.002), 0.4 + 0.2 * v);
    return filter(out, 'hp', 280, 0.7, sr);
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
// An air horn, the kind on the front of a truck: three horns blasting a chord. Each is a reed that snaps shut once a
// cycle (a thin pulse, rich in harmonics, added up a harmonic at a time so nothing aliases), its pitch scooping up as
// the air pressure comes on, wavering a little, and sagging as it runs out. The bell leaves out the lows and rings at
// a couple of pitches of its own; air hisses past the reeds; and the start is a hard "blat".
function horn(sr, v, r) {
  const dur = 0.8, x = buf(sr, dur + 0.1);
  // E, G sharp and B: a big, bright major chord, each horn a hair off where it should be
  [[329.6, 1], [415.3, 0.85], [493.9, 0.7]].forEach(([f0, a]) => {
    f0 *= 1 + (r() - 0.5) * 0.006;
    const duty = 0.18 + r() * 0.04, n = Math.floor(9000 / f0);
    const amps = Array.from({ length: n }, (_, k) => Math.sin(Math.PI * (k + 1) * duty) / (k + 1));
    let ph = r() * TAU, drift = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / sr;
      drift += ((r() - 0.5) * 0.004 - drift) * 0.002;
      ph += TAU * f0 * (1 - 0.09 * Math.exp(-t / 0.035) - 0.015 * Math.max(0, t - 0.4) / 0.4 + drift) / sr;
      let s = 0;
      for (let k = 0; k < n; k++) s += amps[k] * Math.sin((k + 1) * ph);
      x[i] += s * a;
    }
  });
  const out = unit(x, sr, 0.3);
  add(out, unit(filter(noise(sr, dur + 0.1, r, () => 1), 'bp', 2500, 0.8, sr), sr, 0.3), 0.12);
  add(out, unit(filter(noise(sr, 0.1, r, decays(0.02)), 'bp', 1500, 1, sr), sr, 0.02), 0.5);
  filter(out, 'hp', 280, 0.7, sr); filter(out, 'pk', 1100, 1.2, sr, 5); filter(out, 'pk', 2400, 1.8, sr, 4);
  const k = 1 / (peak(out) || 1);
  for (let i = 0; i < out.length; i++) {
    const t = i / sr, e = Math.min(1, t / 0.015) * (1 + 0.35 * Math.exp(-t / 0.03)) * (1 - 0.1 * t / dur) * (t > dur - 0.08 ? Math.max(0, (dur - t) / 0.08) : 1);
    out[i] = Math.tanh(out[i] * k * 1.8) * e;
  }
  return [filter(out, 'lp', 7000, 0.7, sr)];
}

// ---- The electro kit: an early-80s drum machine, circuit by circuit ----
// A square wave with its corners smoothed just enough not to alias (polyBLEP); a naive one fizzes
function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
function squares(sr, seconds, freqs, r) {
  const x = buf(sr, seconds);
  freqs.forEach((f) => {
    const dt = f / sr;
    let p = r();
    for (let i = 0; i < x.length; i++) {
      x[i] += (p < 0.5 ? 1 : -1) + blep(p, dt) - blep((p + 0.5) % 1, dt);
      p += dt;
      if (p >= 1) p -= 1;
    }
  });
  return x;
}
// Six square waves at clashing pitches: the machine's idea of metal, where its hats and cymbal come from
const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];
const shape = (x, sr, env) => { for (let i = 0; i < x.length; i++) x[i] *= env(i / sr); return x; };

// The bass drum: a resonant filter pinged into a sine that sags a little in pitch, a click on the front
function eKick(sr, v, r) {
  const x = buf(sr, 1.2), tau = 0.16 + 0.08 * v;
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / sr;
    ph += TAU * 51 * (1 + 0.9 * Math.exp(-t / 0.006)) / sr;
    x[i] = Math.sin(ph) * Math.exp(-t / tau) * (1 - Math.exp(-t / 0.0004));
  }
  add(x, filter(pulse(buf(sr, 0.01), sr, 1, 0.0004), 'hp', 700, 0.7, sr), 0.25 + 0.3 * v);
  soft(x, 1.1);
  return [filter(x, 'hp', 25, 0.7, sr)];
}
// The snare: two tuned drums ringing together, and a burst of filtered noise for the snap
function eSnare(sr, v, r) {
  const body = buf(sr, 0.5);
  ring(body, sr, 238, 1, 0.18, { bend: 0.08, tau: 0.008 });
  ring(body, sr, 476, 0.55, 0.11, { bend: 0.08, tau: 0.008, phase: r() * TAU });
  const snap = noise(sr, 0.5, r, (t) => (1 - Math.exp(-t / 0.0005)) * Math.exp(-t / (0.045 + 0.035 * v)));
  filter(snap, 'hp', 1800, 0.7, sr); filter(snap, 'lp', 10000, 0.7, sr);
  const x = unit(body, sr, 0.05);
  add(x, unit(snap, sr, 0.05), 0.7 + 0.5 * v);
  return [soft(x, 0.8)];
}
// The clap: noise through a band-pass, chopped into three quick slaps, then a tail
function eClap(sr, v, r) {
  const x = noise(sr, 0.5, r, (t) => (t < 0.03 ? Math.exp(-((t % 0.0105) / 0.0105) * 4) : 0.85 * Math.exp(-(t - 0.03) / (0.07 + 0.04 * v))));
  filter(x, 'bp', 1100, 1.4, sr); filter(x, 'hp', 600, 0.7, sr);
  return [x];
}
function eRim(sr, v, r) {
  const x = buf(sr, 0.15);
  ring(x, sr, 455, 0.6, 0.04); ring(x, sr, 1667, 1, 0.03, { phase: r() * TAU });
  add(x, filter(pulse(buf(sr, 0.01), sr, 1, 0.0002), 'hp', 2000, 0.7, sr), 0.6);
  return [filter(x, 'hp', 350, 0.7, sr)];
}
// The hats: the metal through two band-passes and a high-pass, cut short (closed) or let ring (open)
function eHat(sr, v, r, seconds, tau) {
  const x = squares(sr, seconds, METAL.map((f) => f * (1 + (r() - 0.5) * 0.003)), r);
  filter(x, 'bp', 7100, 0.9, sr); filter(x, 'bp', 9500, 0.8, sr); filter(x, 'hp', 6500, 0.7, sr);
  return [shape(x, sr, (t) => (1 - Math.exp(-t / 0.0004)) * Math.exp(-t / tau))];
}
// The cymbal: the metal split three ways, the higher bands ringing longer
function eCymbal(sr, v, r) {
  const src = squares(sr, 2.4, METAL, r), x = buf(sr, 2.4);
  [['bp', 3440, 1.4, 0.15, 0.5], ['bp', 7100, 1.1, 0.35, 0.8], ['hp', 7100, 0.7, 0.8, 1]].forEach(([type, f, q, tau, g]) =>
    add(x, shape(filter(src.slice(), type, f, q, sr), sr, (t) => (1 - Math.exp(-t / 0.0006)) * Math.exp(-t / (tau * (0.7 + 0.5 * v)))), g));
  return [filter(x, 'hp', 600, 0.7, sr)];
}
// The ride: the metal tuned up, through a high-pass, with a clear ring on top
function eRide(sr, v, r) {
  const x = squares(sr, 2.2, METAL.map((f) => f * 2.15), r);
  filter(x, 'hp', 5200, 0.7, sr); filter(x, 'pk', 8500, 1, sr, 5);
  shape(x, sr, (t) => (1 - Math.exp(-t / 0.0005)) * (0.6 * Math.exp(-t / 0.05) + 0.4 * Math.exp(-t / 0.45)));
  const ping = buf(sr, 2.2);
  ring(ping, sr, 3150, 1, 0.9, { phase: r() * TAU }); ring(ping, sr, 4730, 0.6, 0.6, { phase: r() * TAU });
  const out = unit(x, sr, 0.2);
  add(out, unit(ping, sr, 0.2), 0.35);
  return [out];
}
// The cowbell: two of the square waves through a band-pass, a sharp drop and a short ring
function eBell(sr, v, r) {
  const x = squares(sr, 0.6, [540, 800], r);
  filter(x, 'bp', 900, 0.8, sr); filter(x, 'hp', 350, 0.7, sr);
  return [shape(x, sr, (t) => (1 - Math.exp(-t / 0.0005)) * (0.65 * Math.exp(-t / 0.012) + 0.35 * Math.exp(-t / 0.13)))];
}
// Maracas: a short burst of very high noise
function eShaker(sr, v, r) {
  return [filter(noise(sr, 0.15, r, swells(0.002, 0.018 + 0.01 * v)), 'hp', 5500, 0.7, sr)];
}
// The toms: a sine sliding down into pitch, and a breath of noise
function eTom(sr, v, r, f) {
  const x = buf(sr, 1.2), tau = 0.1 + 18 / f;
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / sr;
    ph += TAU * f * (1 + 0.3 * Math.exp(-t / 0.05)) / sr;
    x[i] = Math.sin(ph) * Math.exp(-t / tau) * (1 - Math.exp(-t / 0.0005));
  }
  add(x, unit(filter(noise(sr, 0.1, r, decays(0.02)), 'lp', 2500, 0.7, sr), sr, 0.02), 0.15);
  return [soft(x, 0.6)];
}

// ---- The dusty kit ----
// What an old sampler and a dusty record do to a drum. It was sampled off vinyl, so a little of the room came with
// it; tape rounds it off and rolls off the top; then the sampler keeps only 26,040 samples a second at 12 bits,
// holding each one until the next with no filter to smooth the steps. That grit is the sound.
// o: { tone (where the top rolls off), drive, room (how much of it) }
function dust(chs, sr, r, o = {}) {
  return chs.map((dry) => {
    // A little longer, for the room to ring out in
    const x = new Float32Array(dry.length + Math.round(sr * 0.08));
    x.set(dry);
    const wet = new Float32Array(x.length);
    [[0.011, 0.28], [0.017, -0.22], [0.023, 0.18], [0.031, -0.14], [0.043, 0.1]].forEach(([d, g]) => add(wet, x, g * (o.room === undefined ? 1 : o.room), d * sr));
    add(x, filter(wet, 'lp', 3000, 0.7, sr));
    soft(x, o.drive || 1.5);
    filter(x, 'lp', o.tone || 7000, 0.6, sr);
    filter(x, 'hp', 40, 0.7, sr);
    const p = peak(x) || 1, step = sr / 26040;
    let hold = 0, next = 0;
    for (let i = 0; i < x.length; i++) {
      if (i >= next) { hold = Math.round(x[i] / p * 2047) / 2047 * p; next += step; }
      x[i] = hold;
    }
    return filter(x, 'lp', 12000, 0.7, sr);
  });
}

// ---- More building blocks, for the kits below ----
const darker = (chs, sr, f) => chs.map((x) => filter(x, 'lp', f, 0.7, sr));
// A resonance whose pitch and width move over time (a mouth saying a vowel): f(t) and bw(t) in Hz
function sweep(x, sr, f, bw) {
  const y = new Float32Array(x.length);
  let y1 = 0, y2 = 0, a1 = 0, a2 = 0, g = 0;
  for (let i = 0; i < x.length; i++) {
    if (i % 32 === 0) { const t = i / sr, R = Math.exp(-Math.PI * bw(t) / sr), w = TAU * f(t) / sr; a1 = 2 * R * Math.cos(w); a2 = R * R; g = 1 - R; }
    const v = g * x[i] + a1 * y1 - a2 * y2;
    y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

// ---- The jazz kit: a small bop kit, played with brushes ----
// A brush is a fan of wires: it lands as a spray of tiny hits over a few milliseconds (slower the softer it's
// played, until a soft one is a sweep), with the snare head and wires answering quietly underneath
function brush(sr, v, r, k) {
  const n = 0.5, spread = 0.004 + (1 - v) * 0.02, x = buf(sr, n);
  for (let i = 0; i < x.length; i++) if (r() < 0.25 * Math.exp(-i / sr / spread)) x[i] = r() * 2 - 1;
  const hiss = noise(sr, n, r, (t) => (1 - Math.exp(-t / (0.002 + (1 - v) * 0.02))) * Math.exp(-t / (0.06 + (1 - v) * 0.09)));
  const out = add(unit(x, sr, 0.03), unit(hiss, sr, 0.08), 1.2);
  filter(out, 'hp', 600, 0.7, sr); filter(out, 'pk', 3500, 0.9, sr, 3); filter(out, 'lp', 5000 + 6000 * v, 0.7, sr);
  add(unit(out, sr, 0.08), unit(snare(sr, v * 0.7, r, k, { f0: 210, wires: 0.6, decay: 0.8 })[0], sr, 0.08), 0.25 + 0.35 * v);
  return [out];
}

// ---- The arena kit: big drums in a big room, the room cut off short ----
// A reverb (Schroeder's: four combs side by side, then two all-passes), its tail slammed shut by a gate after
// `gate` seconds: the sound of a lot of 1980s records. wet: how loud the room is against the drum.
function gated(chs, sr, o) {
  return [0, 1].map((c) => {
    const dry = chs[Math.min(c, chs.length - 1)], n = Math.max(dry.length, Math.round(sr * (o.gate + 0.08)));
    const x = new Float32Array(n), wet = new Float32Array(n);
    x.set(dry);
    [29.7, 37.1, 41.1, 43.7].forEach((ms, j) => {
      const d = Math.round(sr * (ms + c * 1.7 + j * 0.3) / 1000), g = Math.pow(0.001, ms / 1000 / 1.6), line = new Float32Array(d);
      let at = 0, lp = 0;
      for (let i = 0; i < n; i++) { const y = line[at]; lp += 0.4 * (y - lp); line[at] = x[i] + lp * g; wet[i] += y; at = (at + 1) % d; }
    });
    [5, 1.7].forEach((ms) => {
      const d = Math.round(sr * ms / 1000), line = new Float32Array(d);
      let at = 0;
      for (let i = 0; i < n; i++) { const b = line[at], y = -0.7 * wet[i] + b; line[at] = wet[i] + 0.7 * y; wet[i] = y; at = (at + 1) % d; }
    });
    const shut = Math.round(o.gate * sr), rel = Math.round(sr * 0.012);
    for (let i = 0; i < n; i++) wet[i] *= i < shut ? 1 : i < shut + rel ? 1 - (i - shut) / rel : 0;
    filter(wet, 'hp', 300, 0.7, sr);
    const k = o.wet * peak(x) / (peak(wet) || 1);
    for (let i = 0; i < n; i++) x[i] += wet[i] * k;
    return x;
  });
}

// ---- The 8-bit kit: a games console's sound chip ----
// Its noise is a 15-bit shift register clocked at `hz`: in long mode it hisses, in short mode (93 steps, round and
// round) it rings like metal. Its volume moves in 16 steps, 240 times a second, and the triangle can't change its
// volume at all, only stop. Those limits are the sound.
const vol16 = (v) => Math.round(Math.max(0, Math.min(1, v)) * 15) / 15;
const frames = (env) => (t) => vol16(env(Math.floor(t * 240) / 240));
function lfsr(sr, seconds, hz, short, env) {
  const x = buf(sr, seconds), e = frames(env);
  let reg = 1, ph = 0, out = 1;
  for (let i = 0; i < x.length; i++) {
    ph += hz / sr;
    while (ph >= 1) { ph -= 1; const bit = (reg ^ (reg >> (short ? 6 : 1))) & 1; reg = (reg >> 1) | (bit << 14); out = reg & 1 ? -1 : 1; }
    x[i] = out * e(i / sr);
  }
  return x;
}
// A pulse wave, high for `duty` of each cycle (12.5%, 25% or 50%), at freq(t), its corners smoothed so it doesn't alias
function pulseWave(sr, seconds, freq, duty, env) {
  const x = buf(sr, seconds), e = frames(env);
  let p = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / sr, dt = freq(t) / sr;
    x[i] = ((p < duty ? 1 : -1) + blep(p, dt) - blep((p - duty + 1) % 1, dt)) * e(t);
    p += dt;
    if (p >= 1) p -= 1;
  }
  return x;
}
// The triangle: 32 steps a cycle, on until `len`, then off (with a few milliseconds' fade so it doesn't pop)
function triangle(sr, seconds, freq, len) {
  const x = buf(sr, seconds), fade = 0.004;
  let p = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / sr, step = Math.floor(p * 32);
    x[i] = ((step < 16 ? 15 - step : step - 16) / 7.5 - 1) * (t < len ? 1 : Math.max(0, 1 - (t - len) / fade));
    p = (p + freq(t) / sr) % 1;
  }
  return x;
}
const chip = (x) => [soft(x, 0.4)];
function cKick(sr, v) {
  const x = triangle(sr, 0.3, (t) => 55 + 320 * Math.exp(-Math.floor(t * 240) / 240 / 0.02), 0.11 + 0.06 * v);
  return chip(add(x, lfsr(sr, 0.3, 20000, false, (t) => v * Math.exp(-t / 0.006)), 0.35));
}
function cSnare(sr, v) {
  const x = lfsr(sr, 0.4, 9000, false, (t) => Math.exp(-t / (0.05 + 0.05 * v)));
  return chip(add(x, pulseWave(sr, 0.4, (t) => 240 * Math.exp(-t / 0.04) + 120, 0.5, (t) => Math.exp(-t / 0.03)), 0.5));
}
const cClap = (sr, v) => chip(lfsr(sr, 0.4, 12000, false, (t) => (t < 0.03 ? Math.exp(-((t % 0.01) / 0.01) * 3) : 0.8 * Math.exp(-(t - 0.03) / 0.05))));
const cRim = (sr, v) => chip(pulseWave(sr, 0.12, () => 1661, 0.125, (t) => Math.exp(-t / 0.012)));
const cHat = (sr, v, tau) => chip(lfsr(sr, 0.2 + tau * 6, 30000, true, (t) => Math.exp(-t / tau)));
const cShaker = (sr, v) => chip(lfsr(sr, 0.2, 40000, false, (t) => (1 - Math.exp(-t / 0.004)) * Math.exp(-t / 0.02)));
const cBell = (sr, v) => chip(add(pulseWave(sr, 0.6, () => 784, 0.25, (t) => 0.6 * Math.exp(-t / 0.1)), pulseWave(sr, 0.6, () => 1175, 0.25, (t) => 0.6 * Math.exp(-t / 0.08))));
const cTom = (sr, v, f) => chip(add(triangle(sr, 0.4, (t) => f * (1 + Math.exp(-t / 0.04)), 0.2), lfsr(sr, 0.4, 5000, false, (t) => 0.4 * Math.exp(-t / 0.01)), 0.3));
const cCrash = (sr, v) => chip(lfsr(sr, 2, 14000, false, (t) => Math.exp(-t / 0.35)));
const cRide = (sr, v) => chip(add(lfsr(sr, 1.6, 11000, true, (t) => 0.5 * Math.exp(-t / 0.22)), pulseWave(sr, 1.6, () => 1568, 0.125, (t) => 0.6 * Math.exp(-t / 0.12))));
const cBoom = (sr, v) => chip(triangle(sr, 1, (t) => 50 + 60 * Math.exp(-t / 0.03), 0.6));
const cScratch = (sr, v) => chip(pulseWave(sr, 0.35, (t) => 320 + 250 * Math.sin(TAU * 14 * t), 0.25, (t) => (t < 0.28 ? 1 : 0)));
const cHorn = (sr, v) => chip(add(pulseWave(sr, 0.65, (t) => 466 * (1 + 0.01 * Math.sin(TAU * 6 * t)), 0.25, (t) => (t < 0.55 ? 0.8 : 0)), pulseWave(sr, 0.65, (t) => 699 * (1 + 0.01 * Math.sin(TAU * 6 * t)), 0.25, (t) => (t < 0.55 ? 0.5 : 0))));

// ---- The kitty kit ----
// A cat's voice: a buzzing throat at pitch f0(t), through three mouth resonances that move from "ee" through "ah"
// to "ow" (a cat's mouth is small, so they sit high)
const EE = [500, 2600, 3800], AH = [1100, 1900, 3600], OW = [650, 1100, 3200];
const between = (a, b, u) => a.map((x, i) => x + (b[i] - x) * Math.max(0, Math.min(1, u)));
function cat(sr, r, len, f0, shape, env) {
  const src = buf(sr, len + 0.05);
  let ph = 0;
  for (let i = 0; i < src.length; i++) {
    const t = i / sr;
    ph = (ph + f0(t) / sr) % 1;
    src[i] = (ph < 0.5 ? Math.sin(Math.PI * ph / 0.5) ** 2 : 0) - 0.25 + (r() * 2 - 1) * 0.06;
  }
  const out = buf(sr, len + 0.05);
  [[0, 120, 1], [1, 180, 0.7], [2, 250, 0.35]].forEach(([j, bw, g]) => add(out, sweep(src, sr, (t) => shape(t)[j], () => bw), g));
  for (let i = 0; i < out.length; i++) out[i] *= env(i / sr);
  return filter(out, 'hp', 200, 0.7, sr);
}
// Meow: the pitch up and back down, the mouth opening from ee to ah and closing to ow
function meow(sr, v, r, f, len) {
  const d = len * (0.94 + r() * 0.12);
  f *= 0.96 + r() * 0.08;
  return [cat(sr, r, d, (t) => f * (0.85 + 0.35 * Math.sin(Math.PI * Math.min(1, t / d * 1.15)) - 0.12 * t / d),
    (t) => (t / d < 0.35 ? between(EE, AH, t / d / 0.35) : between(AH, OW, (t / d - 0.6) / 0.4)),
    (t) => (1 - Math.exp(-t / 0.03)) * (t < d * 0.75 ? 1 : Math.max(0, (d - t) / (d * 0.25))))];
}
// Mrrp: the little rolled chirp a cat says hello with
const mrrp = (sr, v, r) => [cat(sr, r, 0.16, (t) => 700 + 2500 * t, (t) => between(OW, EE, t / 0.16), (t) => (1 - Math.exp(-t / 0.01)) * Math.max(0, 1 - t / 0.16) * (t < 0.09 ? 0.6 + 0.4 * Math.sin(TAU * 32 * t) : 1))];
// A bell on a collar: a little ball rattling inside a thin shell, the shell's modes ringing on every knock
function jingle(sr, v, r, f, knocks, ring_) {
  const x = buf(sr, 0.1 + knocks * 0.03 + ring_ * 4);
  let at = 0;
  for (let k = 0; k < knocks; k++) {
    const a = Math.pow(0.7, k) * (0.6 + 0.4 * r());
    [[1, 1], [1.52, 0.7], [2.17, 0.5], [2.88, 0.3]].forEach(([m, g]) => ring(x, sr, f * m * (1 + (r() - 0.5) * 0.01), a * g, ring_ / (1 + m * 0.3), { from: at, phase: r() * TAU }));
    at += 0.008 + r() * 0.02;
  }
  return [filter(x, 'hp', 1500, 0.7, sr)];
}
// Pfft: a puff of breath through the teeth, with the p before it
function pfft(sr, v, r) {
  const x = noise(sr, 0.35, r, (t) => (1 - Math.exp(-t / 0.002)) * Math.exp(-t / (0.035 + 0.04 * v)));
  filter(x, 'hp', 1200, 0.7, sr); filter(x, 'pk', 3800, 1, sr, 6); filter(x, 'lp', 7000, 0.7, sr);
  add(x, unit(filter(pulse(buf(sr, 0.05), sr, 1, 0.003), 'lp', 500, 0.7, sr), sr, 0.01), 0.4 * v);
  return [x];
}
// The hiss of a very annoyed cat
function hiss(sr, v, r) {
  return [0, 1].map(() => {
    const x = noise(sr, 1.2, r, (t) => (1 - Math.exp(-t / 0.03)) * Math.exp(-t / (0.25 + 0.1 * v)) * (1 + (r() < 0.002 ? 4 : 0)));
    filter(x, 'hp', 2000, 0.7, sr); filter(x, 'pk', 4500, 1.2, sr, 7);
    return filter(x, 'lp', 9000, 0.7, sr);
  });
}
// A purr: the throat rumbling about 26 times a second, with a low hum under it
function purr(sr, v, r, len) {
  const x = buf(sr, len + 0.05);
  for (let i = 0; i < x.length; i++) {
    const t = i / sr, ph = (t * 26) % 1, beat = ph < 0.45 ? Math.sin(Math.PI * ph / 0.45) : 0;
    const env = (1 - Math.exp(-t / 0.02)) * (t < len * 0.8 ? 1 : Math.max(0, (len - t) / (len * 0.2)));
    x[i] = ((r() * 2 - 1) * 0.6 + Math.sin(TAU * 52 * t)) * beat * env;
  }
  return [filter(filter(x, 'lp', 400, 0.7, sr), 'hp', 30, 0.7, sr)];
}
// Claws on the scratching post: three strokes of shredding
function claws(sr, v, r) {
  const x = buf(sr, 0.4);
  [0, 0.11, 0.22].forEach((at) => {
    const s = noise(sr, 0.08, r, (t) => Math.sin(Math.PI * Math.min(1, t / 0.07)) * (r() < 0.08 ? 3 : 1));
    add(x, sweep(s, sr, (t) => 1500 + 25000 * t, () => 900), 1, at * sr);
  });
  return [filter(x, 'hp', 800, 0.7, sr)];
}
// Kibble in a bowl: the shaker's beads, bigger, in something ceramic
function kibble(sr, v, r) {
  const n = Math.round(sr * 0.22), hits = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / sr, e = t < 0.02 ? t / 0.02 : Math.exp(-(t - 0.02) / 0.04); if (r() < 0.012 * e) hits[i] = (r() * 2 - 1) * e; }
  const out = buf(sr, 0.22);
  [[1300, 6, 0.7], [3100, 5, 1], [5200, 4, 0.5]].forEach(([f, q, g]) => add(out, filter(hits.slice(), 'bp', f * (0.95 + r() * 0.1), q, sr), g));
  return [filter(unit(out, sr, 0.08), 'hp', 900, 0.7, sr)];
}
// A paw on a cushion: a soft, low kick, and a little rumble
function paw(sr, v, r, k) {
  const x = kick(sr, v, r, k, { f0: 58, decay: 0.22, click: 0.2, clickTone: 1200 })[0];
  add(x, unit(purr(sr, v, r, 0.15)[0], sr, 0.1), 0.15);
  return [x];
}

// ---- The kits ----
// For each sound: make(sampleRate, velocity, random, take) gives its channels; layers are the velocities it's
// rendered at; takes, how many different hits per layer; peak, how loud the hardest take is.
const STUDIO = {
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
// The same drums tuned down and damped (o), then through dust() (d)
const dusted = (s, o, d, more) => Object.assign({}, s, { make: (sr, v, r, k) => dust(s.make(sr, v, r, k, o), sr, r, d) }, more);
const DUSTY = {
  kick: dusted(STUDIO.kick, { f0: 46, decay: 0.32, click: 0.5, clickTone: 2500 }, { tone: 4500, drive: 1.8, room: 0.5 }),
  snare: dusted(STUDIO.snare, { f0: 200, wires: 0.7, decay: 0.85 }, { tone: 6500, drive: 2.2, room: 1.6 }, { takes: 3 }),
  clap: dusted(STUDIO.clap, {}, { tone: 6000, room: 1.3 }),
  rim: dusted(STUDIO.rim, {}, { tone: 6500, drive: 1.8, room: 1.5 }),
  hat: dusted(STUDIO.hat, { decay: 0.8 }, { tone: 8000, drive: 1.2, room: 0.4 }),
  open: dusted(STUDIO.open, { decay: 0.6 }, { tone: 8000, room: 0.4 }, { takes: 2 }),
  shaker: dusted(STUDIO.shaker, {}, { tone: 7500, room: 0.6 }),
  bell: dusted(STUDIO.bell, {}, { tone: 5000 }),
  tomHi: dusted(STUDIO.tomHi, {}, { tone: 5000 }),
  tomMid: dusted(STUDIO.tomMid, {}, { tone: 5000 }),
  tomLo: dusted(STUDIO.tomLo, {}, { tone: 5000 }),
  crash: dusted(STUDIO.crash, {}, { tone: 7000, room: 0.3 }, { takes: 2 }),
  ride: dusted(STUDIO.ride, {}, { tone: 7500, room: 0.3 }, { takes: 2 }),
  boom: dusted(STUDIO.boom, {}, { tone: 2500, drive: 2 }),
  scratch: dusted(STUDIO.scratch, {}, { tone: 6000 }),
  horn: dusted(STUDIO.horn, {}, { tone: 6000 })
};
const ELECTRO = {
  kick: { make: eKick, layers: [0.5, 1], takes: 2, peak: 0.95 },
  snare: { make: eSnare, layers: [0.4, 1], takes: 3, peak: 0.8 },
  clap: { make: eClap, layers: [1], takes: 3, peak: 0.75 },
  rim: { make: eRim, layers: [1], takes: 2, peak: 0.6 },
  hat: { make: (sr, v, r) => eHat(sr, v, r, 0.3, 0.008 + 0.012 * v), layers: [0.4, 1], takes: 3, peak: 0.42 },
  open: { make: (sr, v, r) => eHat(sr, v, r, 1.2, 0.12 + 0.1 * v), layers: [1], takes: 2, peak: 0.4 },
  shaker: { make: eShaker, layers: [1], takes: 3, peak: 0.38 },
  bell: { make: eBell, layers: [1], takes: 1, peak: 0.45 },
  tomHi: { make: (sr, v, r) => eTom(sr, v, r, 200), layers: [1], takes: 1, peak: 0.8 },
  tomMid: { make: (sr, v, r) => eTom(sr, v, r, 140), layers: [1], takes: 1, peak: 0.8 },
  tomLo: { make: (sr, v, r) => eTom(sr, v, r, 95), layers: [1], takes: 1, peak: 0.85 },
  crash: { make: eCymbal, layers: [1], takes: 2, peak: 0.45 },
  ride: { make: eRide, layers: [1], takes: 2, peak: 0.4 },
  boom: STUDIO.boom, scratch: STUDIO.scratch, horn: STUDIO.horn
};
// The same drums with different heads, tunings and rooms (o), and anything else done to them (then)
const varied = (s, o, then, more) => Object.assign({}, s, { make: (sr, v, r, k) => then(s.make(sr, v, r, k, o), sr, r) }, more);
const JAZZ = {
  kick: varied(STUDIO.kick, { f0: 64, decay: 0.75, click: 0.35, clickTone: 2000 }, (chs) => chs),
  snare: { make: brush, layers: [0.3, 0.7, 1], takes: 4, peak: 0.7 },
  clap: STUDIO.clap, rim: STUDIO.rim,
  hat: varied(STUDIO.hat, { decay: 1.3 }, (chs, sr) => darker(chs, sr, 9000)),
  open: varied(STUDIO.open, { decay: 0.8 }, (chs, sr) => darker(chs, sr, 9000), { takes: 2 }),
  shaker: STUDIO.shaker, bell: STUDIO.bell,
  tomHi: { make: (sr, v, r) => tom(sr, v, r, 240, 0.9), layers: [0.5, 1], takes: 2, peak: 0.75 },
  tomMid: { make: (sr, v, r) => tom(sr, v, r, 180, 1), layers: [0.5, 1], takes: 2, peak: 0.75 },
  tomLo: { make: (sr, v, r) => tom(sr, v, r, 130, 1.2), layers: [0.5, 1], takes: 2, peak: 0.8 },
  crash: varied(STUDIO.crash, {}, (chs, sr) => darker(chs, sr, 8000), { takes: 2, peak: 0.42 }),
  ride: varied(STUDIO.ride, { ping: 0.8, pingLevel: 0.3, pingWidth: 60, wash: 1.6, t60: 3.4 }, (chs, sr) => darker(chs, sr, 7000), { takes: 3, peak: 0.4 }),
  boom: STUDIO.boom, scratch: STUDIO.scratch, horn: STUDIO.horn
};
const big = (gate, wet) => (chs, sr) => gated(chs, sr, { gate, wet });
const ARENA = {
  kick: varied(STUDIO.kick, { f0: 52, decay: 0.5, click: 1.3, clickTone: 6000 }, big(0.18, 0.25)),
  snare: varied(STUDIO.snare, { f0: 196, wires: 0.9, decay: 1.1 }, big(0.32, 1), { takes: 3 }),
  clap: varied(STUDIO.clap, {}, big(0.28, 0.8)),
  rim: varied(STUDIO.rim, {}, big(0.2, 0.5)),
  hat: STUDIO.hat, open: STUDIO.open, shaker: STUDIO.shaker, bell: STUDIO.bell,
  tomHi: { make: (sr, v, r) => gated(tom(sr, v, r, 150, 1), sr, { gate: 0.36, wet: 0.7 }), layers: [0.5, 1], takes: 2, peak: 0.8 },
  tomMid: { make: (sr, v, r) => gated(tom(sr, v, r, 112, 1.1), sr, { gate: 0.38, wet: 0.7 }), layers: [0.5, 1], takes: 2, peak: 0.8 },
  tomLo: { make: (sr, v, r) => gated(tom(sr, v, r, 82, 1.3), sr, { gate: 0.4, wet: 0.7 }), layers: [0.5, 1], takes: 2, peak: 0.85 },
  crash: STUDIO.crash, ride: STUDIO.ride, boom: STUDIO.boom, scratch: STUDIO.scratch, horn: STUDIO.horn
};
const one = (make, peak, layers = [1], takes = 1) => ({ make, layers, takes, peak });
const CHIP = {
  kick: one(cKick, 0.9, [0.5, 1]), snare: one(cSnare, 0.6, [0.4, 1]), clap: one(cClap, 0.55), rim: one(cRim, 0.4),
  hat: one((sr, v) => cHat(sr, v, 0.02 + 0.015 * v), 0.3, [0.4, 1]), open: one((sr, v) => cHat(sr, v, 0.18), 0.3),
  shaker: one(cShaker, 0.25), bell: one(cBell, 0.35),
  tomHi: one((sr, v) => cTom(sr, v, 200), 0.6), tomMid: one((sr, v) => cTom(sr, v, 140), 0.6), tomLo: one((sr, v) => cTom(sr, v, 95), 0.65),
  crash: one(cCrash, 0.35), ride: one(cRide, 0.3), boom: one(cBoom, 0.8), scratch: one(cScratch, 0.4), horn: one(cHorn, 0.35)
};
const KITTY = {
  kick: one(paw, 0.9, [0.5, 1], 2), snare: one(pfft, 0.6, [0.4, 1], 3), clap: one(mrrp, 0.55, [1], 2),
  rim: one((sr, v, r) => { const x = pulse(buf(sr, 0.1), sr, 1, 0.0001); ring(x, sr, 2600, 0.4, 0.03); ring(x, sr, 4900, 0.3, 0.02); return [filter(x, 'hp', 1500, 0.7, sr)]; }, 0.45, [1], 2),
  hat: one((sr, v, r) => jingle(sr, v, r, 4300, 2, 0.06), 0.35, [1], 4), open: one((sr, v, r) => jingle(sr, v, r, 4300, 7, 0.2), 0.32, [1], 3),
  shaker: one(kibble, 0.35, [1], 3), bell: one((sr, v, r) => jingle(sr, v, r, 1850, 2, 0.5), 0.45, [1], 2),
  tomHi: one((sr, v, r) => meow(sr, v, r, 900, 0.28), 0.55, [1], 3), tomMid: one((sr, v, r) => meow(sr, v, r, 620, 0.38), 0.55, [1], 3),
  tomLo: one((sr, v, r) => meow(sr, v, r, 420, 0.5), 0.6, [1], 3),
  crash: one(hiss, 0.4, [1], 2), ride: one((sr, v, r) => jingle(sr, v, r, 3100, 1, 0.9), 0.35, [1], 3),
  boom: one((sr, v, r) => purr(sr, v, r, 0.9), 0.8), scratch: one(claws, 0.5, [1], 2),
  horn: one((sr, v, r) => [soft(meow(sr, v, r, 520, 0.75)[0], 1.5)], 0.6)
};
export const KITS = { studio: STUDIO, dusty: DUSTY, electro: ELECTRO, jazz: JAZZ, arena: ARENA, chip: CHIP, kitty: KITTY };
// What a kit does to the whole mix: the dusty one plays on a record (surface noise), through tape (the keys wobble)
// with the top end rolled off, and the bass warm and round (its top rolled off further)
export const KIT_FX = { studio: {}, dusty: { vinyl: 1, wow: 1, tone: 9500, bassTone: 1100 }, electro: {}, jazz: {}, arena: {}, chip: {}, kitty: {} };

// Render one sound of a kit: [{ v, takes: [[left, right?], ...] }, ...], scaled so the hardest take peaks at `peak`
// and the softer layers keep their place below it
export function render(kind, sr, kit = 'studio') {
  const s = KITS[kit][kind], seed = [...kit + kind].reduce((h, c) => h * 31 + c.charCodeAt(0), 7) >>> 0;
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

// ---- The keys: an electric piano, the kind with tines ----
// A felt hammer hits a thin steel tine, which rings at the note's pitch plus a bright overtone of its own (a
// clamped bar's second mode, 6.27 times up) that dies in a few tens of milliseconds: the "ding". A tone bar tuned
// alongside makes it beat ever so slightly. The pickup is a magnet a little off-center of the tine, which bends the
// sound more the further the tine swings: soft notes come out round, hard ones with a growl (the "bark").
// It's rendered every few semitones at two strengths; the engine bends the nearest one to the note it needs.
export const KEYS = { from: 33, to: 87, every: 3, layers: [0.45, 0.9], seconds: 3.4 };
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function epiano(sr, midi, v, r) {
  const f = mtof(midi), x = buf(sr, KEYS.seconds), t60 = Math.max(2.2, 8 - (midi - 36) * 0.11);
  const k = 0.7 + 2.8 * v, off = 0.32, norm = Math.tanh(k * off), ding = f * 6.27 < sr * 0.45 ? 0.35 * v : 0;
  const p1 = r() * TAU, p2 = r() * TAU;
  for (let i = 0; i < x.length; i++) {
    const t = i / sr;
    const env = Math.exp(-t * 6.9 / t60) * (0.7 + 0.3 * Math.exp(-t / 0.25)) * (1 - Math.exp(-t / 0.0015));
    const tine = (Math.sin(TAU * f * t + p1) + 0.04 * Math.sin(TAU * f * 1.0013 * t + p2)) * env * (0.35 + 0.65 * v);
    x[i] = (Math.tanh(k * (tine + off)) - norm) / k + ding * Math.sin(TAU * f * 6.27 * t + p2) * Math.exp(-t / 0.015) * env;
  }
  add(x, filter(noise(sr, 0.02, r, decays(0.003)), 'lp', 900, 0.7, sr), 0.04 * v);
  filter(x, 'hp', 50, 0.7, sr);
  return filter(x, 'lp', 4500 + 5000 * v, 0.7, sr);
}
// [{ midi, layers: [{ v, take }] }], each note's hard layer peaking at 0.5 and the soft one at its natural level below
export function renderKeys(sr) {
  const out = [];
  for (let m = KEYS.from; m <= KEYS.to; m += KEYS.every) {
    const layers = KEYS.layers.map((v, i) => ({ v, take: epiano(sr, m, v, seeded(m * 13 + i)) }));
    const k = 0.5 / peak(layers[layers.length - 1].take);
    layers.forEach((l) => { for (let i = 0; i < l.take.length; i++) l.take[i] *= k; fadeTail(l.take, sr); });
    out.push({ midi: m, layers });
  }
  return out;
}

// ---- The bass guitars ----
// A plucked string, worked out the way Karplus and Strong did it: a burst of noise goes round a loop one period long,
// through a filter that takes a little of the top off each time round, so what's left rings at the note's pitch and
// goes duller as it dies away, the way a string does. Where it's plucked, and where the pickup listens, each cancel
// a set of harmonics; that, and how bright the loop is, is most of the difference between one bass and another.
// Rendered every few semitones (they're all played at the same strength) and bent to the note when played.
export const BASS_NOTES = { from: 31, to: 61, every: 3, seconds: 2.6 };
function string(sr, f, r, o) {
  const n = Math.round(sr * BASS_NOTES.seconds), y = new Float32Array(n), P = sr / f;
  const c = o.bright, delay = P - (1 - c) / c, g = Math.pow(0.001, 1 / (o.t60 * f));
  const L = Math.round(P), exc = new Float32Array(L);
  for (let i = 0; i < L; i++) exc[i] = r() * 2 - 1;
  filter(exc, 'lp', o.pluck, 0.7, sr);
  const at = Math.max(1, Math.round(P * o.where));
  for (let i = L - 1; i >= at; i--) exc[i] -= exc[i - at];
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const p = i - delay, i0 = Math.floor(p);
    const back = i0 >= 0 ? y[i0] + (y[i0 + 1] - y[i0]) * (p - i0) : 0;
    lp += c * (back - lp);
    y[i] = (i < L ? exc[i] : 0) + g * lp;
  }
  if (!o.pickup) return filter(y, 'hp', 30, 0.7, sr);
  const d = Math.round(P * o.pickup), out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = y[i] - (i >= d ? y[i - d] : 0);
  return out;
}
// The electric: plucked by a finger near the neck, heard by a pickup near the bridge, warmed up a little by the amp
function fingerBass(sr, midi, r) {
  const x = string(sr, mtof(midi), r, { bright: 0.5, t60: 6, pluck: 1600, where: 0.24, pickup: 0.13 });
  filter(x, 'lp', 2600, 0.7, sr); filter(x, 'pk', 90, 1, sr, 3);
  const k = 1 / (peak(x) || 1);
  for (let i = 0; i < x.length; i++) x[i] *= k;
  return soft(x, 1.3);
}
// The upright: a darker, shorter ring, a wooden body that booms around 100 Hz, and the thump of the finger against
// the fingerboard
function uprightBass(sr, midi, r) {
  const x = string(sr, mtof(midi), r, { bright: 0.28, t60: 4, pluck: 650, where: 0.3 });
  const thump = filter(noise(sr, 0.05, r, decays(0.012)), 'lp', 350, 0.7, sr);
  add(unit(x, sr, 0.2), unit(thump, sr, 0.03), 0.35);
  filter(x, 'pk', 105, 1.2, sr, 5); filter(x, 'pk', 210, 1.5, sr, 2); filter(x, 'lp', 1500, 0.7, sr);
  return filter(x, 'hp', 35, 0.7, sr);
}
// { finger: [{ midi, take }], upright: [...] }, every note peaking at 0.6
export function renderBasses(sr) {
  const out = {};
  [['finger', fingerBass], ['upright', uprightBass]].forEach(([name, make]) => {
    out[name] = [];
    for (let m = BASS_NOTES.from; m <= BASS_NOTES.to; m += BASS_NOTES.every) {
      const take = make(sr, m, seeded(m * 7 + name.length)), k = 0.6 / (peak(take) || 1);
      for (let i = 0; i < take.length; i++) take[i] *= k;
      fadeTail(take, sr);
      out[name].push({ midi: m, take });
    }
  });
  return out;
}

// ---- A record's surface ----
// To loop under the music: hiss, a low rumble, and crackle (lots of tiny clicks, now and then a pop). The end fades
// into the start, so the loop has no seam.
export function vinyl(sr, seconds = 6) {
  const r = seeded(33), n = Math.round(sr * seconds), fade = Math.round(sr * 0.1);
  return [0, 1].map(() => {
    const x = buf(sr, seconds + 0.1);
    add(x, unit(filter(filter(noise(sr, seconds + 0.1, r, () => 1), 'hp', 1500, 0.7, sr), 'lp', 7000, 0.7, sr), sr, 1), 0.012);
    add(x, unit(filter(noise(sr, seconds + 0.1, r, () => 1), 'lp', 40, 0.7, sr), sr, 1), 0.01);
    for (let i = 0; i < x.length; i++) {
      if (r() >= 18 / sr) continue;
      const a = 0.02 + 0.5 * Math.pow(r(), 4), len = Math.round(sr * (0.0002 + 0.001 * r()));
      for (let j = 0; j < len && i + j < x.length; j++) x[i + j] += a * (r() * 2 - 1) * (1 - j / len);
    }
    filter(x, 'hp', 30, 0.7, sr);
    for (let i = 0; i < fade; i++) x[i] = x[i] * (i / fade) + x[n + i] * (1 - i / fade);
    return x.slice(0, n);
  });
}

// ---- Jobs, for the worker (or the page) to render: a kit's drums one by one, or the keys and the record ----
export function* parts(job, sr) {
  if (job.kit) for (const kind of Object.keys(KITS[job.kit])) yield [kind, render(kind, sr, job.kit)];
  else { yield ['keys', renderKeys(sr)]; yield ['basses', renderBasses(sr)]; yield ['vinyl', vinyl(sr)]; }
}

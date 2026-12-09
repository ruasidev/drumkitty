// The beat language: how a beat is written, and how it turns into sound.
//
// Underneath, everything is an event: [at, instrument, velocity], with `at` in sixteenths from the top of the bar
// (fractions welcome: triplets, flams, anything off the grid). Grids, fills and bass lines all compile down to
// events, and the sequencer only ever plays events. So most of a beat is written as grids, because they're quick,
// and anything a grid can't say is written as events, or as a function that makes them bar by bar. Nothing unusual
// needs a change to the engine.
//
//   beat('file.mew', {
//     name: 'Name', bpm: 120, meter: '4/4',          // meters: see METERS in sequencer.js
//     swing: 0.2,                                     // off-beat sixteenths pushed late (0 to 1 of a sixteenth)
//     swing8: 0.6,                                    // off-beat eighths pushed late too (the jazz lilt)
//     fills: ['toms', 'stop'],                        // the kinds of fill that suit it (fills.js); crash: false for none
//     tracks: {
//       kick: 'x...|...x|..x.|....',                  // a grid: one character per sixteenth (see CHARS)
//       hat: ['x.o.|x.o.|x.o.|x.o.', 'x.o.|x.o.|x.o.|xrxr'],   // a list: one grid per bar, taking turns
//       snare: { grid: '....|x...|....|x...', nudge: 12, gain: 0.9 },   // played 12 ms late, a little softer
//       bell: { grid: 'x..', loop: true },            // loops on its own, whatever the bar length (polymeter)
//     },
//     events: [[10.667, 'tomHi', 0.8]],               // notes anywhere in every bar
//     each: (bar, rng) => bar % 4 === 3 ? [[14, 'horn', 1]] : [],   // more notes, worked out bar by bar
//     bass: { notes: 'c---|..e.|....|g...', type: 'finger' },  // a letter is a note, - holds it (types: BASSES)
//     keys: { chords: ['Dm9:8 G13:8', 'Cmaj9:16'], strum: 1 },    // chords for the electric piano (see readChords)
//     kit: 'dusty',                                   // studio, dusty or electro (KITS in sequencer.js)
//   })

import { KIT_IDS, METERS, KITS, BASSES } from './sequencer.js';
import { HANDS } from './fills.js';

// Grid characters. Anything else (| spaces) is just for reading and is dropped; . is a rest.
//   x o g   accent, normal, ghost          1-9   an exact velocity, 0.1 to 0.9
//   r t R   a roll of 2, 3 or 4 hits inside the sixteenth
//   f       a flam: a soft grace note just before the hit
//   ?       maybe: a normal hit, half the time
export const CHARS = { x: 1, o: 0.7, g: 0.3, r: 0.85, t: 0.85, R: 0.85, f: 1, '?': 0.7 };
for (let d = 1; d <= 9; d++) CHARS[d] = d / 10;
const ROLLS = { r: 2, t: 3, R: 4 };
export const GRID_CHARS = /^[.xogrtRf?1-9]*$/;
// Bass notes: a letter is a note (lower case from C2 up, upper case an octave higher), - holds it
export const NOTE = { c: 36, d: 38, e: 40, f: 41, g: 43, a: 45, b: 47 };
// Instruments an event may name beyond the kit: the reversed cymbal, and the choke that grabs the crash
export const EXTRA = ['swell', 'choke'];

export const strip = (s) => String(s).replace(/[|\s]/g, '');

// ---- Helpers for beats that improvise (they're also there for each: in Beat Script, and in the terminal) ----
export const chance = (rng, p) => rng() < p;
export const pickOf = (rng, a) => a[Math.floor(rng() * a.length)];

// ---- Helpers that make grids ----
// k hits spread as evenly as possible over n steps, turned by rot (the first one accented, the rest `ch`)
export function euclid(k, n, rot = 0, ch = 'o') {
  let out = '';
  for (let i = 0; i < n; i++) {
    const j = (i + rot) % n;
    out += Math.floor(j * k / n) !== Math.floor((j - 1) * k / n) ? (j === 0 ? 'x' : ch) : '.';
  }
  return out;
}
// The same grid n times over
export const times = (grid, n) => strip(grid).repeat(n);

// ---- Writing a beat ----
// Tidy up a beat as written: every track becomes { grids: [...], loop, nudge, gain }, every bass line a list
export function beat(file, def) {
  const tracks = {};
  for (const id of Object.keys(def.tracks || {})) tracks[id] = toTrack(def.tracks[id]);
  const out = { file, name: def.name || file, bpm: def.bpm || 120, meter: def.meter || '4/4', swing: def.swing || 0, tracks };
  for (const k of ['swing8', 'fills', 'crash', 'events', 'each', 'kit', 'group']) if (def[k] !== undefined) out[k] = def[k];
  if (def.bass) {
    const notes = Array.isArray(def.bass.notes) ? def.bass.notes : [def.bass.notes];
    out.bass = { lines: notes.map(strip), type: def.bass.type || 'synth', glide: !!def.bass.glide, wobble: def.bass.wobble || 0 };
  }
  if (def.keys) {
    const chords = Array.isArray(def.keys.chords) ? def.keys.chords : [def.keys.chords];
    out.keys = { lines: chords.map((c) => String(c).trim().replace(/\s+/g, ' ')), strum: def.keys.strum === undefined ? 1 : def.keys.strum };
  }
  return out;
}

// ---- Chords, for the keys ----
// A chord line is chords and rests, each with its length in sixteenths after a colon: 'Dm9:8 G13:8', '.:4 Cmaj7:12'
// (no length means a beat, 4). A chord is a root (A to G, maybe # or b), a kind from CHORDS, and maybe a bass note
// to put under it: Am7, F#m7b5, Ebmaj9, C/E.
export const CHORDS = {
  '': [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 69: [0, 4, 9, 14], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14],
  7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], mmaj7: [0, 3, 7, 11], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9], '7sus4': [0, 5, 7, 10],
  9: [0, 4, 10, 14], maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], '7b9': [0, 4, 10, 13], '7#9': [0, 4, 10, 15], '9sus4': [0, 5, 10, 14],
  11: [0, 7, 10, 14, 17], m11: [0, 3, 10, 14, 17], 13: [0, 4, 10, 14, 21], maj13: [0, 4, 11, 14, 21], m13: [0, 3, 10, 14, 21]
};
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitchClass = (s) => (PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0) + 12) % 12;
// The notes of a chord as midi numbers, voiced the way a keyboard player might: the root low (A2 to G#3), the rest
// stacked above it, a slash bass under it all. null if it isn't a chord.
export function chordNotes(name) {
  const m = /^([A-G][#b]?)([a-z0-9#]*)(?:\/([A-G][#b]?))?$/.exec(name);
  if (!m || !CHORDS[m[2]]) return null;
  const root = 45 + (pitchClass(m[1]) + 3) % 12, notes = CHORDS[m[2]].map((i) => root + i);
  if (m[3]) notes.unshift(root - ((root - pitchClass(m[3]) + 120) % 12 || 12));
  return notes;
}
// A chord line as [{ at, len, name }] (rests left out, `total` its length in sixteenths), or a string saying what's
// wrong with it
export function readChords(line) {
  const out = [];
  let at = 0;
  for (const tok of String(line).trim().split(/\s+/).filter(Boolean)) {
    const m = /^([^:]+)(?::(\d+(?:\.\d+)?))?$/.exec(tok), name = m && m[1], len = m && m[2] !== undefined ? +m[2] : 4;
    if (!m || !(len > 0)) return '"' + tok + '" should be a chord and a length, like Dm9:8';
    if (name !== '.' && !chordNotes(name)) return '"' + name + '" isn\'t a chord I know (try Dm9, G7, Cmaj7, F#m7b5, C/E)';
    if (name !== '.') out.push({ at, len, name });
    at += len;
  }
  out.total = at;
  return out;
}
// A chord line squeezed or stretched to `steps` sixteenths (for a new time signature): the last chord gets shorter,
// or a rest is added
function fitChords(line, steps) {
  const c = readChords(line);
  if (typeof c === 'string') return line;
  const toks = [];
  let at = 0;
  c.forEach((x) => {
    if (x.at >= steps) return;
    if (x.at > at) toks.push('.:' + (x.at - at));
    const len = Math.min(x.len, steps - x.at);
    toks.push(x.name + ':' + len);
    at = x.at + len;
  });
  return toks.join(' ') || '.:' + steps;
}

// ---- Code in a beat: each(bar, rng), written as text ----
// Beat Script's each: line (and the terminal) take a function, or just an expression in bar and rng, giving the
// bar's extra events. It can use the helpers below. Returns the function (its source kept on it as .src), or throws
// with what's wrong.
export const HELPERS = { chance, pickOf, euclid: (k, n, rot, ch) => euclid(k, n, rot, ch), times: (g, n) => times(g, n), Math };
export function compileEach(src) {
  src = String(src).trim();
  const isFn = /^(function\b|\(?[\w\s,]*\)?\s*=>)/.test(src);
  // eslint-disable-next-line no-new-func
  const make = new Function('h', 'with (h) { return ' + (isFn ? '(' + src + ')' : '(bar, rng) => (' + src + ')') + '; }');
  const fn = make(HELPERS);
  if (typeof fn !== 'function') throw new Error('each: needs a function, or an expression in bar and rng');
  const ok = new Set(KIT_IDS.concat(EXTRA));
  for (let bar = 0; bar < 4; bar++) {
    const ev = fn(bar, Math.random);
    if (ev === undefined || ev === null) continue;
    if (!Array.isArray(ev)) throw new Error('each: should give a list of [at, instrument, velocity]');
    const bad = ev.find((e) => !Array.isArray(e) || typeof e[0] !== 'number' || !ok.has(e[1]));
    if (bad) throw new Error('each: ' + JSON.stringify(bad) + ' isn\'t [at, instrument, velocity] with an instrument from the kit');
  }
  fn.src = src;
  return fn;
}
// A function's source on one line, for Beat Script
export function eachSource(fn) {
  return (fn.src || String(fn)).replace(/\s*\n\s*/g, ' ');
}
export function toTrack(t) {
  if (typeof t === 'string') return { grids: [strip(t)], loop: false, nudge: 0, gain: 1 };
  if (Array.isArray(t)) return { grids: t.map(strip), loop: false, nudge: 0, gain: 1 };
  const g = Array.isArray(t.grid) ? t.grid : [t.grid];
  return { grids: g.map(strip), loop: !!t.loop, nudge: t.nudge || 0, gain: t.gain === undefined ? 1 : t.gain };
}

// ---- Reading a beat back, bar by bar (the grid on screen shows these) ----
// The character a track plays at step s of a bar: loops run on from bar to bar; lists take turns
export function charAt(track, bar, s, steps) {
  if (track.loop) { const g = track.grids[0]; return g[(bar * steps + s) % g.length]; }
  const g = track.grids[bar % track.grids.length];
  return g[s] || '.';
}
export function gridFor(track, bar, steps) {
  let out = '';
  for (let s = 0; s < steps; s++) out += charAt(track, bar, s, steps);
  return out;
}
// Change one step as it appears in a given bar (writing into whichever grid that bar plays)
export function setStep(b, id, bar, s, ch) {
  const steps = METERS[b.meter].steps;
  const track = b.tracks[id] || (b.tracks[id] = { grids: ['.'.repeat(steps)], loop: false, nudge: 0, gain: 1 });
  const k = track.loop ? 0 : bar % track.grids.length, g = track.grids[k];
  const i = track.loop ? (bar * steps + s) % g.length : s;
  track.grids[k] = g.slice(0, i) + ch + g.slice(i + 1);
}
// A new bar length: keep what fits, repeat it into a longer bar (loops keep their own length)
export function refit(b, meter) {
  const steps = METERS[meter].steps;
  const fit = (g) => Array.from({ length: steps }, (_, i) => g[i % g.length] || '.').join('');
  for (const id of Object.keys(b.tracks)) if (!b.tracks[id].loop) b.tracks[id].grids = b.tracks[id].grids.map(fit);
  if (b.bass) b.bass.lines = b.bass.lines.map((l) => fit(l).replace(/^-+/, (m) => '.'.repeat(m.length)));
  if (b.keys) b.keys.lines = b.keys.lines.map((l) => fitChords(l, steps));
  b.meter = meter;
}

// ---- Bars: the parts of a beat that take turns bar by bar ----
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
// How many bars before it all comes round again (lists of different lengths meet at their least common multiple;
// loops are left out, they run on regardless), at most 16
export function barsIn(b) {
  let n = 1;
  const meet = (k) => { n = Math.min(16, n * k / gcd(n, k)); };
  Object.values(b.tracks).forEach((t) => { if (!t.loop) meet(t.grids.length); });
  if (b.bass) meet(b.bass.lines.length);
  if (b.keys) meet(b.keys.lines.length);
  return n;
}
// Write every part out bar by bar for n bars, so any bar can be changed on its own. It plays exactly the same.
export function spreadBars(b, n) {
  const out = (list) => Array.from({ length: n }, (_, i) => list[i % list.length]);
  Object.values(b.tracks).forEach((t) => { if (!t.loop) t.grids = out(t.grids); });
  if (b.bass) b.bass.lines = out(b.bass.lines);
  if (b.keys) b.keys.lines = out(b.keys.lines);
}
// A loop written out bar by bar, for as many bars as it takes to meet the bar line again, so a step can change in one
// bar only. It plays exactly the same. False (and left a loop) if that wouldn't come round within 16 bars.
export function unloop(b, id) {
  const t = b.tracks[id], steps = METERS[b.meter].steps;
  if (!t || !t.loop) return true;
  const len = t.grids[0].length, bars = len / gcd(len, steps), n = barsIn(b);
  if (n * bars / gcd(n, bars) > 16) return false;
  t.grids = Array.from({ length: bars }, (_, bar) => gridFor(t, bar, steps));
  t.loop = false;
  return true;
}
// Do fn to every part's list of bars (drums that aren't loops, the bass, the keys), written out bar by bar first
function everyPart(b, fn) {
  spreadBars(b, barsIn(b));
  Object.values(b.tracks).forEach((t) => { if (!t.loop) fn(t.grids); });
  if (b.bass) fn(b.bass.lines);
  if (b.keys) fn(b.keys.lines);
}
// A new bar after bar `at`, a copy of it to change
export function addBar(b, at) { everyPart(b, (list) => list.splice(at + 1, 0, list[at])); }
// Bar `at` taken out (unless it's the only one)
export function deleteBar(b, at) { if (barsIn(b) > 1) everyPart(b, (list) => list.splice(at, 1)); }
// Bar `at`'s drums emptied (the bass and chords stay)
export function clearBar(b, at) {
  const empty = '.'.repeat(METERS[b.meter].steps);
  spreadBars(b, barsIn(b));
  Object.values(b.tracks).forEach((t) => { if (!t.loop) t.grids[at] = empty; });
}

// ---- Swing, as a warp of time ----
// Within each pair of sixteenths the middle moves late by `swing` (and within each beat the middle eighth by
// `swing8`); everything between stretches to fit. Because it warps time rather than nudging grid steps, notes off
// the grid swing along with everything else.
function warp(q, period, shift) {
  const base = Math.floor(q / period) * period, x = q - base, mid = period / 2;
  return base + (x <= mid ? x * (mid + shift) / mid : mid + shift + (x - mid) * (mid - shift) / mid);
}
export function swingAt(b, at) {
  let p = at;
  if (b.swing8) p = warp(p, 4, b.swing8);
  if (b.swing) p = warp(p, 2, b.swing);
  return p;
}

// ---- Compiling a bar ----
// Everything that sounds in one bar, sorted by when: [{ at, pos, ms, kind, v, len?, midi?, dur? }]. at is where it
// was written (sixteenths), pos where it sounds after swing, ms a nudge in milliseconds (the track's feel plus a
// little human drift). opts: { fills, plan (this bar's fill), humanize 0 to 1, rng }.
export function compileBar(b, bar, opts = {}) {
  const rng = opts.rng || Math.random, h = opts.humanize === undefined ? 0.5 : opts.humanize;
  const steps = METERS[b.meter].steps;
  const plan = opts.fills && opts.plan ? opts.plan : null;
  const out = [];
  // Is this instrument silenced here by the fill? (Stop time silences everything; otherwise only the hands.)
  const quiet = (kind, at) => plan && at >= plan.from && (plan.mute === 'all' || (plan.small ? kind === 'snare' : HANDS[kind]));
  const add = (at, kind, v, extra) => {
    if (quiet(kind, at)) return;
    // Hands drift a few milliseconds and hit a touch harder or softer each time; the kick and 808 stay put
    const feet = kind === 'kick' || kind === 'boom' || kind === 'bass';
    out.push(Object.assign({ at, kind, v: Math.min(1.2, v * (feet ? 1 : 1 + (rng() - 0.5) * 0.2 * h)), ms: feet ? 0 : (rng() - 0.5) * 8 * h }, extra));
  };
  // The grids
  for (const id of Object.keys(b.tracks)) {
    const tr = b.tracks[id];
    for (let s = 0; s < steps; s++) {
      const ch = charAt(tr, bar, s, steps), v = CHARS[ch];
      if (!v || (ch === '?' && rng() < 0.5)) continue;
      if (ch === 'f') add(s - 0.22, id, 0.32 * tr.gain, { nudge: tr.nudge });
      const n = ROLLS[ch] || 1;
      for (let i = 0; i < n; i++) add(s + i / n, id, v * tr.gain * (i ? 0.62 + 0.1 * (i % 2) : 1), { nudge: tr.nudge });
    }
  }
  // The beat's own events, and the ones it works out for this bar
  const own = (b.events || []).concat(typeof b.each === 'function' ? b.each(bar, rng) || [] : []);
  // (a reversed cymbal swells into the next downbeat, wherever it starts)
  for (const e of own) add(e[0], e[1], e[2] === undefined ? 1 : e[2], e[1] === 'swell' ? { len: steps - e[0] } : undefined);
  // The fill (its own notes are never silenced by itself)
  if (plan) {
    for (const e of plan.ev) {
      const at = plan.from + e[0];
      out.push({ at, kind: e[1], v: e[2] * (0.94 + rng() * 0.12), ms: 0, len: e[1] === 'swell' ? steps - at : undefined });
    }
  }
  // Into a new phrase after a fill: a crash on the one, and the 808 under it after a big one
  if (opts.fills && bar > 0 && bar % 4 === 0 && b.crash !== false) {
    out.push({ at: 0, kind: 'crash', v: 0.85, ms: 0 });
    if (bar % 8 === 0) out.push({ at: 0, kind: 'boom', v: 0.85, ms: 0 });
  }
  // The bass line (lists take turns, bar by bar)
  if (b.bass && b.bass.on !== false) {
    const line = b.bass.lines[bar % b.bass.lines.length];
    for (let s = 0; s < steps; s++) {
      const ch = line[s];
      if (!ch || !/[a-g]/i.test(ch) || (plan && plan.mute === 'all' && s >= plan.from)) continue;
      let len = 1;
      while (s + len < steps && line[s + len] === '-') len++;
      out.push({ at: s, kind: 'bass', v: 1, ms: 0, midi: NOTE[ch.toLowerCase()] + (ch === ch.toUpperCase() ? 12 : 0), dur: len });
    }
  }
  // The chords: every note a few milliseconds after the one under it (strum), the top one a touch louder (it's the
  // tune), all of them a little loose
  if (b.keys && b.keys.on !== false) {
    const chords = readChords(b.keys.lines[bar % b.keys.lines.length]), strum = b.keys.strum === undefined ? 1 : b.keys.strum;
    if (typeof chords !== 'string') {
      for (const c of chords) {
        if (c.at >= steps || (plan && plan.mute === 'all' && c.at >= plan.from)) continue;
        const notes = chordNotes(c.name);
        notes.forEach((midi, i) => out.push({ at: c.at, kind: 'keys', midi, dur: c.len,
          v: (i === notes.length - 1 ? 0.66 : 0.56) * (1 + (rng() - 0.5) * 0.16 * h), ms: i * 9 * strum + (rng() - 0.5) * 8 * h }));
      }
    }
  }
  // Where each one actually sounds: swung, then nudged by its track's feel
  for (const e of out) {
    e.pos = swingAt(b, e.at);
    if (e.nudge) { e.ms += e.nudge; delete e.nudge; }
  }
  return out.sort((a, b2) => a.at - b2.at);
}

// The events written into step s of a compiled bar (step 0 also takes anything just before the bar, like a flam's
// grace note)
export function inStep(compiled, s) {
  return compiled.filter((e) => (e.at >= s && e.at < s + 1) || (s === 0 && e.at < 0));
}

// Everything a beat names that the kit can't play (for tests, and for checking a shared link)
export function unknownInstruments(b) {
  const ok = new Set(KIT_IDS.concat(EXTRA));
  const bad = new Set();
  Object.keys(b.tracks).forEach((id) => { if (!KIT_IDS.includes(id)) bad.add(id); });
  (b.events || []).forEach((e) => { if (!ok.has(e[1])) bad.add(e[1]); });
  return [...bad];
}

// ---- Beat Script: a beat as plain text (the Beat Script window), and back ----
//   name: Boom Bap            bpm: 90            meter: 4/4          swing: 0.18      swing8: 0.6
//   fills: toms stop          crash: off (no crash into each phrase; a grid after crash: is the cymbal)
//   kick: x...|...x|..x.|....                       one grid
//   hat: x.o.|x.o.|x.o.|x.o. , x.o.|x.o.|x.o.|xrxr  a list: one grid per bar, taking turns
//   snare: ....|x...|....|x... nudge=8 gain=0.9     options after the grids
//   bell: x.. loop                                  a loop at its own length
//   bass: c...|..e.|....|g... type=reese glide wobble=1.5   (types: synth sub reese acid finger upright 808)
//   keys: Dm9:8 G13:8 , Cmaj9:16 strum=1.5          chords on the electric piano (see readChords)
//   kit: dusty                                      studio, dusty or electro
//   event: 10.5 tomHi 0.8                           a note anywhere in every bar
//   each: bar % 4 == 3 ? [[14, 'horn', 1]] : []     code: more notes, worked out bar by bar (see compileEach)
// A grid shorter than the bar repeats to fill it (hat: x.o. is four of them in 4/4), and euclid(5,16) makes one.
// A # at the start of a line or after a space starts a comment (one inside a word is a sharp: F#m7, A7#9).
// Instrument lines can come in any order.
export const COMMENT = /(^|\s)#.*$/;
const fmtNum = (x) => String(+(+x).toFixed(3));
function groupGrid(g, group) {
  if (g.length !== group.reduce((a, b2) => a + b2, 0)) return g;
  let out = '', i = 0;
  group.forEach((n, k) => { out += (k ? '|' : '') + g.slice(i, i + n); i += n; });
  return out;
}
export function toScript(b) {
  const group = METERS[b.meter].group, lines = ['# ' + (b.file || 'untitled.mew') + ' (Beat Script: edit me, the beat follows)'];
  lines.push('name: ' + b.name, 'bpm: ' + b.bpm, 'meter: ' + b.meter, 'swing: ' + fmtNum(b.swing || 0));
  if (b.kit && b.kit !== 'studio') lines.push('kit: ' + b.kit);
  if (b.swing8) lines.push('swing8: ' + fmtNum(b.swing8));
  if (b.fills) lines.push('fills: ' + b.fills.join(' '));
  if (b.crash === false) lines.push('crash: off');
  lines.push('');
  for (const id of KIT_IDS) {
    const t = b.tracks[id];
    if (!t || !t.grids.some((g) => /[^.]/.test(g))) continue;
    let line = id + ': ' + t.grids.map((g) => (t.loop ? g : groupGrid(g, group))).join(' , ');
    if (t.loop) line += ' loop';
    if (t.nudge) line += ' nudge=' + fmtNum(t.nudge);
    if (t.gain !== 1) line += ' gain=' + fmtNum(t.gain);
    lines.push(line);
  }
  if (b.bass) {
    let line = 'bass: ' + b.bass.lines.map((l) => groupGrid(l, group)).join(' , ');
    if (b.bass.type !== 'synth') line += ' type=' + b.bass.type;
    if (b.bass.glide) line += ' glide';
    if (b.bass.wobble) line += ' wobble=' + fmtNum(b.bass.wobble);
    lines.push(line);
  }
  if (b.keys) lines.push('keys: ' + b.keys.lines.join(' , ') + (b.keys.strum !== 1 ? ' strum=' + fmtNum(b.keys.strum) : ''));
  (b.events || []).forEach((e) => lines.push('event: ' + fmtNum(e[0]) + ' ' + e[1] + ' ' + fmtNum(e[2] === undefined ? 1 : e[2])));
  if (b.each) lines.push('', '# Worked out bar by bar (code! bar is the bar number, rng() a random number)', 'each: ' + eachSource(b.each));
  return lines.join('\n') + '\n';
}
// Read a script. Returns { beat, errors: [{ line, msg }] }. Anything it can't read is an error, not a guess; the
// beat's bar-by-bar each() carries over from `base` unless the script says "each: off".
export function fromScript(text, base) {
  const errors = [], err = (line, msg) => errors.push({ line, msg });
  const b = { file: base ? base.file : 'untitled.mew', name: base ? base.name : 'Untitled', bpm: 120, meter: '4/4', swing: 0, tracks: {} };
  const rows = [];
  let keepEach = true, each = null;
  String(text).split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(COMMENT, '').trim();
    if (!line) return;
    const m = /^([A-Za-z][\w]*)\s*:\s*(.*)$/.exec(line);
    if (!m) { err(i + 1, 'expected "name: value"'); return; }
    rows.push({ n: i + 1, key: m[1], val: m[2].trim() });
  });
  // The settings first, so the instrument lines know the bar length
  for (const r of rows) {
    const { n, key, val } = r;
    if (key === 'name') b.name = val.slice(0, 60) || 'Untitled';
    else if (key === 'bpm') { const v = +val; if (v >= 40 && v <= 300) b.bpm = Math.round(v); else err(n, 'bpm must be 40 to 300'); }
    else if (key === 'meter') { if (METERS[val]) b.meter = val; else err(n, 'meter must be one of ' + Object.keys(METERS).join(', ')); }
    else if (key === 'swing' || key === 'swing8') { const v = +val; if (v >= 0 && v <= 0.8) { if (v || key === 'swing') b[key] = v; } else err(n, key + ' must be 0 to 0.8'); }
    else if (key === 'fills') b.fills = val.split(/\s+/).filter(Boolean);
    // "crash: off" is the setting (no crash into each phrase); "crash: x..." is the cymbal's track
    else if (key === 'crash' && /^(off|on)$/i.test(val)) { if (/^off$/i.test(val)) b.crash = false; }
    else if (key === 'kit') { if (KITS[val]) { if (val !== 'studio') b.kit = val; } else err(n, 'kit must be one of ' + Object.keys(KITS).join(', ')); }
    else if (key === 'each') {
      keepEach = false;
      if (!/^off$/i.test(val)) { try { each = compileEach(val); } catch (e) { err(n, e.message); } }
    }
    else r.music = true;
  }
  const steps = METERS[b.meter].steps;
  const opts = (words) => { const o = {}; words.forEach((w) => { const kv = w.split('='); o[kv[0]] = kv.length > 1 ? kv[1] : true; }); return o; };
  for (const r of rows.filter((x) => x.music)) {
    const { n, key, val } = r;
    if (key === 'event') {
      const [at, kind, v] = val.split(/\s+/);
      if (!(KIT_IDS.includes(kind) || EXTRA.includes(kind))) { err(n, 'unknown instrument "' + kind + '"'); continue; }
      if (!(+at > -1 && +at < steps)) { err(n, 'event time must be inside the bar (0 to ' + steps + ')'); continue; }
      (b.events || (b.events = [])).push([+at, kind, v === undefined ? 1 : Math.max(0, Math.min(1.2, +v || 0))]);
      continue;
    }
    if (key === 'keys') {
      const words = val.split(/\s+/), o = opts(words.filter((w) => w.includes('=')));
      const lines = words.filter((w) => !w.includes('=')).join(' ').split(',').map((l) => l.trim()).filter(Boolean);
      const bad = lines.map(readChords).find((c) => typeof c === 'string' || c.total > steps);
      if (!lines.length) { err(n, 'keys has no chords'); continue; }
      if (bad) { err(n, typeof bad === 'string' ? bad : 'the chords add up to ' + bad.total + ' sixteenths; a ' + b.meter + ' bar has ' + steps); continue; }
      b.keys = { lines, strum: o.strum !== undefined ? Math.max(0, Math.min(4, +o.strum || 0)) : 1 };
      continue;
    }
    if (key !== 'bass' && !KIT_IDS.includes(key)) { err(n, 'unknown instrument "' + key + '" (the kit has ' + KIT_IDS.join(', ') + ')'); continue; }
    // Grids are the parts made of grid characters (or euclid(...)); everything after them is options
    const words = val.replace(/euclid\(([^)]*)\)/g, (m, args) => {
      const [k, nn, rot, ch] = args.split(',').map((x) => x.trim());
      return +k >= 0 && +nn > 0 && +nn <= 64 ? euclid(+k, +nn, +rot || 0, ch && /^[xogf1-9]$/.test(ch) ? ch : 'o') : m;
    }).split(/\s+/), grids = [], rest = [];
    let inOpts = false;
    words.forEach((w) => {
      if (!inOpts && w !== 'loop' && w !== 'glide' && /^[.|,xogrtRf?1-9a-gA-G-]+$/.test(w)) grids.push(w);
      else { inOpts = true; rest.push(w); }
    });
    const o = opts(rest);
    // A grid shorter than the bar (and not a loop) repeats to fill it, if it goes into it evenly
    const parts = grids.join(' ').split(',').map((g) => strip(g)).filter(Boolean)
      .map((g) => (!o.loop && g.length < steps && steps % g.length === 0 ? g.repeat(steps / g.length) : g));
    if (!parts.length) { err(n, key + ' has no grid'); continue; }
    if (key === 'bass') {
      const bad = parts.find((p) => !/^[a-gA-G.][a-gA-G.-]*$/.test(p) || p.length !== steps);
      if (bad) { err(n, 'bass lines are ' + steps + ' steps of notes (a-g, A-G), - and .'); continue; }
      if (o.type && !BASSES[o.type]) { err(n, 'bass type is one of ' + Object.keys(BASSES).join(', ')); continue; }
      b.bass = { lines: parts, type: o.type || 'synth', glide: !!o.glide, wobble: o.wobble ? Math.max(0, Math.min(10, +o.wobble || 0)) : 0 };
      continue;
    }
    const loop = !!o.loop;
    const bad = parts.find((p) => !GRID_CHARS.test(p) || (loop ? p.length > 64 : p.length !== steps));
    if (bad !== undefined) { err(n, loop ? key + ': a loop is up to 64 grid characters' : key + ' has ' + bad.length + ' steps; a ' + b.meter + ' bar has ' + steps); continue; }
    if (loop && parts.length > 1) { err(n, key + ': a loop is a single grid'); continue; }
    b.tracks[key] = { grids: parts, loop, nudge: o.nudge ? Math.max(-100, Math.min(100, +o.nudge || 0)) : 0, gain: o.gain ? Math.max(0, Math.min(2, +o.gain || 0)) : 1 };
  }
  if (each) b.each = each;
  else if (keepEach && base && base.each) b.each = base.each;
  return { beat: b, errors };
}

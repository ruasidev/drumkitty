// Send to a friend: a whole beat packed into the link's #fragment, so nothing is uploaded anywhere. decode() checks
// everything it reads, so a mangled or hand-edited link gives null instead of a broken beat. A beat's each() is
// code, and a link from someone else should never run code on your computer, so links leave it out (a beat from the
// library brings its own back). Beats saved on this computer do keep it: encode and decode with { code: true }.
import { KIT_IDS, METERS, KITS, BASSES } from './sequencer.js';
import { GRID_CHARS, EXTRA, readChords, compileEach, eachSource } from './beats.js';
import { PRESETS } from './presets.js';

const b64 = {
  enc: (s) => (typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); return typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary'); }
};
const utf8 = { enc: (s) => unescape(encodeURIComponent(s)), dec: (s) => decodeURIComponent(escape(s)) };

export function encode(beat, opts = {}) {
  const d = { v: 2, n: beat.name, p: beat.file, b: beat.bpm, s: beat.swing || 0, m: beat.meter, t: {} };
  if (beat.swing8) d.s8 = beat.swing8;
  if (beat.crash === false) d.c = 0;
  if (beat.fills) d.f = beat.fills;
  for (const id of KIT_IDS) {
    const tr = beat.tracks[id];
    if (!tr || !tr.grids.some((g) => /[^.]/.test(g))) continue;
    // A plain one-grid track travels as just its grid
    d.t[id] = tr.grids.length === 1 && !tr.loop && !tr.nudge && tr.gain === 1 ? tr.grids[0] : { g: tr.grids, l: tr.loop ? 1 : 0, n: tr.nudge, a: tr.gain };
  }
  if (beat.events && beat.events.length) d.e = beat.events;
  if (beat.bass) d.l = [beat.bass.lines, beat.bass.type, beat.bass.glide ? 1 : 0, beat.bass.wobble || 0];
  if (beat.keys) d.y = [beat.keys.lines, beat.keys.strum];
  if (beat.kit && beat.kit !== 'studio') d.k = beat.kit;
  if (opts.code && beat.each) d.x = eachSource(beat.each);
  return b64.enc(utf8.enc(JSON.stringify(d)));
}

const num = (x, lo, hi) => typeof x === 'number' && isFinite(x) && x >= lo && x <= hi;
const gridOk = (g, steps, loop) => typeof g === 'string' && GRID_CHARS.test(g) && (loop ? g.length >= 1 && g.length <= 64 : g.length === steps);
export function decode(str, opts = {}) {
  let d;
  try { d = JSON.parse(utf8.dec(b64.dec(String(str)))); } catch (err) { return null; }
  if (!d || d.v !== 2 || !METERS[d.m] || !num(d.b, 40, 300) || !num(d.s, 0, 0.8) || !d.t || typeof d.t !== 'object') return null;
  const steps = METERS[d.m].steps, tracks = {};
  for (const id of Object.keys(d.t)) {
    if (!KIT_IDS.includes(id)) return null;
    const t = d.t[id];
    if (typeof t === 'string') {
      if (!gridOk(t, steps, false)) return null;
      tracks[id] = { grids: [t], loop: false, nudge: 0, gain: 1 };
    } else {
      if (!t || !Array.isArray(t.g) || !t.g.length || t.g.length > 16 || !num(t.n, -100, 100) || !num(t.a, 0, 2)) return null;
      if (!t.g.every((g) => gridOk(g, steps, !!t.l)) || (t.l && t.g.length !== 1)) return null;
      tracks[id] = { grids: t.g, loop: !!t.l, nudge: t.n, gain: t.a };
    }
  }
  const beat = { file: 'from_a_friend.mew', name: typeof d.n === 'string' ? d.n.slice(0, 60) : 'From a friend', bpm: Math.round(d.b), swing: d.s, meter: d.m, tracks };
  if (d.s8 !== undefined) { if (!num(d.s8, 0, 0.8)) return null; beat.swing8 = d.s8; }
  if (d.c === 0) beat.crash = false;
  if (Array.isArray(d.f) && d.f.every((k) => typeof k === 'string')) beat.fills = d.f.slice(0, 8);
  if (d.e !== undefined) {
    const ok = new Set(KIT_IDS.concat(EXTRA));
    if (!Array.isArray(d.e) || d.e.length > 256 || !d.e.every((e) => Array.isArray(e) && num(e[0], -1, steps) && ok.has(e[1]) && num(e[2], 0, 1.2))) return null;
    beat.events = d.e;
  }
  if (d.l) {
    const [lines, type, glide, wobble] = d.l;
    if (!Array.isArray(lines) || !lines.length || lines.length > 16 || !lines.every((l) => typeof l === 'string' && l.length === steps && /^[a-gA-G.-]+$/.test(l))) return null;
    if (!BASSES[type] || !num(wobble, 0, 10)) return null;
    beat.bass = { lines, type, glide: !!glide, wobble };
  }
  if (d.y) {
    const [lines, strum] = d.y;
    if (!Array.isArray(lines) || !lines.length || lines.length > 16 || !num(strum, 0, 4)) return null;
    if (!lines.every((l) => typeof l === 'string' && l.length < 400 && (() => { const c = readChords(l); return typeof c !== 'string' && c.total <= steps; })())) return null;
    beat.keys = { lines, strum };
  }
  if (d.k !== undefined) { if (!KITS[d.k]) return null; beat.kit = d.k; }
  // A beat from the library gets its bar-by-bar part back; one saved here can bring its own
  const home = PRESETS.find((p) => p.file === d.p);
  if (home && home.each) { beat.each = home.each; beat.file = home.file; }
  if (opts.code && typeof d.x === 'string') { try { beat.each = compileEach(d.x); } catch (err) { /* it stays out */ } }
  return beat;
}

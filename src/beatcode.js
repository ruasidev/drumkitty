// BEATCODE: beats written as little programs. The program runs at the start of every bar and says what that bar
// plays, so anything it works out (from the bar number, from chance, from what it remembers) can change as the beat
// goes on. It's JavaScript, with the drums, the settings and a box of pattern tools to hand (HELP has the list).
//
// compile(source) returns a runner, or throws if the program won't parse. runner(bar, prev) runs it for one bar and
// gives { beat, out }: the beat for that bar (an ordinary beat, the kind beats.js makes) and what the program
// printed. Settings the program doesn't set (tempo, kit...) carry over from prev; drums it doesn't mention are
// silent. program(beat) writes any beat out as a program to start from. Nothing here touches the page.
import { KIT_IDS, METERS, KITS, BASSES } from './sequencer.js';
import { FILLS } from './fills.js';
import { euclid, readChords, GRID_CHARS, EXTRA, CHARS, eachSource } from './beats.js';

const strip = (s) => String(s).replace(/[|\s]/g, '');

export function compile(src) {
  // eslint-disable-next-line no-new-func
  const fn = new Function('api', 'with (api) {' + src + '\n}');
  const mem = {};
  return (bar, prev, rng = Math.random) => run(fn, bar, prev, mem, rng);
}

// Which line of the program an error came from, if the browser says (it counts the two lines new Function adds)
export function describe(e) {
  const m = /<anonymous>:(\d+):\d+/.exec(e && e.stack || '');
  return (m ? 'Line ' + (+m[1] - 2) + ': ' : '') + (e && e.message || String(e));
}

function run(fn, bar, prev, mem, rng) {
  const b = { file: prev.file, name: prev.name, bpm: prev.bpm, meter: prev.meter, swing: prev.swing || 0, tracks: {} };
  ['swing8', 'kit', 'fills', 'crash'].forEach((k) => { if (prev[k] !== undefined) b[k] = prev[k]; });
  const out = [], events = [];
  const steps = () => METERS[b.meter].steps;
  // A pattern made to fit the bar: | and spaces dropped, round again if it's short, cut if it's long
  const fit = (p, n = steps()) => { const g = strip(p); if (!g) return ''; let o = ''; while (o.length < n) o += g; return o.slice(0, n); };
  // A list means one per bar, taking turns
  const now = (p) => (Array.isArray(p) ? p[bar % p.length] : p);
  const drumOf = (d) => { if (!KIT_IDS.includes(d)) throw new Error('there\'s no drum called "' + d + '" (the kit has ' + KIT_IDS.join(', ') + ')'); return d; };
  function drum(id, p, o = {}) {
    p = now(p);
    if (p === null || p === undefined || p === false || p === '') { delete b.tracks[id]; return; }
    const loop = typeof p === 'object' && p.loop !== undefined, g = loop ? strip(p.loop) : fit(p);
    if (!GRID_CHARS.test(g)) throw new Error(id + ': "' + (loop ? p.loop : p) + '" has a character I can\'t play (x o g 1-9 r t R f ? .)');
    if (!g) { delete b.tracks[id]; return; }
    b.tracks[id] = { grids: [g], loop, nudge: +o.nudge || 0, gain: o.gain === undefined ? 1 : Math.max(0, Math.min(2, +o.gain)) };
  }
  const rank = (c) => CHARS[c] || 0;
  const api = {
    bar, mem, rng, Math,
    print: (...x) => { out.push(x.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' ')); },
    set: (d, p, o) => drum(drumOf(d), p, o),
    bpm: (n) => { if (!(n >= 40 && n <= 300)) throw new Error('bpm: 40 to 300, please'); b.bpm = Math.round(n); },
    swing: (n) => { b.swing = Math.max(0, Math.min(0.8, +n || 0)); },
    swing8: (n) => { b.swing8 = Math.max(0, Math.min(0.8, +n || 0)); },
    kit: (k) => { if (!KITS[k]) throw new Error('kit: one of ' + Object.keys(KITS).join(', ')); if (k === 'studio') delete b.kit; else b.kit = k; },
    meter: (m) => { if (!METERS[m]) throw new Error('meter: one of ' + Object.keys(METERS).join(' ')); b.meter = m; },
    fills: (...k) => { const bad = k.find((x) => !FILLS[x]); if (bad) throw new Error('fills: no fill called "' + bad + '" (there\'s ' + Object.keys(FILLS).join(' ') + ')'); b.fills = k; },
    crashes: (on) => { if (on === false) b.crash = false; else delete b.crash; },
    keys(c, o = {}) {
      c = now(c);
      if (!c) { delete b.keys; return; }
      const r = readChords(c);
      if (typeof r === 'string') throw new Error('keys: ' + r);
      if (r.total > steps()) throw new Error('keys: the chords add up to ' + r.total + ' sixteenths; this bar has ' + steps());
      b.keys = { lines: [String(c).trim().replace(/\s+/g, ' ')], strum: o.strum === undefined ? 1 : Math.max(0, Math.min(4, +o.strum)) };
    },
    bass(n, o = {}) {
      n = now(n);
      if (!n) { delete b.bass; return; }
      const g = fit(n);
      if (!/^[a-gA-G.][a-gA-G.-]*$/.test(g)) throw new Error('bass: notes are a to g (A to G an octave up), - to hold, . to rest');
      if (o.type !== undefined && !BASSES[o.type]) throw new Error('bass: type is one of ' + Object.keys(BASSES).join(', '));
      b.bass = { lines: [g], type: o.type ? String(o.type) : 'synth', glide: !!o.glide, wobble: Math.max(0, Math.min(10, +o.wobble || 0)) };
    },
    hit(d, at = 0, v = 1) {
      if (!EXTRA.includes(d)) drumOf(d);
      if (!(at > -1 && at < steps())) throw new Error('hit: ' + d + ' at ' + at + ' is outside the bar (0 to ' + steps() + ')');
      events.push([+at, d, Math.max(0, Math.min(1.2, +v))]);
    },
    fill(kind, len = 8) {
      if (!FILLS[kind]) throw new Error('fill: no fill called "' + kind + '" (there\'s ' + Object.keys(FILLS).join(' ') + ')');
      const L = Math.min(len, steps());
      FILLS[kind](L, rng).ev.forEach((e) => { const at = steps() - L + e[0]; if (at > -1 && at < steps()) events.push([at, e[1], e[2]]); });
    },
    each(f) { (f(bar, rng) || []).forEach((e) => api.hit(e[1], e[0], e[2] === undefined ? 1 : e[2])); },
    // ---- Pattern tools: each gives back a grid ----
    euclid: (k, n = steps(), turn = 0) => euclid(Math.max(0, Math.min(n, Math.round(k))), Math.round(n), Math.round(turn)),
    rand: (busy = 0.5) => Array.from({ length: steps() }, (_, s) => (rng() < busy ? (s % 4 === 0 ? 'x' : rng() < 0.6 ? 'o' : 'g') : '.')).join(''),
    ghost: (p, amt = 0.3) => fit(now(p)).replace(/\./g, () => (rng() < amt ? 'g' : '.')),
    thin: (p, amt = 0.3) => fit(now(p)).replace(/[^.]/g, (c) => (rng() < amt ? '.' : c)),
    rev: (p) => [...fit(now(p))].reverse().join(''),
    rotate(p, n = 1) { const g = fit(now(p)), k = ((Math.round(n) % g.length) + g.length) % g.length; return g.slice(g.length - k) + g.slice(0, g.length - k); },
    fast: (p) => { const g = fit(now(p)); return Array.from({ length: g.length }, (_, i) => g[(i * 2) % g.length]).join(''); },
    slow: (p) => { const g = fit(now(p)); return Array.from({ length: g.length }, (_, i) => (i % 2 ? '.' : g[i / 2])).join(''); },
    layer: (...ps) => { const gs = ps.map((p) => fit(now(p))); return [...gs[0]].map((c, i) => gs.reduce((best, g) => (rank(g[i]) > rank(best) ? g[i] : best), c)).join(''); },
    loop: (p) => ({ loop: strip(p) }),
    rep: (p, n = 2) => strip(p).repeat(Math.max(1, Math.round(n))),
    // ---- Chance: chance(0.3) is true about a third of the time (chance(rng, 0.3) works too, as in beats.js) ----
    chance: (a, p) => (typeof a === 'function' ? a() < p : rng() < (a === undefined ? 0.5 : a)),
    rnd: (a = 2, z) => (z === undefined ? Math.floor(rng() * a) : a + Math.floor(rng() * (z - a + 1))),
    pick: (list) => list[Math.floor(rng() * list.length)],
    pickOf: (r, list) => list[Math.floor(r() * list.length)]
  };
  Object.defineProperty(api, 'steps', { get: steps });
  KIT_IDS.forEach((id) => { api[id] = (p, o) => drum(id, p, o); });
  fn(api);
  if (events.length) b.events = events;
  return { beat: b, out };
}

// ---- A beat, written out as a program ----
const q = (s) => '\'' + s + '\'';
export function program(b) {
  const group = METERS[b.meter].group;
  const show = (g) => { if (g.length !== group.reduce((x, y) => x + y, 0)) return g; let o = '', i = 0; group.forEach((n, k) => { o += (k ? '|' : '') + g.slice(i, i + n); i += n; }); return o; };
  const list = (xs, f) => (xs.length > 1 ? '[' + xs.map(f).join(', ') + ']' : f(xs[0]));
  const lines = ['// ' + b.file + ', as a program. F5 runs it!! (F1 = help, F2 = examples)',
    '// The whole thing runs again at the start of every bar. bar = which bar it is (0, 1, 2...)', ''];
  const set = ['bpm(' + b.bpm + ')'];
  if (b.kit && b.kit !== 'studio') set.push('kit(' + q(b.kit) + ')');
  if (b.meter !== '4/4') set.push('meter(' + q(b.meter) + ')');
  if (b.swing) set.push('swing(' + b.swing + ')');
  if (b.swing8) set.push('swing8(' + b.swing8 + ')');
  lines.push(set.join('; '));
  if (b.fills) lines.push('fills(' + b.fills.map(q).join(', ') + ')');
  if (b.crash === false) lines.push('crashes(false)');
  lines.push('');
  for (const id of KIT_IDS) {
    const t = b.tracks[id];
    if (!t || !t.grids.some((g) => /[^.]/.test(g))) continue;
    const opts = [t.nudge ? 'nudge: ' + t.nudge : '', t.gain !== 1 ? 'gain: ' + t.gain : ''].filter(Boolean);
    lines.push((id + '(').padEnd(8) + (t.loop ? 'loop(' + q(t.grids[0]) + ')' : list(t.grids, (g) => q(show(g)))) + (opts.length ? ', { ' + opts.join(', ') + ' }' : '') + ')');
  }
  if (b.keys || b.bass) lines.push('');
  if (b.keys) lines.push('keys(' + list(b.keys.lines, q) + (b.keys.strum !== 1 ? ', { strum: ' + b.keys.strum + ' }' : '') + ')');
  if (b.bass) {
    const o = [b.bass.type !== 'synth' ? 'type: ' + q(b.bass.type) : '', b.bass.glide ? 'glide: true' : '', b.bass.wobble ? 'wobble: ' + b.bass.wobble : ''].filter(Boolean);
    lines.push('bass(' + list(b.bass.lines, (l) => q(show(l))) + (o.length ? ', { ' + o.join(', ') + ' }' : '') + ')');
  }
  (b.events || []).forEach((e) => lines.push('hit(' + q(e[1]) + ', ' + +e[0].toFixed(3) + ', ' + +(e[2] === undefined ? 1 : e[2]).toFixed(2) + ')'));
  if (b.each) lines.push('', '// It also makes a few things up as it goes:', 'each(' + eachSource(b.each) + ')');
  return lines.join('\n') + '\n';
}

// ---- Examples (File > Examples, or F2) ----
export const EXAMPLES = {
  'HELLO.BC': `// HELLO.BC - ur first beat program!! Press F5 to run it :D
// The whole program runs again at the start of every bar.
// bar = which bar it is (0, 1, 2, 3...)

bpm(96)
kit('studio')

kick ('x...|...x|..x.|....')
snare('....|x...|....|x...')
hat  ('x.o.')              // short ones go round again to fill the bar

// Every 4th bar, something extra on the end
if (bar % 4 == 3) snare('....|x...|....|x.xx')
`,
  'LOFI.BC': `// LOFI.BC - chill beats 2 code 2 :3
bpm(76); kit('dusty'); swing(0.22)

kick ('x...|....|..x.|..x.', { nudge: -3 })   // a hair early...
snare('....|x...|....|x...', { nudge: 14 })   // ...and lazy
hat  (ghost('o.o.', 0.4), { gain: 0.8 })      // new ghost notes every bar
if (chance(0.5)) rim('....|....|....|...g')

// The chords go round every 4 bars, the bass follows
const chords = ['Dm9', 'G13', 'Cmaj9', 'Am9']
const roots  = ['d', 'g', 'c', 'a']
const n = bar % 4
keys(chords[n] + ':16', { strum: 1.4 })
bass(roots[n] + '---|----|..' + roots[n] + '-|----')   // - holds a note
`,
  'CHAOS.BC': `// CHAOS.BC - a drummer who cannot sit still
bpm(170); kit('electro')

kick (pick(['x...|....|..x.|....', 'x.x.|....|..x.|..x.', 'x...|..x.|.x..|....']))
snare(rotate('....|x...|....|x...', bar % 8 == 7 ? 2 : 0))
hat  (rand(0.7))
if (chance(0.3)) shaker(euclid(rnd(3, 9), 16))
if (bar % 8 == 7) fill('glitch')
bass(pick(['a...|..a.|....|c...', 'a...|....|e...|g...']), { wobble: 2 })

print('bar', bar, bar % 8 == 7 ? '- GLITCH!!' : '- ok')
`,
  'POLY.BC': `// POLY.BC - three rhythms that don't agree, coming round in their own time
bpm(118); kit('jazz')

kick  ('x...|x...|x...|x...')
bell  (euclid(3, 8))
rim   (loop('x....'))       // 5 steps long, round and round over the bar lines
shaker(loop('x.g'))         // and 3
ride  ('x.x.|x.x.|x.x.|x.x.', { gain: 0.6 })
if (bar % 2) clap('....|....|....|x...')
keys(['Cmaj7:16', 'Fmaj7:16'], { strum: 0.8 })   // a list: one per bar
`,
  'BREAKS.BC': `// BREAKS.BC - the same break, chopped up differently every bar
bpm(165); kit('dusty')

const brk = {
  kick:  'x.x.......x.....',
  snare: '....x..x.x..x..x',
  hat:   'x.x.x.x.x.x.x.x.'
}
const cut = rnd(0, 3) * 4           // where to chop it this time
for (const d in brk) set(d, chance(0.4) ? rotate(brk[d], cut) : brk[d])

// Remember how many bars it's played, and drop out every 8th
mem.count = (mem.count || 0) + 1
if (mem.count % 8 == 0) { kick(''); bass('') } else bass('e...|....|e...|..g.')
`,
  'KITTY.BC': `// KITTY.BC - meow meow meow
bpm(100); kit('kitty')

kick ('x...|..x.|x...|..x.')
snare('....|x...|....|x...')
hat  ('x.x.x.x.x.x.x.xx')

// A meow on the last beat, a different cat every bar
const cats = ['tomHi', 'tomMid', 'tomLo']
hit(cats[bar % 3], 12)
if (bar % 4 == 3) hit('horn', 14)    // MEOOOOW
keys(['Cmaj7:8 Am7:8', 'Dm7:8 G7:8'])
`,
  'JUNGLE.BC': `// JUNGLE.BC - lo-fi jungle: the break chopped up fresh every bar, rain on the window
bpm(168); kit('dusty'); swing(0.08); crashes(false)

const kicks  = ['x.x.|....|..x.|....', 'x.x.|....|..xx|....', 'x...|..x.|..x.|....']
const snares = ['....|x..g|.g.x|..x.', '....|x..g|.g..|x..g', '..g.|x..g|.gx.|..x.']
kick (pick(kicks))
snare(bar % 4 == 3 ? '....|x.gx|.g..|xrrx' : pick(snares))   // a roll every 4th bar
hat  ('x.o.', { gain: 0.55, nudge: 6 })
ride ('o...', { gain: 0.35 })
if (bar % 8 == 7) hit('swell', 8, 0.5)                          // a cymbal backwards into the next phrase

// Slow chords over the fast drums: that's the lo-fi part
const chords = ['Fmaj9', 'Fmaj9', 'Em9', 'Em9', 'Dm9', 'Dm9', 'Cmaj9', 'E7#9']
const roots  = ['f', 'f', 'e', 'e', 'd', 'd', 'c', 'e']
const n = bar % 8
keys(chords[n] + ':16', { strum: 1.4 })
bass(roots[n] + '---|----|--.' + roots[n] + '|----', { type: 'sub' })   // - holds the note
`,
  'BOSS.BC': `// BOSS.BC - the final level. it gets harder.
bpm(150 + Math.min(bar, 30)); kit('chip')   // faster every bar, up to a point

kick ('x...|..x.|x...|..x.')
snare('....|x...|....|x..x')
hat  (bar < 8 ? 'x.x.' : 'xoxo')
if (bar >= 16) bell(euclid(5, 16))
if (bar % 8 == 7) fill(pick(['toms', 'rolls', 'glitch']))
bass(bar % 2 ? 'c.c.|C.c.|d.d.|D.d.' : 'e.e.|E.e.|e.e.|D.d.')
if (bar == 16) print('!!! BOSS HAS ENTERED PHASE 2 !!!')
`
};

// ---- The help screen (F1) ----
export const HELP = `BEATCODE.EXE - beats as programs

Your program runs again at the start of every bar and says what that
bar plays. It's JavaScript, with all of this ready to use:

THE DRUMS (p is a grid, like in beat.txt)
  kick(p)  snare(p)  clap(p)  rim(p)  hat(p)  open(p)  shaker(p)
  bell(p)  tomHi(p)  tomMid(p)  tomLo(p)  crash(p)  ride(p)
  boom(p)  scratch(p)  horn(p)       set('kick', p)  works too
    x loud  o normal  g ghost  1-9 exact  r t R rolls  f flam
    ? maybe  . rest  (| and spaces are just for reading)
    Short grids go round again to fill the bar.
    A list, ['x...', 'x.x.'], plays one per bar, taking turns.
    Options: kick(p, { nudge: 8, gain: 0.7 })   (ms late, volume)
  kick('') or kick(false)   nothing this bar

EVERYTHING ELSE
  bpm(96)  swing(0.2)  swing8(0.6)  meter('7/8')  kit('dusty')
  fills('toms', 'jazz')   which fills the drummer plays
  crashes(false)          no crash at the top of each phrase
  keys('Dm9:8 G13:8')     chords on the electric piano
  bass('c...|..g.', { type: 'finger' })   types: synth sub reese acid
                        finger upright 808 (glide: true, wobble: 2 too)
  hit('horn', 14, 1)      one hit: drum, where (sixteenths), how hard
  fill('toms')            a fill at the end of this bar
  each((bar, rng) => [[14, 'horn', 1]])   hits from a function

PATTERN TOOLS (they all give back a grid)
  euclid(k, n, turn)   k hits spread evenly over n steps
  rand(0.5)            random, 0.5 busy        rev(p)  backwards
  ghost(p, 0.3)        ghost notes in the gaps thin(p, 0.3)  fewer hits
  rotate(p, n)         slide along n steps     fast(p)  slow(p)
  layer(p, q)          both at once            rep(p, 4)  4 times over
  loop(p)              its own length, round and round over bar lines

NUMBERS AND CHANCE
  bar     which bar (0, 1, 2...)     steps   steps in this bar
  chance(0.3)   true 30% of the time
  rnd(4) a whole number 0-3   rnd(2, 5) 2 to 5   pick(list) any one
  mem     an object that's kept from bar to bar (mem.count = ...)
  print(x)  writes in the OUTPUT box

KEYS
  F5 or Ctrl+Enter  run        F8 or Ctrl+.  stop
  F1 help   F2 examples   F9 next kit   Alt+X  back to DOS
  With Live Coding on (Run menu), it picks up your changes as you
  type, at the start of the next bar. If there's a mistake, the old
  program keeps playing and the OUTPUT box says what's wrong.
`;

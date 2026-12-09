// The terminal's commands. Anything Beat Script says works here too, as a command ("kick x...|...x", "keys Dm9:8
// G13:8", "bpm 90", "each bar % 2 ? [[14, 'horn', 1]] : []"). On top of that: commands that do things to patterns
// (rev, shift, rand, euclid...), play things, open things, run JavaScript, and run any of it every few bars while
// the beat plays, which is the fun part.
//
// A command that changes the beat works on a copy and hands it to ctx.set(), so undo, the grid, beat.txt and
// everything else follow along. Output is a list of lines: a string, or { text, cls } with cls 'err', 'dim' or 'hi'.
// ctx is the app (see makeCommands' callers): beat(), set(b, quiet), play(), stop(), playing(), hit(), fill(),
// library(), load(b), save(name), undo(), redo(), mix(), toggle(), open(id), close(), type(lines).
import { KIT_IDS, METERS, KITS } from './sequencer.js';
import { FILLS } from './fills.js';
import { toScript, fromScript, euclid, toTrack, refit, HELPERS } from './beats.js';

// Drum names, case-insensitive, and the nicknames people use
const DRUMS = Object.fromEntries(KIT_IDS.map((id) => [id.toLowerCase(), id]));
Object.assign(DRUMS, { bd: 'kick', sd: 'snare', hh: 'hat', ch: 'hat', oh: 'open', cb: 'bell', cowbell: 'bell', 808: 'boom',
  airhorn: 'horn', cy: 'crash', rd: 'ride', lt: 'tomLo', mt: 'tomMid', ht: 'tomHi', shake: 'shaker', clp: 'clap' });
const drum = (w) => DRUMS[String(w || '').toLowerCase()];
const SCRIPT_KEYS = new Set(['bass', 'keys', 'each', 'event', 'name', 'swing8', 'fills', 'crash']);
const clone = (b) => { const c = JSON.parse(JSON.stringify(b)); if (b.each) c.each = b.each; return c; };
const err = (text) => ({ text, cls: 'err' });
const dim = (text) => ({ text, cls: 'dim' });

const HELP = [
  ['HELP [command]', 'this list, or more about one command'],
  ['CLS, COLOR [ab], VER, ECHO, EXIT', 'the usual DOS things (COLOR 0A: green on black)'],
  ['DIR', 'the beats on this computer'],
  ['LOAD name', 'open a beat (the start of its name is enough)'],
  ['SAVE [name], NEW, TYPE', 'save it, start over, show beat.txt'],
  ['SHOW [drum]', 'the pattern, drum by drum'],
  ['PLAY, STOP', 'guess :3'],
  ['BPM n, SWING n, METER m, KIT name', 'tempo, swing (0 to 0.8), time signature, kit'],
  ['kick x...|...x', 'any drum, then a grid: just like in beat.txt'],
  ['BASS, KEYS, EACH, EVENT', 'also just like in beat.txt'],
  ['CLEAR drum|ALL', 'empty a drum, or everything'],
  ['REV drum', 'play it backwards'],
  ['SHIFT drum n', 'slide it n steps along (back if n is negative)'],
  ['RAND drum [0-1]', 'a random pattern (the number: how busy)'],
  ['EUCLID drum k [n] [turn]', 'k hits spread as evenly as they go over n steps'],
  ['DOUBLE drum, HALF drum', 'twice as fast, half as fast'],
  ['GHOST drum [0-1], THIN drum [0-1]', 'ghost notes in the gaps; take some hits out'],
  ['COPY a b, SWAP a b', 'copy one drum\'s pattern onto another, or swap them'],
  ['HIT drum [vel], FILL [kind]', 'play a drum, or a fill, right now'],
  ['FILLS kind kind...', 'which fills the drummer plays (FILLS alone lists them)'],
  ['MUTE, UNMUTE, SOLO, UNSOLO drum', 'the mixer, from here'],
  ['LEVEL drum 0-1.2, PAN drum -1..1', 'more mixer'],
  ['FILLS|BASS|KEYS ON|OFF', 'the switches on the player'],
  ['EVERY n command', 'do a command every n bars while it plays (EVERY 4 RAND HAT)'],
  ['EVERY, EVERY OFF', 'what\'s running every few bars; stop it all'],
  ['JS code', 'run JavaScript: beat, get(), set(), euclid() and friends'],
  ['ALIAS name = commands', 'make your own command (; between commands)'],
  ['UNDO, REDO', 'oops / un-oops'],
  ['DEMO', 'watch it make a beat by itself'],
  ['BEATCODE', 'back to BEATCODE.EXE, for writing beats as programs']
];
const MORE = {
  every: ['EVERY n command: while the beat plays, the command runs at the start of every nth bar, just before the bar is',
    'played, so the change is heard straight away. Try:', '  EVERY 2 RAND SHAKER 0.3', '  EVERY 4 SHIFT KICK 1', '  EVERY 8 KIT DUSTY ; EVERY 8 ... (one at a time though)',
    'EVERY on its own lists them; EVERY OFF stops them all; EVERY OFF 2 stops the second one.'],
  js: ['JS code runs JavaScript with these to hand:', '  beat        the beat (change it and the beat changes)', '  get(drum)   a drum\'s grid, as a string',
    '  set(drum, grid)  a new grid', '  steps       how many steps in a bar', '  euclid(k, n, turn), times(grid, n), chance(rng, p), pickOf(rng, list)',
    '  run(command)  run a terminal command', '  print(x)    write a line here', 'The last value is printed. Example:',
    '  JS set("hat", times("x.o.", 4)); beat.bpm = 96'],
  each: ['EACH code: more notes, worked out fresh every bar. The code is either a function or an expression in bar (the',
    'bar number, from 0) and rng() (a random number). It gives a list of [at, drum, velocity], at in sixteenths:',
    '  EACH bar % 4 == 3 ? [[14, "horn", 1]] : []', '  EACH [[pickOf(rng, [6, 10, 14]) + 1.5, "snare", 0.3]]', 'EACH OFF removes it.'],
  keys: ['KEYS chords: chords for the electric piano, each with its length in sixteenths:', '  KEYS Dm9:8 G13:8 , Cmaj9:16   (the comma: next bar)',
    'Rests are .:n. Chords: C Cm C7 Cmaj7 Cm7 Cm9 Cmaj9 C9 C11 C13 C6 C69 Csus4 Cadd9 C7b9 C7#9 Cm7b5 Cdim C/E and friends.'],
  bass: ['BASS notes: one letter per step, a to g (capitals an octave up), - to hold, . to rest. Options: type=finger (synth sub reese acid finger upright 808) glide wobble=2', '  BASS c...|..c.|g...|.f.. type=reese'],
  euclid: ['EUCLID drum k [n] [turn]: k hits as evenly as they go over n steps (the bar, if no n). A lot of the world\'s rhythms are these:',
    '  EUCLID kick 3 8   EUCLID rim 5 16 2   EUCLID bell 7 12']
};

export function makeCommands(ctx) {
  const jobs = [], aliases = {};
  const steps = () => METERS[ctx.beat().meter].steps;

  // ---- Changing the beat ----
  // A line of Beat Script, applied on top of the beat (later lines win, so it replaces whatever was there)
  function script(lineText, quiet) {
    const b = ctx.beat(), text = toScript(b) + '\n' + lineText, n = text.split('\n').length;
    const { beat: nb, errors } = fromScript(text, b);
    const mine = errors.filter((e) => e.line === n);
    if (mine.length) return [err(mine[0].msg)];
    if (errors.length) return [err('that would break line ' + errors[0].line + ' of beat.txt: ' + errors[0].msg)];
    ctx.set(nb, quiet);
    return [];
  }
  // Change one drum's grids with fn(grid, steps) (every grid in a list; a loop as it is)
  function edit(id, fn, quiet) {
    if (!id) return [err('which drum? (kick, snare, hat... HELP for the list)')];
    const b = clone(ctx.beat()), n = steps();
    const tr = b.tracks[id] || (b.tracks[id] = { grids: ['.'.repeat(n)], loop: false, nudge: 0, gain: 1 });
    tr.grids = tr.grids.map((g) => fn(g, tr.loop ? g.length : n));
    ctx.set(b, quiet);
    return quiet ? [] : [dim(id + ': ' + tr.grids.join(' , '))];
  }
  const rnd = Math.random;
  const pct = (w, d) => (w === undefined ? d : Math.max(0, Math.min(1, +w)));

  const C = {
    help(a) {
      const name = (a[0] || '').toLowerCase();
      if (MORE[name]) return MORE[name];
      if (name) { const h = HELP.find((x) => x[0].toLowerCase().includes(name)); return h ? [h[0] + '  -  ' + h[1]] : [err('no help for ' + a[0] + ' :(')]; }
      return [{ text: 'DrumKitty Prompt. Commands (not case-sensitive; ; between commands; Tab completes, Up/Down for history):', cls: 'hi' }]
        .concat(HELP.map(([c, t]) => '  ' + c.padEnd(34) + t), [dim('HELP EVERY, HELP JS, HELP EACH, HELP KEYS, HELP BASS, HELP EUCLID for more :3')]);
    },
    ver: () => ['', 'DrumKitty [Version 2.0.3.1337]', ''],
    echo: (a) => [a.join(' ')],
    date: () => ['The current date is: ' + new Date().toLocaleDateString() + ' (but it feels like 2003)'],
    exit: () => { ctx.close(); return []; },
    cd: (a) => [a[0] === '..' ? err('Access is denied. (nice try)') : 'C:\\DRUMKITTY'],
    format: () => ['Formatting C:...', err('lol no. ur beats are safe :3')],
    deltree: () => [err('Absolutely not.')],
    win: () => ['You\'re already in Windows lol'],
    sudo: () => [err('This is not Linux. This is DrumKitty. Respect it.')],
    meow: () => ['  /\\_/\\', ' ( o.o )  meow!!', '  > ^ <   (the drummer says hi)'],
    rawr: () => ['xD'],
    hi: () => ['hi!! :D'], hello: () => ['hello!! type HELP if ur lost ^_^'],
    dir() {
      const list = ctx.library(), fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      let total = 0;
      const rows = list.map((x, i) => {
        const size = x.size; total += size;
        const day = String(1 + (i * 7) % 28).padStart(2, '0'), month = String(1 + (i * 5) % 12).padStart(2, '0');
        return month + '/' + day + '/2003  ' + String(1 + i % 12).padStart(2, '0') + ':' + String((i * 17) % 60).padStart(2, '0') + ' ' + (i % 2 ? 'PM' : 'AM') + '    ' + fmt(size).padStart(9) + ' ' + x.file;
      });
      return [' Volume in drive C is DRUMKITTY', ' Directory of C:\\DRUMKITTY\\BEATS', ''].concat(rows,
        ['               ' + list.length + ' File(s)  ' + fmt(total).padStart(9) + ' bytes', '               0 Dir(s)   1,457,664 bytes free']);
    },
    load(a) {
      const q = a.join(' ').toLowerCase();
      if (!q) return [err('load what? (DIR shows them)')];
      const list = ctx.library(), hit = list.find((x) => x.file.toLowerCase() === q) || list.find((x) => x.file.toLowerCase().startsWith(q)) || list.find((x) => x.file.toLowerCase().includes(q));
      if (!hit) return [err('File not found - ' + q)];
      ctx.load(hit.beat());
      return [dim('Loaded ' + hit.file + ' (' + hit.beat().bpm + ' bpm' + (hit.beat().kit ? ', ' + hit.beat().kit + ' kit' : '') + ')')];
    },
    save: (a) => ['Saved ' + ctx.save(a.join(' ')) + ' ^_^'],
    new: () => { ctx.load({ file: 'untitled.mew', name: 'Untitled', bpm: 120, meter: '4/4', swing: 0, tracks: {} }); return [dim('New beat. Go!!')]; },
    type: () => toScript(ctx.beat()).trimEnd().split('\n'),
    show(a) {
      const b = ctx.beat(), ids = a.length ? a.map(drum).filter(Boolean) : KIT_IDS.filter((id) => b.tracks[id] && b.tracks[id].grids.some((g) => /[^.]/.test(g)));
      if (!ids.length) return [dim('(nothing playing. try: kick x...x...x...x...)')];
      return ids.map((id) => (id + ':').padEnd(8) + (b.tracks[id] ? b.tracks[id].grids.join(' , ') + (b.tracks[id].loop ? '  (loop)' : '') : '(empty)'));
    },
    play: () => { ctx.play(); return []; },
    stop: () => { ctx.stop(); return []; },
    bpm: (a) => (a.length ? script('bpm: ' + a[0]) : ['BPM is ' + ctx.beat().bpm]),
    swing: (a) => (a.length ? script('swing: ' + a[0]) : ['Swing is ' + (ctx.beat().swing || 0)]),
    meter(a) {
      if (!a.length) return ['Time signature is ' + ctx.beat().meter + '. Others: ' + Object.keys(METERS).join(' ')];
      if (!METERS[a[0]]) return [err('time signatures: ' + Object.keys(METERS).join(' '))];
      const b = clone(ctx.beat());
      refit(b, a[0]);
      ctx.set(b);
      return [dim('Now in ' + (METERS[a[0]].label || a[0]))];
    },
    kit: (a) => (a.length ? script('kit: ' + a[0].toLowerCase()) : ['Kit: ' + (ctx.beat().kit || 'studio') + '. Kits: ' + Object.keys(KITS).join(' ')]),
    clear(a) {
      if ((a[0] || '').toLowerCase() === 'all') { const b = clone(ctx.beat()); b.tracks = {}; delete b.events; ctx.set(b); return [dim('All clear.')]; }
      const id = drum(a[0]);
      if (!id) return [err('clear what? (a drum, or ALL)')];
      const b = clone(ctx.beat()); delete b.tracks[id]; ctx.set(b);
      return [dim(id + ' cleared')];
    },
    rev: (a, q) => edit(drum(a[0]), (g) => [...g].reverse().join(''), q),
    shift: (a, q) => edit(drum(a[0]), (g) => { const n = ((Math.round(+a[1] || 1) % g.length) + g.length) % g.length; return g.slice(g.length - n) + g.slice(0, g.length - n); }, q),
    rand: (a, q) => {
      const p = pct(a[1], 0.35);
      return edit(drum(a[0]), (g, n) => Array.from({ length: n }, (_, s) => (rnd() < p ? (s % 4 === 0 ? 'x' : rnd() < 0.6 ? 'o' : 'g') : '.')).join(''), q);
    },
    euclid(a, q) {
      const id = drum(a[0]), k = Math.round(+a[1]), n = Math.round(+a[2] || steps()), rot = Math.round(+a[3] || 0);
      if (!id || !(k >= 0) || !(n > 0 && n <= 64)) return [err('EUCLID drum hits [steps] [turn], like EUCLID kick 3 8')];
      const g = euclid(Math.min(k, n), n, rot), b = clone(ctx.beat()), bar = steps();
      b.tracks[id] = bar % n === 0 ? toTrack(g.repeat(bar / n)) : { grids: [g], loop: true, nudge: 0, gain: 1 };
      ctx.set(b, q);
      return q ? [] : [dim(id + ': ' + b.tracks[id].grids[0] + (b.tracks[id].loop ? '  (loop)' : ''))];
    },
    double: (a, q) => edit(drum(a[0]), (g, n) => Array.from({ length: n }, (_, i) => g[(i * 2) % g.length]).join(''), q),
    half: (a, q) => edit(drum(a[0]), (g, n) => Array.from({ length: n }, (_, i) => (i % 2 ? '.' : g[i / 2] || '.')).join(''), q),
    ghost: (a, q) => edit(drum(a[0]), (g) => g.replace(/\./g, () => (rnd() < pct(a[1], 0.25) ? 'g' : '.')), q),
    thin: (a, q) => edit(drum(a[0]), (g) => g.replace(/[^.]/g, (c) => (rnd() < pct(a[1], 0.3) ? '.' : c)), q),
    copy(a) {
      const x = drum(a[0]), y = drum(a[1]), b = clone(ctx.beat());
      if (!x || !y) return [err('COPY from to, like COPY hat shaker')];
      if (!b.tracks[x]) return [err(x + ' is empty')];
      b.tracks[y] = clone(b.tracks[x]); ctx.set(b);
      return [dim(x + ' copied onto ' + y)];
    },
    swap(a) {
      const x = drum(a[0]), y = drum(a[1]), b = clone(ctx.beat());
      if (!x || !y) return [err('SWAP a b, like SWAP kick snare (chaos)')];
      [b.tracks[x], b.tracks[y]] = [b.tracks[y], b.tracks[x]];
      if (!b.tracks[x]) delete b.tracks[x];
      if (!b.tracks[y]) delete b.tracks[y];
      ctx.set(b);
      return [dim(x + ' <-> ' + y)];
    },
    hit(a) { const id = drum(a[0]); if (!id) return [err('hit what?')]; ctx.hit(id, a[1] === undefined ? 1 : pct(a[1], 1)); return []; },
    fill(a) {
      const k = (a[0] || '').toLowerCase(), kinds = Object.keys(FILLS);
      if (k && !FILLS[k]) return [err('fills: ' + kinds.join(' '))];
      ctx.fill(k || kinds[Math.floor(rnd() * kinds.length)]);
      return [];
    },
    fills(a) {
      const w = (a[0] || '').toLowerCase();
      if (w === 'on' || w === 'off') { ctx.toggle('fills', w === 'on'); return [dim('Fills ' + w)]; }
      if (!a.length) return ['The drummer plays: ' + (ctx.beat().fills || ['(the usual)']).join(' '), dim('All of them: ' + Object.keys(FILLS).join(' '))];
      const bad = a.find((k) => !FILLS[k.toLowerCase()]);
      if (bad) return [err('no fill called ' + bad + '. Fills: ' + Object.keys(FILLS).join(' '))];
      return script('fills: ' + a.map((k) => k.toLowerCase()).join(' '));
    },
    mute: (a) => mixSet(a, 'mute', true), unmute: (a) => mixSet(a, 'mute', false),
    solo: (a) => mixSet(a, 'solo', true), unsolo: (a) => mixSet(a, 'solo', false),
    level(a) { const id = drum(a[0]) || (/^(bass|keys)$/i.test(a[0]) && a[0].toLowerCase()); if (!id || !(+a[1] >= 0)) return [err('LEVEL drum 0-1.2')]; ctx.mix(id, 'level', Math.min(1.2, +a[1])); return []; },
    pan(a) { const id = drum(a[0]) || (/^(bass|keys)$/i.test(a[0]) && a[0].toLowerCase()); if (!id || !(Math.abs(+a[1]) <= 1)) return [err('PAN drum -1..1')]; ctx.mix(id, 'pan', +a[1]); return []; },
    every(a) {
      const w = (a[0] || '').toLowerCase();
      if (!a.length) return jobs.length ? jobs.map((j, i) => (i + 1) + '. every ' + j.n + ' bars: ' + j.cmd) : [dim('Nothing runs every few bars. (EVERY 4 RAND HAT, say)')];
      if (w === 'off') { if (a[1]) jobs.splice(+a[1] - 1, 1); else jobs.length = 0; return [dim('OK')]; }
      const n = Math.round(+a[0]);
      if (!(n >= 1) || a.length < 2) return [err('EVERY n command, like EVERY 4 RAND HAT')];
      jobs.push({ n, cmd: a.slice(1).join(' ') });
      return [dim('Every ' + n + ' bar' + (n > 1 ? 's' : '') + ': ' + a.slice(1).join(' ') + (ctx.playing() ? '' : '  (once it plays)'))];
    },
    js(a, q, raw) {
      const b = clone(ctx.beat()), before = JSON.stringify(b), out = [];
      const api = Object.assign({}, HELPERS, {
        beat: b, steps: steps(), rng: Math.random,
        get: (d) => (b.tracks[drum(d)] ? b.tracks[drum(d)].grids[0] : ''),
        set: (d, g) => { const id = drum(d); if (!id) throw new Error('no drum called ' + d); b.tracks[id] = toTrack(String(g)); },
        print: (x) => { out.push(typeof x === 'string' ? x : JSON.stringify(x)); },
        run: (c) => { out.push(...run(c)); }
      });
      let v;
      try {
        // eslint-disable-next-line no-new-func
        v = new Function('api', 'code', 'with (api) { return eval(code); }')(api, raw);
      } catch (e) { return out.concat([err(e.message)]); }
      if (JSON.stringify(b) !== before) {
        const fixed = fromScript(toScript(b), b);
        if (fixed.errors.length) return out.concat([err('that made a beat that doesn\'t work: ' + fixed.errors[0].msg)]);
        ctx.set(fixed.beat);
      }
      if (v !== undefined && typeof v !== 'function') out.push(dim(typeof v === 'string' ? v : JSON.stringify(v)));
      return out;
    },
    alias(a, q, raw) {
      const m = /^\s*(\w+)\s*=\s*(.+)$/.exec(raw);
      if (!raw.trim()) return Object.keys(aliases).length ? Object.entries(aliases).map(([k, v]) => k + ' = ' + v) : [dim('No aliases yet. ALIAS boom = kick x...; hit horn')];
      if (!m) return [err('ALIAS name = commands')];
      aliases[m[1].toLowerCase()] = m[2];
      return [dim(m[1] + ' = ' + m[2])];
    },
    undo: () => { ctx.undo(); return []; },
    redo: () => { ctx.redo(); return []; },
    beatcode: () => { ctx.launch(); return []; },
    bc: () => { ctx.launch(); return []; },
    edit: () => { ctx.launch(); return []; },
    demo() {
      ctx.type(['new', 'bpm 88', 'kit dusty', 'kick x...|...x|..x.|....', 'snare ....|x...|....|x..g', 'hat x.o.', 'keys Dm9:8 G13:8 , Cmaj9:16',
        'bass d...|....|g...|.... , c...|....|c...|.c..', 'play', 'every 2 rand shaker 0.4', 'echo ur turn!! :D (EVERY OFF to stop the shaker)']);
      return [];
    }
  };
  // The player's switches: FILLS/BASS/KEYS ON|OFF; KEYS and BASS with anything else are Beat Script lines
  for (const sw of ['bass', 'keys']) {
    C[sw] = (a, q, raw) => {
      const w = (a[0] || '').toLowerCase();
      if (w === 'on' || w === 'off') { ctx.toggle(sw, w === 'on'); return [dim(sw + ' ' + w)]; }
      if (!a.length) { const b = ctx.beat()[sw]; return [b ? sw + ': ' + b.lines.join(' , ') : dim('no ' + sw + ' yet')]; }
      return script(sw + ': ' + raw, q);
    };
  }
  function mixSet(a, what, on) {
    const id = drum(a[0]);
    if (!id) return [err(what.toUpperCase() + ' which drum?')];
    ctx.mix(id, what, on);
    return [];
  }

  // ---- Running a line ----
  // Commands split on ; (outside quotes), except that JS, EACH, ALIAS and EVERY take the rest of the line, semicolons
  // and all. A drum name runs as a Beat Script line; so do the other script settings.
  function split(line) {
    const out = [];
    let cur = '', q = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (!cur.trim() && /^\s*(js|each|alias|every)\b/i.test(line.slice(i))) { out.push(line.slice(i)); cur = ''; break; }
      if (q) { if (ch === q) q = null; cur += ch; continue; }
      if (ch === '"' || ch === '\'') { q = ch; cur += ch; continue; }
      if (ch === ';') { out.push(cur); cur = ''; continue; }
      cur += ch;
    }
    out.push(cur);
    return out.map((s) => s.trim()).filter(Boolean);
  }
  function one(text, quiet, depth) {
    const m = /^(\S+)\s*(.*)$/.exec(text), word = m[1].toLowerCase().replace(/:$/, ''), raw = m[2], a = raw ? raw.split(/\s+/) : [];
    if (aliases[word] && depth < 5) return run(aliases[word] + (raw ? ' ' + raw : ''), quiet, depth + 1);
    if (C[word]) return C[word](a, quiet, raw);
    if (drum(word)) return script(drum(word) + ': ' + raw, quiet);
    if (SCRIPT_KEYS.has(word)) return script(word + ': ' + raw, quiet);
    return [err('\'' + m[1] + '\' is not recognized as an internal or external command, operable program or batch file. (HELP!!)')];
  }
  function run(line, quiet, depth = 0) {
    const out = [];
    for (const part of split(String(line))) {
      try { out.push(...one(part, quiet, depth)); } catch (e) { out.push(err(e.message)); }
    }
    return out;
  }

  return {
    run,
    // The start of every bar while it plays: run whatever's due, quietly (no undo for every bar of it). Returns what
    // they said, for the screen.
    onBar(bar) {
      const out = [];
      jobs.forEach((j) => { if (bar > 0 && bar % j.n === 0) out.push(...run(j.cmd, true).filter((l) => l.cls === 'err')); });
      return out;
    },
    // Tab completion: what the last word of `line` could be
    complete(line) {
      const words = line.split(/\s+/), last = (words[words.length - 1] || '').toLowerCase(), first = words[0].toLowerCase();
      let pool;
      if (words.length === 1) pool = Object.keys(C).concat(KIT_IDS, Object.keys(aliases), ['bass', 'keys', 'each', 'event', 'clear']);
      else if (first === 'load') pool = ctx.library().map((x) => x.file);
      else if (first === 'kit') pool = Object.keys(KITS);
      else if (first === 'meter') pool = Object.keys(METERS);
      else if (first === 'fill' || first === 'fills') pool = Object.keys(FILLS);
      else if (first === 'help') pool = Object.keys(C);
      else pool = KIT_IDS;
      return [...new Set(pool)].filter((p) => p.toLowerCase().startsWith(last));
    },
    words: () => Object.keys(C),
    jobs
  };
}

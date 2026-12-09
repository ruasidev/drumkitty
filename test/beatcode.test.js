import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compile, program, describe, EXAMPLES } from '../src/beatcode.js';
import { fromScript, toScript, compileBar } from '../src/beats.js';
import { PRESETS } from '../src/presets.js';
import { seeded } from './helpers.js';

const start = { file: 'x.mew', name: 'X', bpm: 120, meter: '4/4', swing: 0, tracks: {} };
// A beat the rest of the app can use: it writes out as Beat Script and reads back with no errors, and compiles
const usable = (b, what) => {
  assert.deepEqual(fromScript(toScript(b), b).errors, [], what);
  compileBar(b, 0, { rng: seeded(1) });
};

test('a program says what each bar plays', () => {
  const run = compile(`bpm(90); kit('dusty')
    kick('x...|...x')
    snare(['....x...', '....x.x.'])
    hat(rand(1))
    if (bar % 2) hit('horn', 14)
    keys('Dm9:8 G13:8'); bass('d...|g...')`);
  const a = run(0, start, seeded(1)).beat, b = run(1, a, seeded(2)).beat;
  assert.equal(a.bpm, 90); assert.equal(a.kit, 'dusty');
  assert.equal(a.tracks.kick.grids[0], 'x......xx......x', 'short grids go round');
  assert.equal(a.tracks.snare.grids[0], '....x.......x...'); assert.equal(b.tracks.snare.grids[0], '....x.x.....x.x.', 'a list takes turns');
  assert.equal(a.tracks.hat.grids[0].length, 16);
  assert.equal(a.events, undefined); assert.deepEqual(b.events, [[14, 'horn', 1]]);
  assert.deepEqual(a.keys, { lines: ['Dm9:8 G13:8'], strum: 1 });
  usable(a, 'bar 0'); usable(b, 'bar 1');
});

test('settings carry over; drums the program leaves out are silent; mem is kept', () => {
  const run = compile(`if (bar == 0) bpm(140)
    mem.n = (mem.n || 0) + 1
    print('count', mem.n)
    if (bar < 2) kick('x...')`);
  const a = run(0, start), b = run(1, a.beat), c = run(2, b.beat);
  assert.equal(c.beat.bpm, 140);
  assert.ok(b.beat.tracks.kick); assert.equal(c.beat.tracks.kick, undefined);
  assert.deepEqual(c.out, ['count 3']);
});

test('pattern tools', () => {
  const run = compile(`
    kick(rev('x..o'))                 // o..x round again
    snare(rotate('x...', 1))
    hat(layer('x...', '..o.'))
    rim(euclid(3, 8))
    clap(fast('x.......o.......'))
    bell(slow('xo'))
    shaker(loop('x.g'))
    tomHi(rep('x.', 2))`);
  const t = run(0, start).beat.tracks;
  assert.equal(t.kick.grids[0], 'o..xo..xo..xo..x');
  assert.equal(t.snare.grids[0], '.x...x...x...x..');
  assert.equal(t.hat.grids[0], 'x.o.x.o.x.o.x.o.');
  assert.equal(t.rim.grids[0], 'x..o..o.x..o..o.');
  assert.equal(t.clap.grids[0], 'x...o...x...o...');
  assert.equal(t.bell.grids[0], 'x.o.x.o.x.o.x.o.');
  assert.deepEqual(t.shaker, { grids: ['x.g'], loop: true, nudge: 0, gain: 1 });
  assert.equal(t.tomHi.grids[0], 'x.x.x.x.x.x.x.x.');
});

test('mistakes say what and where', () => {
  assert.throws(() => compile('kick(\'x...\''));
  const bad = (src) => { try { compile(src)(0, start); return 'no error'; } catch (e) { return describe(e); } };
  assert.match(bad('kick("x...")\nsnare("zz")'), /Line 2: snare: "zz" has a character/);
  assert.match(bad('kazoo("x...")'), /kazoo is not defined/);
  assert.match(bad('kit("banjo")'), /kit: one of/);
  assert.match(bad('keys("Dm9:12 G7:8")'), /add up to 20/);
  assert.match(bad('hit("horn", 40)'), /outside the bar/);
});

test('every example runs for 32 bars and makes beats the app can play', () => {
  for (const [name, src] of Object.entries(EXAMPLES)) {
    const run = compile(src);
    let b = start;
    for (let bar = 0; bar < 32; bar++) { b = run(bar, b, seeded(bar)).beat; usable(b, name + ' bar ' + bar); }
  }
});

test('any library beat written out as a program plays the same bars', () => {
  for (const p of PRESETS) {
    const run = compile(program(p));
    for (let bar = 0; bar < 4; bar++) {
      const b = run(bar, start, seeded(bar)).beat;
      usable(b, p.file);
      assert.equal(b.bpm, p.bpm); assert.equal(b.meter, p.meter); assert.equal(b.kit, p.kit, p.file);
      // What each drum plays in this bar (drums with nothing to play left out)
      const tracks = (x) => Object.fromEntries(Object.entries(x.tracks).map(([id, t]) => [id, t.loop ? t.grids[0] : t.grids[bar % t.grids.length]]).filter(([, g]) => /[^.]/.test(g)));
      assert.deepEqual(tracks(b), tracks(p), p.file + ' bar ' + bar);
    }
  }
});

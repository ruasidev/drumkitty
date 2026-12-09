import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toScript, fromScript, beat, chordNotes, readChords, compileBar, compileEach, refit, barsIn, spreadBars, unloop, addBar, deleteBar, clearBar, setStep } from '../src/beats.js';
import { seeded } from './helpers.js';
import { PRESETS } from '../src/presets.js';

test('every library beat survives the trip to text and back', () => {
  for (const p of PRESETS) {
    const { beat: back, errors } = fromScript(toScript(p), p);
    assert.deepEqual(errors, [], p.file);
    assert.equal(back.bpm, p.bpm); assert.equal(back.meter, p.meter); assert.equal(back.swing, p.swing || 0, p.file);
    assert.equal(back.swing8, p.swing8, p.file);
    for (const [id, tr] of Object.entries(p.tracks)) if (tr.grids.some((g) => /[^.]/.test(g))) assert.deepEqual(back.tracks[id], tr, `${p.file} ${id}`);
    assert.deepEqual(back.bass, p.bass, p.file);
    // Event numbers are written to three decimals
    assert.equal((back.events || []).length, (p.events || []).length, p.file);
    (p.events || []).forEach((e, i) => { const r = back.events[i]; assert.ok(Math.abs(r[0] - e[0]) < 1e-3 && r[1] === e[1] && Math.abs(r[2] - e[2]) < 1e-3, `${p.file} event ${i}`); });
    assert.deepEqual(back.fills, p.fills, p.file);
    assert.equal(back.kit, p.kit, p.file);
    assert.deepEqual(back.keys, p.keys, p.file);
    // each() comes back as code, recompiled from its text: same bars, same notes
    assert.equal(!!back.each, !!p.each, p.file);
    if (p.each) for (let bar = 0; bar < 8; bar++) assert.deepEqual(back.each(bar, seeded(bar)), p.each(bar, seeded(bar)), `${p.file} each(${bar})`);
  }
});

test('a hand-written script reads as written, comments and all', () => {
  const { beat: b, errors } = fromScript(`
    # my beat
    name: Test Beat
    bpm: 100
    meter: 3/4
    kick: x...|....|....   # the kick
  `, { file: 'a.mew', name: 'A' });
  assert.deepEqual(errors, []);
  assert.equal(b.name, 'Test Beat'); assert.equal(b.bpm, 100); assert.equal(b.meter, '3/4');
  assert.deepEqual(b.tracks.kick.grids, ['x...........']);
});

test('errors say which line and what is wrong', () => {
  const { errors } = fromScript('bpm: 900\nmeter: 4/4\nkick: x..\nkazoo: x...............\nsnare: x...|....|....|...!\nevent: 99 kick 1\nbass: z...............\nhello');
  const by = Object.fromEntries(errors.map((e) => [e.line, e.msg]));
  assert.match(by[1], /bpm/);
  assert.match(by[3], /3 steps/);
  assert.match(by[4], /unknown instrument "kazoo"/);
  assert.ok(by[5], 'bad character');
  assert.match(by[6], /inside the bar/);
  assert.match(by[7], /bass/);
  assert.match(by[8], /name: value/);
});

test('options and lists come through', () => {
  const { beat: b, errors } = fromScript('meter: 3/4\nhat: x.x.|x.x.|x.x. , x.x.|x.x.|xrxr nudge=6 gain=0.8\nbell: x.. loop\nbass: c---|g...|.... type=808 glide\nevent: 10.5 tomHi 0.7\nswing8: 0.6\ncrash: off\neach: off', { each: () => [] });
  assert.deepEqual(errors, []);
  assert.deepEqual(b.tracks.hat, { grids: ['x.x.x.x.x.x.', 'x.x.x.x.xrxr'], loop: false, nudge: 6, gain: 0.8 });
  assert.deepEqual(b.tracks.bell, { grids: ['x..'], loop: true, nudge: 0, gain: 1 });
  assert.deepEqual(b.bass, { lines: ['c---g.......'], type: '808', glide: true, wobble: 0 });
  assert.deepEqual(b.events, [[10.5, 'tomHi', 0.7]]);
  assert.equal(b.swing8, 0.6); assert.equal(b.crash, false); assert.equal(b.each, undefined, 'each: off drops it');
});

test('the script the app writes for a fresh beat reads back cleanly', () => {
  const b = beat('t.mew', { tracks: { kick: 'x...|....|x...|....' } });
  assert.deepEqual(fromScript(toScript(b), b).errors, []);
});

test('chords: names to notes, lines to lengths, and wrong ones say why', () => {
  assert.deepEqual(chordNotes('Dm9'), [50, 53, 57, 60, 64]);
  assert.deepEqual(chordNotes('C'), [48, 52, 55]);
  assert.deepEqual(chordNotes('A7'), [45, 49, 52, 55]);
  assert.deepEqual(chordNotes('C/E'), [40, 48, 52, 55]);
  assert.deepEqual(chordNotes('F#m7b5'), [54, 57, 60, 64]);
  assert.equal(chordNotes('H7'), null); assert.equal(chordNotes('Cbanana'), null);
  const line = readChords('Dm9:8 .:4 G13');
  assert.deepEqual(line.map((c) => [c.at, c.len, c.name]), [[0, 8, 'Dm9'], [12, 4, 'G13']]);
  assert.equal(line.total, 16);
  assert.match(readChords('Dm9:8 Xyz:8'), /isn't a chord/);
});

test('keys compile to notes, strummed, and refit to a new bar length', () => {
  const b = beat('k.mew', { tracks: {}, keys: { chords: ['Cmaj7:8 G7:8'], strum: 2 } });
  const ev = compileBar(b, 0, { humanize: 0, rng: seeded(1) }).filter((e) => e.kind === 'keys');
  assert.deepEqual(ev.map((e) => [e.at, e.midi, e.dur]), [[0, 48, 8], [0, 52, 8], [0, 55, 8], [0, 59, 8], [8, 55, 8], [8, 59, 8], [8, 62, 8], [8, 65, 8]]);
  assert.deepEqual(ev.slice(0, 4).map((e) => e.ms), [0, 18, 36, 54], 'each note 9 ms x strum after the last');
  refit(b, '3/4');
  assert.deepEqual(b.keys.lines, ['Cmaj7:8 G7:4']);
});

test('Beat Script: kits, keys, euclid(), short grids, and each: as code', () => {
  const { beat: b, errors } = fromScript([
    'kit: dusty', 'hat: x.o.', 'kick: euclid(3,8)', 'keys: Am9:16 , Dm9:8 G13:8 strum=0.5',
    'each: bar % 2 ? [[14, "horn", chance(rng, 1) ? 1 : 0]] : []'
  ].join('\n'));
  assert.deepEqual(errors, []);
  assert.equal(b.kit, 'dusty');
  assert.deepEqual(b.tracks.hat.grids, ['x.o.x.o.x.o.x.o.']);
  assert.deepEqual(b.tracks.kick.grids, ['x..o..o.x..o..o.']);
  assert.deepEqual(b.keys, { lines: ['Am9:16', 'Dm9:8 G13:8'], strum: 0.5 });
  assert.deepEqual(b.each(1, Math.random), [[14, 'horn', 1]]);
  assert.deepEqual(b.each(0, Math.random), []);
  const bad = fromScript('kit: banjo\nkeys: Dm9:12 G7:8\neach: [[1, "kazoo", 1]]').errors.map((e) => e.msg).join(' | ');
  assert.match(bad, /kit must be/); assert.match(bad, /add up to 20/); assert.match(bad, /kazoo/);
  assert.throws(() => compileEach('this is not code'));
});

test('bars: how many, spread out, added, taken out, cleared, and it still plays the same', () => {
  const b = beat('b.mew', { tracks: { kick: ['x...............', 'x.......x.......'], hat: 'x.x.x.x.x.x.x.x.', bell: { grid: 'x..', loop: true } },
    keys: { chords: ['Am:16', 'F:16', 'C:16'] }, bass: { notes: 'a...............' } });
  assert.equal(barsIn(b), 6, 'lists of 2 and 3 meet every 6 bars; the loop does not count');
  const before = Array.from({ length: 6 }, (_, bar) => compileBar(b, bar, { humanize: 0 }).map((e) => [e.at, e.kind, e.midi]));
  spreadBars(b, 6);
  assert.equal(b.tracks.kick.grids.length, 6); assert.equal(b.tracks.hat.grids.length, 6); assert.equal(b.keys.lines.length, 6);
  assert.deepEqual(b.tracks.bell.grids, ['x..'], 'loops are left alone');
  assert.deepEqual(Array.from({ length: 6 }, (_, bar) => compileBar(b, bar, { humanize: 0 }).map((e) => [e.at, e.kind, e.midi])), before);
  addBar(b, 1);
  assert.equal(barsIn(b), 7); assert.equal(b.tracks.kick.grids[2], b.tracks.kick.grids[1]); assert.equal(b.keys.lines[2], 'F:16');
  clearBar(b, 2);
  assert.equal(b.tracks.kick.grids[2], '................'); assert.equal(b.keys.lines[2], 'F:16', 'clearing leaves the chords');
  deleteBar(b, 2); deleteBar(b, 0);
  assert.equal(barsIn(b), 5); assert.equal(b.tracks.kick.grids[0], 'x.......x.......');
  const one = beat('o.mew', { tracks: { kick: 'x...............' } });
  deleteBar(one, 0); assert.equal(barsIn(one), 1, 'the last bar stays');
  addBar(one, 0); assert.equal(barsIn(one), 2);
});

test('a loop written out bar by bar plays the same, and then a step changes in one bar only', () => {
  const b = beat('l.mew', { tracks: { kick: ['x...............', 'x.......x.......'], bell: { grid: 'x..', loop: true }, rim: { grid: 'x......', loop: true } } });
  const hits = (kind) => Array.from({ length: 12 }, (_, bar) => compileBar(b, bar, { humanize: 0 }).filter((e) => e.kind === kind).map((e) => e.at));
  const before = hits('bell');
  assert.equal(unloop(b, 'bell'), true);
  assert.equal(b.tracks.bell.loop, false); assert.equal(b.tracks.bell.grids.length, 3, 'three steps against sixteen: round again in 3 bars');
  assert.equal(barsIn(b), 6);
  assert.deepEqual(hits('bell'), before);
  spreadBars(b, 6);
  assert.ok(!before[2].includes(0));
  setStep(b, 'bell', 2, 0, 'x');
  const after = hits('bell');
  after.forEach((at, bar) => (bar % 6 === 2 ? assert.deepEqual(at, [0, ...before[bar]]) : assert.deepEqual(at, before[bar], 'bar ' + (bar + 1))));
  assert.equal(unloop(b, 'rim'), false, 'seven bars against six would be 42: it stays a loop');
  assert.equal(b.tracks.rim.loop, true);
});

test('a # inside a word is a sharp, not a comment', () => {
  const { beat: b, errors } = fromScript('keys: F#m7:8 A7#9:8   # the chords\n# a comment\nkick: x...|....|x...|....#not a comment start, so this is an error');
  assert.deepEqual(b.keys.lines, ['F#m7:8 A7#9:8']);
  assert.equal(errors.length, 1); assert.equal(errors[0].line, 3);
});

test('bass types: any of the seven, written and read back; anything else is an error', () => {
  for (const type of ['synth', 'sub', 'reese', 'acid', 'finger', 'upright', '808']) {
    const { beat: b, errors } = fromScript('bass: c...|..g.|....|.... type=' + type);
    assert.deepEqual(errors, [], type); assert.equal(b.bass.type, type);
    assert.equal(fromScript(toScript(b)).beat.bass.type, type);
  }
  assert.match(fromScript('bass: c............... type=tuba').errors[0].msg, /bass type is one of .*reese.*upright/);
});

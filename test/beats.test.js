import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beat, compileBar, inStep, swingAt, euclid, times, gridFor, setStep, refit, charAt } from '../src/beats.js';
import { METERS } from '../src/sequencer.js';

import { seeded } from './helpers.js';
const quiet = { humanize: 0, rng: seeded(1) };
const kinds = (ev) => ev.map((e) => e.kind).sort();

test('a grid compiles to events at its steps, at its velocities', () => {
  const b = beat('t', { tracks: { kick: 'x...|....|x...|....', snare: '....|o...|....|g...', hat: '5...|....|....|....' } });
  const ev = compileBar(b, 0, quiet);
  const byTime = (a, b2) => a[0] - b2[0] || (a[1] < b2[1] ? -1 : 1);
  assert.deepEqual(ev.map((e) => [e.at, e.kind, e.v]).sort(byTime), [[0, 'hat', 0.5], [0, 'kick', 1], [4, 'snare', 0.7], [8, 'kick', 1], [12, 'snare', 0.3]]);
});

test('rolls put two, three or four hits inside one sixteenth, the later ones softer', () => {
  for (const [ch, n] of [['r', 2], ['t', 3], ['R', 4]]) {
    const ev = compileBar(beat('t', { tracks: { hat: ch + '...............' } }), 0, quiet);
    assert.equal(ev.length, n, ch);
    ev.forEach((e, i) => assert.ok(Math.abs(e.at - i / n) < 1e-9, `${ch} hit ${i}`));
    assert.ok(ev[1].v < ev[0].v);
  }
});

test('a flam is a soft grace note just before the hit (step 0 picks it up)', () => {
  const ev = compileBar(beat('t', { tracks: { snare: 'f...............' } }), 0, quiet);
  assert.equal(ev.length, 2);
  assert.ok(ev[0].at < 0 && ev[0].v < 0.5);
  assert.equal(inStep(ev, 0).length, 2);
});

test('? plays about half the time', () => {
  const b = beat('t', { tracks: { shaker: '????????????????' } }), rng = seeded(5);
  let hits = 0;
  for (let bar = 0; bar < 100; bar++) hits += compileBar(b, bar, { humanize: 0, rng }).length;
  assert.ok(hits > 650 && hits < 950, `${hits} of 1600`);
});

test('a list takes turns bar by bar; a loop runs on across bars at its own length', () => {
  const b = beat('t', { tracks: { kick: ['x...............', '....x...........'], bell: { grid: 'x..', loop: true } } });
  assert.equal(compileBar(b, 0, quiet).find((e) => e.kind === 'kick').at, 0);
  assert.equal(compileBar(b, 1, quiet).find((e) => e.kind === 'kick').at, 4);
  assert.equal(compileBar(b, 2, quiet).find((e) => e.kind === 'kick').at, 0);
  // 16 steps of a 3-step loop: bar 0 hits 0,3,..15; bar 1 carries on from step 16 (16 % 3 = 1), so its first hit is at 2
  assert.deepEqual(compileBar(b, 0, quiet).filter((e) => e.kind === 'bell').map((e) => e.at), [0, 3, 6, 9, 12, 15]);
  assert.deepEqual(compileBar(b, 1, quiet).filter((e) => e.kind === 'bell').map((e) => e.at), [2, 5, 8, 11, 14]);
  assert.equal(gridFor(b.tracks.bell, 1, 16), '..x..x..x..x..x.');
});

test('events go anywhere, and each() adds more bar by bar', () => {
  const b = beat('t', { tracks: {}, events: [[10.5, 'tomHi', 0.8]], each: (bar) => (bar === 3 ? [[14, 'horn']] : []) });
  assert.deepEqual(compileBar(b, 0, quiet).map((e) => [e.at, e.kind]), [[10.5, 'tomHi']]);
  assert.deepEqual(kinds(compileBar(b, 3, quiet)), ['horn', 'tomHi']);
  assert.equal(compileBar(b, 3, quiet).find((e) => e.kind === 'horn').v, 1, 'velocity defaults to full');
  assert.deepEqual(inStep(compileBar(b, 0, quiet), 10).map((e) => e.kind), ['tomHi']);
});

test('swing warps time: off-beats move, downbeats stay, and off-grid notes swing along', () => {
  const b = { swing: 0.5 };
  assert.equal(swingAt(b, 0), 0); assert.equal(swingAt(b, 2), 2); assert.equal(swingAt(b, 1), 1.5);
  assert.equal(swingAt(b, 0.5), 0.75, 'halfway to the off-beat stays halfway');
  assert.equal(swingAt(b, 1.5), 1.75, 'and so does halfway after it');
  const jazz = { swing8: 0.67 };
  assert.ok(Math.abs(swingAt(jazz, 2) - 2.67) < 1e-9);
  assert.equal(swingAt(jazz, 4), 4);
  for (let p = 0; p < 16; p += 0.25) assert.ok(swingAt({ swing: 0.4, swing8: 0.6 }, p + 0.25) > swingAt({ swing: 0.4, swing8: 0.6 }, p), 'never runs backwards');
});

test('nudge moves a track by milliseconds; humanizing never moves the kick', () => {
  const b = beat('t', { tracks: { snare: { grid: 'x...............', nudge: 15 }, kick: 'x...............' } });
  const rng = seeded(9);
  for (let i = 0; i < 200; i++) {
    const ev = compileBar(b, 0, { humanize: 1, rng });
    assert.equal(ev.find((e) => e.kind === 'kick').ms, 0);
    const s = ev.find((e) => e.kind === 'snare').ms;
    assert.ok(s >= 11 && s <= 19, `snare at ${s} ms`);
  }
});

test('a fill takes over the hands, stop time takes over everything, and a phrase crashes in', () => {
  const b = beat('t', { tracks: { kick: 'xxxxxxxxxxxxxxxx', snare: 'xxxxxxxxxxxxxxxx' }, bass: { notes: 'cccccccccccccccc' } });
  const fill = { from: 8, ev: [[0, 'tomHi', 1]] };
  const ev = compileBar(b, 3, { fills: true, plan: fill, ...quiet });
  assert.ok(ev.some((e) => e.kind === 'snare' && e.at === 7) && !ev.some((e) => e.kind === 'snare' && e.at >= 8), 'snare gives way at the fill');
  assert.ok(ev.some((e) => e.kind === 'kick' && e.at === 12), 'the kick keeps going');
  assert.ok(ev.some((e) => e.kind === 'tomHi' && e.at === 8), 'the fill plays');
  const stop = compileBar(b, 3, { fills: true, plan: { from: 8, mute: 'all', ev: [] }, ...quiet });
  assert.ok(!stop.some((e) => e.at >= 8), 'stop time: silence');
  assert.ok(compileBar(b, 4, { fills: true, ...quiet }).some((e) => e.kind === 'crash' && e.at === 0));
  assert.ok(compileBar(b, 8, { fills: true, ...quiet }).some((e) => e.kind === 'boom'));
  assert.ok(!compileBar(b, 4, { fills: false, ...quiet }).some((e) => e.kind === 'crash'));
});

test('bass notes hold for their dashes, and lines take turns', () => {
  const b = beat('t', { tracks: {}, bass: { notes: ['c---....E.......', 'g...............'] } });
  const bar0 = compileBar(b, 0, quiet).filter((e) => e.kind === 'bass');
  assert.deepEqual(bar0.map((e) => [e.at, e.midi, e.dur]), [[0, 36, 4], [8, 52, 1]]);
  assert.equal(compileBar(b, 1, quiet).find((e) => e.kind === 'bass').midi, 43);
});

test('editing a step writes into whichever grid that bar plays', () => {
  const b = beat('t', { tracks: { hat: ['x...............', 'o...............'], bell: { grid: 'x..', loop: true } } });
  setStep(b, 'hat', 1, 2, 'g');
  assert.equal(b.tracks.hat.grids[1], 'o.g.............');
  assert.equal(b.tracks.hat.grids[0], 'x...............', 'the other bar is untouched');
  setStep(b, 'bell', 1, 0, 'x');   // bar 1, step 0 is loop position 16 % 3 = 1
  assert.equal(b.tracks.bell.grids[0], 'xx.');
  setStep(b, 'clap', 0, 4, 'x');
  assert.equal(charAt(b.tracks.clap, 0, 4, 16), 'x', 'a new track appears when you write to it');
});

test('a new time signature keeps what fits and repeats it into a longer bar; loops keep their length', () => {
  const b = beat('t', { tracks: { kick: 'x...x...x...x...', bell: { grid: 'x..', loop: true } }, bass: { notes: 'c---............' } });
  refit(b, '3/4');
  assert.equal(b.tracks.kick.grids[0], 'x...x...x...');
  assert.equal(b.tracks.bell.grids[0], 'x..');
  refit(b, '15/8');
  assert.equal(b.tracks.kick.grids[0].length, 30);
  assert.equal(b.bass.lines[0].length, 30);
  assert.equal(b.meter, '15/8');
});

test('helpers: euclid spreads hits evenly; times repeats', () => {
  assert.equal(euclid(4, 16), 'x...o...o...o...');
  assert.equal(euclid(3, 8), 'x..o..o.');
  for (let n = 1; n <= 32; n++) for (let k = 0; k <= n; k++) assert.equal(euclid(k, n).replace(/\./g, '').length, k, `${k}/${n}`);
  assert.equal(times('x.|..', 3), 'x...x...x...');
});

test('every time signature adds up', () => {
  for (const [name, m] of Object.entries(METERS)) assert.equal(m.group.reduce((a, b2) => a + b2, 0), m.steps, name);
});

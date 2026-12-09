import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toScript, fromScript, beat } from '../src/beats.js';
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
    assert.equal(back.each, p.each, p.file);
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
  const { errors } = fromScript('bpm: 900\nmeter: 4/4\nkick: x...\nkazoo: x...............\nsnare: x...|....|....|...!\nevent: 99 kick 1\nbass: z...............\nhello');
  const by = Object.fromEntries(errors.map((e) => [e.line, e.msg]));
  assert.match(by[1], /bpm/);
  assert.match(by[3], /1 steps|4 steps/);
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

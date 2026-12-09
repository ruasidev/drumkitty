import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode, decode } from '../src/share.js';
import { PRESETS } from '../src/presets.js';
import { beat } from '../src/beats.js';

test('every library beat survives the round trip through a link (its each() comes back too)', () => {
  for (const p of PRESETS) {
    const back = decode(encode(p));
    assert.ok(back, p.file);
    assert.equal(back.bpm, p.bpm); assert.equal(back.meter, p.meter); assert.equal(back.swing, p.swing);
    for (const [id, tr] of Object.entries(p.tracks)) if (tr.grids.some((g) => /[^.]/.test(g))) assert.deepEqual(back.tracks[id], tr, `${p.file} ${id}`);
    if (p.bass) assert.deepEqual(back.bass, p.bass, p.file);
    if (p.events) assert.deepEqual(back.events, p.events, p.file);
    assert.deepEqual(back.keys, p.keys, p.file);
    assert.equal(back.kit, p.kit, p.file);
    assert.equal(back.each, p.each, p.file);
  }
});

test('names with any characters come back intact', () => {
  assert.equal(decode(encode({ ...PRESETS[0], name: 'mÿ bëat ★ 7½' })).name, 'mÿ bëat ★ 7½');
});

test('broken or tampered links give null, not a broken beat', () => {
  const good = encode(beat('x.mew', { tracks: { kick: 'x...............' }, events: [[3.5, 'rim', 0.5]] }));
  for (const bad of ['', 'nonsense', good.slice(0, 20), good + '!!!', '%%%']) assert.equal(decode(bad), null, bad);
  const tamper = (fn) => {
    const d = JSON.parse(Buffer.from(good.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString());
    fn(d);
    return Buffer.from(JSON.stringify(d)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  assert.ok(decode(tamper(() => {})), 'untampered still works');
  assert.equal(decode(tamper((d) => { d.m = '13/7'; })), null, 'unknown meter');
  assert.equal(decode(tamper((d) => { d.b = 9000; })), null, 'tempo out of range');
  assert.equal(decode(tamper((d) => { d.t.kick = 'x'; })), null, 'wrong length');
  assert.equal(decode(tamper((d) => { d.t.kazoo = 'x...............'; })), null, 'unknown instrument');
  assert.equal(decode(tamper((d) => { d.t.kick = '<b>.............'; })), null, 'bad characters');
  assert.equal(decode(tamper((d) => { d.e = [[3, 'kazoo', 1]]; })), null, 'unknown instrument in an event');
  assert.equal(decode(tamper((d) => { d.e = [[99, 'rim', 1]]; })), null, 'event outside the bar');
});

test('a link never carries code; a beat saved on this computer keeps it', async () => {
  const { compileEach } = await import('../src/beats.js');
  const b = beat('mine.mew', { tracks: { kick: 'x...............' } });
  b.each = compileEach('bar % 2 ? [[14, "horn", 1]] : []');
  assert.equal(decode(encode(b)).each, undefined, 'the link left the code out');
  const saved = decode(encode(b, { code: true }), { code: true });
  assert.deepEqual(saved.each(1, Math.random), [[14, 'horn', 1]]);
  assert.equal(decode(encode(b, { code: true })).each, undefined, 'and a link reader ignores it even if it is there');
});

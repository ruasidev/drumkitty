import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUNDS, render, room } from '../src/drums.js';

const SR = 44100;
const kit = Object.fromEntries(Object.keys(SOUNDS).map((k) => [k, render(k, SR)]));
const rms = (x, from = 0, to = x.length) => { let s = 0; for (let i = from; i < to; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, to - from)); };
const peak = (x) => x.reduce((p, v) => Math.max(p, Math.abs(v)), 0);
// Where the energy is, roughly: the average frequency weighted by how much there is of it, from zero crossings of
// the signal against its own slope (cheap, and plenty to tell a kick from a hat)
const brightness = (x) => { const n = Math.min(x.length, SR * 0.15); let d = 0; for (let i = 1; i < n; i++) d += (x[i] - x[i - 1]) ** 2; return Math.sqrt(d / rms(x, 0, n) ** 2 / n) * SR / (2 * Math.PI); };

test('every take of every drum is clean, at its level, and dies away', () => {
  for (const [kind, layers] of Object.entries(kit)) {
    assert.equal(layers.length, SOUNDS[kind].layers.length, kind);
    layers.forEach((l) => l.takes.forEach((chs) => {
      const p = Math.max(...chs.map(peak));
      assert.ok(p <= SOUNDS[kind].peak * l.v * 1.12 + 1e-6, kind + ' is too loud');
      assert.ok(p > SOUNDS[kind].peak * l.v * 0.85, kind + ' is too quiet');
      chs.forEach((x) => {
        assert.ok(x.every(Number.isFinite), kind + ' has a NaN');
        const tail = x.subarray(x.length - Math.round(SR * 0.05));
        assert.ok(rms(tail) < p * 0.03, kind + ' is still ringing at the end of its take');
      });
    }));
  }
});

test('the takes of a drum are different hits, and a seed always makes the same one', () => {
  for (const kind of ['kick', 'snare', 'hat', 'crash']) {
    const [a, b] = kit[kind][0].takes;
    let diff = 0;
    for (let i = 0; i < Math.min(a[0].length, b[0].length); i++) diff += Math.abs(a[0][i] - b[0][i]);
    assert.ok(diff > 1, kind + ' takes are identical');
  }
  assert.deepEqual(render('rim', SR)[0].takes[1][0], kit.rim[0].takes[1][0]);
});

test('soft layers are quieter and darker than hard ones', () => {
  for (const kind of ['snare', 'hat', 'kick']) {
    const soft = kit[kind][0].takes[0][0], hard = kit[kind][kit[kind].length - 1].takes[0][0];
    assert.ok(rms(soft) < rms(hard), kind + ' soft layer is louder');
    if (kind !== 'kick') assert.ok(brightness(soft) < brightness(hard), kind + ' soft layer is brighter');
  }
});

test('each drum sits where it should: kicks low, hats high, the snare in between', () => {
  const b = (kind) => brightness(kit[kind][kit[kind].length - 1].takes[0][0]);
  assert.ok(b('kick') < 450, 'kick at ' + b('kick'));
  assert.ok(b('boom') < 150, '808 at ' + b('boom'));
  // A tom's pitch, once the attack is over and the fundamental is all that's left: from how often it crosses zero
  // (low-passed first, so the overtones don't add crossings of their own)
  const pitch = (kind) => {
    const x = Float64Array.from(kit[kind][1].takes[0][0]), a = Math.round(SR * 0.15), z = Math.round(SR * 0.4), k = 1 - Math.exp(-2 * Math.PI * 250 / SR);
    for (let pass = 0; pass < 4; pass++) for (let i = 1; i < x.length; i++) x[i] = x[i - 1] + k * (x[i] - x[i - 1]);
    let n = 0;
    for (let i = a + 1; i < z; i++) if ((x[i] > 0) !== (x[i - 1] > 0)) n++;
    return n / 2 / 0.25;
  };
  assert.ok(Math.abs(pitch('tomHi') - 196) < 25 && Math.abs(pitch('tomMid') - 147) < 20 && Math.abs(pitch('tomLo') - 98) < 15, 'toms at ' + ['tomHi', 'tomMid', 'tomLo'].map(pitch));
  assert.ok(b('snare') > 1000 && b('snare') < 6000, 'snare at ' + b('snare'));
  assert.ok(b('hat') > 6000, 'hat at ' + b('hat'));
  assert.ok(b('crash') > 2000, 'crash at ' + b('crash'));
});

test('the cymbals are stereo and the room is a stereo tail that fades out', () => {
  for (const kind of ['open', 'crash', 'ride']) assert.equal(kit[kind][0].takes[0].length, 2, kind);
  const [L, R] = room(SR);
  assert.equal(L.length, R.length);
  assert.ok(rms(L, 0, SR * 0.2) > rms(L, SR * 1, SR * 1.2) * 20);
  assert.notDeepEqual(L.subarray(0, 2000), R.subarray(0, 2000));
});

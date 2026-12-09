import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KITS, render, room, renderKeys, renderBasses, vinyl, KEYS, BASS_NOTES } from '../src/drums.js';

const SR = 44100;
const kits = Object.fromEntries(Object.keys(KITS).map((kit) => [kit, Object.fromEntries(Object.keys(KITS[kit]).map((k) => [k, render(k, SR, kit)]))]));
const studio = kits.studio;
const rms = (x, from = 0, to = x.length) => { let s = 0; for (let i = from; i < to; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, to - from)); };
const peak = (x) => x.reduce((p, v) => Math.max(p, Math.abs(v)), 0);
// Roughly where the energy is: how fast the signal moves against how big it is (cheap, and plenty to tell a kick
// from a hat)
const brightness = (x) => { const n = Math.min(x.length, SR * 0.15); let d = 0; for (let i = 1; i < n; i++) d += (x[i] - x[i - 1]) ** 2; return Math.sqrt(d / rms(x, 0, n) ** 2 / n) * SR / (2 * Math.PI); };

test('every take of every drum in every kit is clean, at its level, and dies away', () => {
  for (const [kit, sounds] of Object.entries(kits)) {
    for (const [kind, layers] of Object.entries(sounds)) {
      const name = kit + ' ' + kind;
      assert.equal(layers.length, KITS[kit][kind].layers.length, name);
      layers.forEach((l) => l.takes.forEach((chs) => {
        const p = Math.max(...chs.map(peak));
        assert.ok(p <= KITS[kit][kind].peak * l.v * 1.12 + 1e-6, name + ' is too loud');
        assert.ok(p > KITS[kit][kind].peak * l.v * 0.85, name + ' is too quiet');
        chs.forEach((x) => {
          assert.ok(x.every(Number.isFinite), name + ' has a NaN');
          assert.ok(rms(x.subarray(x.length - Math.round(SR * 0.05))) < p * 0.03, name + ' is still ringing at the end of its take');
        });
      }));
    }
  }
});

test('every kit has every drum', () => {
  for (const kit of Object.keys(KITS)) assert.deepEqual(Object.keys(KITS[kit]).sort(), Object.keys(KITS.studio).sort(), kit);
});

test('the takes of a drum are different hits, and a seed always makes the same one', () => {
  for (const kind of ['kick', 'snare', 'hat', 'crash', 'ride']) {
    const [a, b] = studio[kind][0].takes;
    let diff = 0;
    for (let i = 0; i < Math.min(a[0].length, b[0].length); i++) diff += Math.abs(a[0][i] - b[0][i]);
    assert.ok(diff > 1, kind + ' takes are identical');
  }
  assert.deepEqual(render('rim', SR)[0].takes[1][0], studio.rim[0].takes[1][0]);
});

test('soft layers are quieter and darker than hard ones', () => {
  for (const kind of ['snare', 'hat', 'kick']) {
    const soft = studio[kind][0].takes[0][0], hard = studio[kind][studio[kind].length - 1].takes[0][0];
    assert.ok(rms(soft) < rms(hard), kind + ' soft layer is louder');
    if (kind !== 'kick') assert.ok(brightness(soft) < brightness(hard), kind + ' soft layer is brighter');
  }
});

test('each drum sits where it should: kicks low, hats high, the snare in between', () => {
  for (const [kit, sounds] of Object.entries(kits)) {
    const b = (kind) => brightness(sounds[kind][sounds[kind].length - 1].takes[0][0]);
    assert.ok(b('kick') < 800, kit + ' kick at ' + b('kick'));
    assert.ok(b('hat') > 5000, kit + ' hat at ' + b('hat'));
    assert.ok(b('snare') > 1000 && b('snare') < 7000, kit + ' snare at ' + b('snare'));
    assert.ok(b('ride') > 2500, kit + ' ride at ' + b('ride'));
  }
  // A tom's pitch, once the attack is over and the fundamental is all that's left: from how often it crosses zero
  // (low-passed first, so the overtones don't add crossings of their own)
  const pitch = (kind) => {
    const x = Float64Array.from(studio[kind][1].takes[0][0]), a = Math.round(SR * 0.15), z = Math.round(SR * 0.4), k = 1 - Math.exp(-2 * Math.PI * 250 / SR);
    for (let pass = 0; pass < 4; pass++) for (let i = 1; i < x.length; i++) x[i] = x[i - 1] + k * (x[i] - x[i - 1]);
    let n = 0;
    for (let i = a + 1; i < z; i++) if ((x[i] > 0) !== (x[i - 1] > 0)) n++;
    return n / 2 / 0.25;
  };
  assert.ok(Math.abs(pitch('tomHi') - 196) < 25 && Math.abs(pitch('tomMid') - 147) < 20 && Math.abs(pitch('tomLo') - 98) < 15, 'toms at ' + ['tomHi', 'tomMid', 'tomLo'].map(pitch));
});

test('the ride is mostly wash and ping, not a low drone', () => {
  // The first version rang a 452 Hz tone for two seconds; the energy below 1.2 kHz should now be a small part
  const x = studio.ride[0].takes[0][0], lo = Float64Array.from(x), k = 1 - Math.exp(-2 * Math.PI * 1200 / SR);
  for (let pass = 0; pass < 4; pass++) for (let i = 1; i < lo.length; i++) lo[i] = lo[i - 1] + k * (lo[i] - lo[i - 1]);
  assert.ok(rms(lo, SR * 0.3, SR * 1.5) < rms(x, SR * 0.3, SR * 1.5) * 0.25, 'too much low ring in the ride: ' + (rms(lo, SR * 0.3, SR * 1.5) / rms(x, SR * 0.3, SR * 1.5)).toFixed(2));
});

test('the dusty kit is darker than the studio one', () => {
  for (const kind of ['snare', 'hat', 'kick']) {
    const b = (kit) => brightness(kits[kit][kind][kits[kit][kind].length - 1].takes[0][0]);
    assert.ok(b('dusty') < b('studio'), kind);
  }
});

test('the keys: every few semitones at two strengths, in tune, and the hard ones brighter', () => {
  const keys = renderKeys(SR);
  assert.equal(keys.length, Math.floor((KEYS.to - KEYS.from) / KEYS.every) + 1);
  const a = keys.find((k) => k.midi === 57), x = a.layers[1].take;   // A3, 220 Hz
  let n = 0;
  for (let i = SR * 0.5 + 1; i < SR * 1.5; i++) if ((x[i] > 0) !== (x[i - 1] > 0)) n++;
  assert.ok(Math.abs(n / 2 - 220) < 4, 'A3 at ' + n / 2);
  assert.ok(brightness(a.layers[0].take) < brightness(a.layers[1].take));
  keys.forEach((k) => k.layers.forEach((l) => assert.ok(l.take.every(Number.isFinite) && peak(l.take) <= 0.51)));
});

test('the cymbals are stereo; the room and the record are stereo too, and the record loops without a seam', () => {
  for (const kind of ['open', 'crash', 'ride']) assert.equal(studio[kind][0].takes[0].length, 2, kind);
  const [L, R] = room(SR);
  assert.equal(L.length, R.length);
  assert.ok(rms(L, 0, SR * 0.2) > rms(L, SR * 1, SR * 1.2) * 20);
  assert.notDeepEqual(L.subarray(0, 2000), R.subarray(0, 2000));
  const [vl] = vinyl(SR);
  assert.ok(Math.abs(vl[vl.length - 1] - vl[0]) < 0.05, 'the loop jumps');
  assert.ok(rms(vl) > 0.003 && rms(vl) < 0.05, 'the record is ' + rms(vl));
});

test('the bass guitars: in tune, clean, and they ring (not just a pluck)', () => {
  const b = renderBasses(SR);
  for (const [name, notes] of Object.entries(b)) {
    assert.equal(notes.length, Math.floor((BASS_NOTES.to - BASS_NOTES.from) / BASS_NOTES.every) + 1, name);
    notes.forEach((n) => assert.ok(n.take.every(Number.isFinite) && peak(n.take) <= 0.61, name + ' ' + n.midi));
    const x = Float64Array.from(notes.find((n) => n.midi === 43).take), k = 1 - Math.exp(-2 * Math.PI * 200 / SR);   // G2, 98 Hz
    for (let p = 0; p < 4; p++) for (let i = 1; i < x.length; i++) x[i] = x[i - 1] + k * (x[i] - x[i - 1]);
    let z = 0;
    for (let i = SR * 0.3 + 1; i < SR * 1.3; i++) if ((x[i] > 0) !== (x[i - 1] > 0)) z++;
    assert.ok(Math.abs(z / 2 - 98) < 1.5, name + ' G2 at ' + z / 2);
    const g2 = notes.find((n) => n.midi === 43).take;
    assert.ok(rms(g2, SR * 0.5, SR * 0.7) > rms(g2, 0, SR * 0.1) * 0.12, name + ' dies away too fast');
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, GROUPS } from '../src/presets.js';
import { METERS, KIT_IDS, KITS } from '../src/sequencer.js';
import { FILLS } from '../src/fills.js';
import { compileBar, unknownInstruments, GRID_CHARS, readChords } from '../src/beats.js';
import { fillFor } from '../src/sequencer.js';
import { seeded } from './helpers.js';

test('every library beat is well formed', () => {
  const files = new Set();
  for (const p of PRESETS) {
    assert.ok(METERS[p.meter], `${p.file}: unknown meter`);
    assert.ok(p.bpm >= 40 && p.bpm <= 300, `${p.file}: tempo`);
    assert.ok(!files.has(p.file), `${p.file}: duplicate`);
    files.add(p.file);
    assert.deepEqual(unknownInstruments(p), [], `${p.file}: instruments the kit doesn't have`);
    const steps = METERS[p.meter].steps;
    for (const [id, tr] of Object.entries(p.tracks)) {
      for (const g of tr.grids) {
        assert.match(g, GRID_CHARS, `${p.file}: ${id} has a character it can't play`);
        if (!tr.loop) assert.equal(g.length, steps, `${p.file}: ${id} is ${g.length} steps, not ${steps}`);
      }
    }
    if (p.bass) for (const l of p.bass.lines) {
      assert.equal(l.length, steps, `${p.file}: bass line length`);
      assert.match(l, /^[a-gA-G.][a-gA-G.-]*$/, `${p.file}: bass line (it can't start on a hold)`);
    }
    for (const k of p.fills || []) assert.ok(FILLS[k], `${p.file}: unknown fill ${k}`);
    if (p.kit) assert.ok(KITS[p.kit], `${p.file}: unknown kit ${p.kit}`);
    if (p.file !== 'untitled.mew') assert.ok(GROUPS.includes(p.group), `${p.file}: filed under ${p.group}`);
    if (p.keys) for (const l of p.keys.lines) {
      const c = readChords(l);
      assert.notEqual(typeof c, 'string', `${p.file}: ${c}`);
      assert.equal(c.total, steps, `${p.file}: the chords "${l}" don't fill the bar`);
    }
  }
});

test('every library beat plays sixteen bars cleanly, fills and all', () => {
  for (const p of PRESETS) {
    const rng = seeded(11), steps = METERS[p.meter].steps;
    for (let bar = 0; bar < 16; bar++) {
      for (const e of compileBar(p, bar, { fills: true, plan: fillFor(p, bar, rng), rng })) {
        assert.ok(e.at > -1 && e.at < steps, `${p.file}: ${e.kind} at ${e.at}`);
        assert.ok(Number.isFinite(e.pos) && Number.isFinite(e.ms) && Math.abs(e.ms) < 60, `${p.file}: timing`);
        assert.ok(e.v > 0 && e.v <= 1.2, `${p.file}: ${e.kind} velocity ${e.v}`);
        assert.ok(KIT_IDS.includes(e.kind) || ['bass', 'keys', 'swell', 'choke'].includes(e.kind), `${p.file}: ${e.kind}`);
      }
    }
  }
});

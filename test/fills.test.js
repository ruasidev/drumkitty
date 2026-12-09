import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planFill, FILLS } from '../src/fills.js';
import { METERS, KIT_IDS } from '../src/sequencer.js';
import { EXTRA } from '../src/beats.js';
import { seeded } from './helpers.js';

test('fills land on every fourth bar, bigger on the eighth, and fit inside the bar', () => {
  for (const meter of Object.keys(METERS)) {
    const steps = METERS[meter].steps, rng = seeded(3);
    for (let bar = 0; bar < 64; bar++) {
      const plan = planFill(bar, steps, null, rng);
      if (bar % 4 === 3) assert.ok(plan && !plan.small, `${meter} bar ${bar} should have a fill`);
      if (bar % 4 === 0 || bar % 4 === 2) assert.equal(plan, null, `${meter} bar ${bar} should be clear`);
      if (!plan) continue;
      assert.ok(plan.from >= 1 && plan.from < steps, `${meter} bar ${bar}: starts inside the bar`);
      for (const e of plan.ev) assert.ok(e[0] > -1 && e[0] < steps - plan.from, `${meter}: ${plan.kind} note at ${e[0]} is outside the fill`);
      if (bar % 8 === 7) assert.ok(steps - plan.from > steps / 2, `${meter} bar ${bar}: the eighth bar gets the big one`);
    }
  }
});

test('every kind of fill only plays instruments the kit has, at sane velocities', () => {
  const kit = new Set(KIT_IDS.concat(EXTRA));
  for (const [kind, make] of Object.entries(FILLS)) {
    for (const L of [4, 6, 8, 12, 22]) {
      const f = make(L, seeded(L));
      assert.ok(f.ev.length > 0, kind);
      for (const e of f.ev) { assert.ok(kit.has(e[1]), `${kind} plays ${e[1]}`); assert.ok(e[2] > 0 && e[2] <= 1, `${kind} velocity ${e[2]}`); }
    }
  }
});

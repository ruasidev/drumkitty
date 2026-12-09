// Fills. Every fourth bar ends in one, every eighth in a bigger one, and now and then the second bar of a phrase
// gets a little pickup. A beat names the kinds that suit it; each fill is made up fresh from its kind, so no two are
// quite the same. A fill is a list of [time, instrument, velocity], the time in sixteenths from where the fill starts
// (fractions are fine: triplets, flams, rolls). mute: 'all' stops the band for it; otherwise it only takes over the
// hands (HANDS), and the feet keep going.

export const HANDS = { snare: 1, clap: 1, rim: 1, tomHi: 1, tomMid: 1, tomLo: 1, hat: 1, open: 1, ride: 1, shaker: 1, bell: 1 };
const TOMS = ['tomHi', 'tomMid', 'tomLo'];
const ramp = (i, n, lo, hi) => lo + (hi - lo) * (n > 1 ? i / (n - 1) : 1);

export const FILLS = {
  // Down the kit in sixteenths: snare, then each tom in turn, the kick under the last
  toms(L) {
    const order = ['snare', ...TOMS], ev = [];
    for (let i = 0; i < L; i++) {
      const drum = order[Math.min(order.length - 1, Math.floor(i / L * order.length))];
      ev.push([i, drum, ramp(i, L, 0.7, 1)]);
      if (drum === 'tomLo' && i % 2 === 0) ev.push([i, 'kick', 0.9]);
    }
    return { ev };
  },
  // Sixteenth-note triplets round the toms: six notes to every four sixteenths
  sextuplet(L) {
    const order = ['snare', 'snare', 'tomHi', 'tomMid', 'tomLo', 'tomLo'], n = Math.floor(L * 1.5), ev = [];
    for (let i = 0; i < n; i++) ev.push([i * 2 / 3, order[Math.min(order.length - 1, Math.floor(i / n * order.length))], i % 3 === 0 ? 1 : 0.66]);
    ev.push([L - 1, 'kick', 1]);
    return { ev };
  },
  // Linear: one limb at a time, never two together, accents on the snare
  linear(L, rng) {
    const cells = [['snare', 'tomHi', 'kick'], ['snare', 'kick', 'tomLo', 'kick'], ['tomHi', 'snare', 'kick', 'tomLo', 'kick']];
    const cell = cells[Math.floor(rng() * cells.length)], ev = [];
    for (let i = 0; i < L; i++) { const d = cell[i % cell.length]; ev.push([i, d, d === 'snare' ? 1 : d === 'kick' ? 0.85 : 0.75]); }
    ev.push([L - 0.5, 'snare', 0.9]);
    return { ev };
  },
  // A snare roll that thickens as it swells: eighths, then sixteenths, then thirty-seconds
  crescendo(L) {
    const ev = [];
    for (let i = 0; i < L; i++) {
      const per = i < L * 0.4 ? (i % 2 ? 0 : 1) : i < L * 0.75 ? 1 : 2;
      for (let k = 0; k < per; k++) ev.push([i + k / per, 'snare', ramp(i, L, 0.25, 1)]);
      if (i % 4 === 0) ev.push([i, 'kick', 0.8]);
    }
    return { ev };
  },
  // Flams: each stroke with a soft grace note just before it, on the eighths
  flams(L) {
    const order = ['snare', 'tomHi', 'snare', 'tomMid', 'tomLo'], ev = [];
    for (let i = 0; i < L - 2; i += 2) {
      const d = order[(i / 2) % order.length];
      ev.push([i - 0.22, d, 0.32], [i, d, 1]);
      if (i % 4 === 2) ev.push([i + 1, 'kick', 0.8]);
    }
    ev.push([L - 2, 'tomLo', 0.9], [L - 2, 'kick', 0.9], [L - 1.22, 'snare', 0.3], [L - 1, 'snare', 1]);
    return { ev };
  },
  // Stop time: everyone hits together, the crash is choked, silence, then a snare pickup back in
  stop(L) {
    return { mute: 'all', ev: [[0, 'kick', 1], [0, 'crash', 0.9], [0, 'boom', 0.8], [1.5, 'choke', 1], [L - 2, 'snare', 0.5], [L - 1, 'snare', 0.8], [L - 0.5, 'snare', 1]] };
  },
  // The build before the drop: snare and kick doubling up under a rising swell
  buildup(L) {
    const ev = [[0, 'swell', 0.9]];
    for (let i = 0; i < L; i++) {
      const per = i < L / 3 ? (i % 2 ? 0 : 1) : i < L * 2 / 3 ? 1 : i < L - 2 ? 2 : 4;
      for (let k = 0; k < per; k++) ev.push([i + k / per, 'snare', ramp(i, L, 0.3, 1)]);
      if (i % 2 === 0) ev.push([i, 'kick', ramp(i, L, 0.5, 1)]);
    }
    return { ev, mute: 'all' };
  },
  // A gallop down the toms: one, rest, two-three
  gallop(L) {
    const ev = [];
    for (let i = 0; i < L; i += 4) {
      const d = TOMS[Math.min(2, Math.floor(i / L * 3))];
      ev.push([i, d, 1], [i, 'kick', 0.9]);
      if (i + 2 < L) ev.push([i + 2, d, 0.75]);
      if (i + 3 < L) ev.push([i + 3, d, 0.85]);
    }
    return { ev };
  },
  // Glitch: one sound stuttering faster and faster, like a CD skipping, then a clean stop
  glitch(L, rng) {
    const srcs = ['snare', 'clap', 'hat', 'rim', 'scratch'], src = srcs[Math.floor(rng() * srcs.length)], ev = [];
    let t = 0, gap = 2, k = 0;
    while (t < L - 1) { ev.push([t, src, k % 2 ? 0.6 : 1]); t += gap; k++; if (k % 2 === 0) gap = Math.max(0.125, gap / 2); }
    ev.push([L - 1, 'kick', 1], [L - 1, 'snare', 1]);
    return { ev, mute: 'all' };
  },
  // Double kick under an avalanche down the toms
  avalanche(L) {
    const ev = [];
    for (let i = 0; i < L; i++) ev.push([i, 'kick', 0.85], [i + 0.5, 'kick', 0.7], [i, TOMS[Math.floor(i / L * 3)], 1]);
    return { ev, mute: 'all' };
  },
  // Jazz: triplets traded between snare and kick "bombs", a crash on the last one
  jazz(L) {
    const ev = [];
    for (let i = 0, k = 0; i < L - 1; i += 4 / 3, k++) ev.push([i, k % 3 === 2 ? 'kick' : 'snare', k % 3 === 2 ? 0.9 : 0.5 + 0.1 * (k % 3)]);
    ev.push([L - 1, 'crash', 0.6], [L - 1, 'kick', 1]);
    return { ev };
  },
  // Trap: hat rolls in twos, threes and fours, swelling, then the clap
  rolls(L, rng) {
    const ev = [];
    for (let i = 0; i < L - 1; i++) { const per = 2 + Math.floor(rng() * 3); for (let k = 0; k < per; k++) ev.push([i + k / per, 'hat', ramp(k, per, 0.5, 0.95)]); }
    ev.push([L - 1, 'clap', 1], [L - 1, 'snare', 0.8]);
    return { ev };
  },
  // The DJ gets a turn: scratches over the kick, an airhorn to land on
  dj(L) {
    const ev = [];
    for (let i = 0; i < L - 2; i += 2) ev.push([i, 'scratch', i % 4 ? 0.7 : 1], [i, 'kick', 0.8]);
    ev.push([L - 2, 'horn', 1], [L - 1, 'horn', 0.9]);
    return { ev, mute: 'all' };
  },
  // Soft, for the quiet ones: a couple of toms and a ghosted pickup
  soft(L) {
    return { ev: [[L - 4, 'tomHi', 0.5], [L - 3, 'tomLo', 0.45], [L - 2, 'snare', 0.3], [L - 1.5, 'snare', 0.35], [L - 1, 'snare', 0.55]] };
  }
};
export const DEFAULT_FILLS = ['toms', 'sextuplet', 'linear', 'flams', 'crescendo', 'stop'];
const PICKUPS = [[[1, 'snare', 0.45], [2, 'snare', 0.7]], [[0.78, 'tomHi', 0.3], [1, 'tomHi', 0.8], [2, 'tomLo', 0.9]],
  [[1, 'kick', 0.7], [1.5, 'snare', 0.4], [2, 'snare', 0.8]]];

// The fill for a bar of `steps` sixteenths: { from, ev, mute, small, kind }, or null if this bar has none
export function planFill(bar, steps, kinds, rng = Math.random) {
  const pick = (a) => a[Math.floor(rng() * a.length)];
  let L = 0, plan = null, kind = null;
  if (bar % 8 === 7) L = Math.min(steps - 2, Math.round(steps * 0.75));
  else if (bar % 4 === 3) L = pick([Math.round(steps * 0.375), Math.round(steps / 2)]);
  if (L) {
    kind = pick(kinds && kinds.length ? kinds : DEFAULT_FILLS);
    plan = FILLS[kind](L, rng);
  } else if (bar % 4 === 1 && rng() < 0.35) {
    L = 3;
    plan = { ev: pick(PICKUPS).slice(), small: true };
    kind = 'pickup';
  }
  if (!plan) return null;
  plan.from = steps - L;
  plan.kind = kind;
  plan.ev.sort((a, b) => a[0] - b[0]);
  return plan;
}

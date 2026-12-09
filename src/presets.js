// The beat library: what was on everyone's hard drive in 2003, give or take. Written in the beat language (see the
// top of beats.js): mostly grids, with lists for bar-to-bar variations, loops for polymeters, nudges for feel,
// events for anything off the grid, and each() for anything worked out bar by bar. All patterns are written for
// this app; none are copied from records.
import { beat, euclid } from './beats.js';

// Random helpers for the beats that improvise
const chance = (rng, p) => rng() < p;
const pickOf = (rng, a) => a[Math.floor(rng() * a.length)];

export const PRESETS = [
  beat('boom_bap_FINAL.mew', {
    name: 'Boom Bap (Final)', bpm: 90, swing: 0.18, fills: ['linear', 'flams', 'stop', 'dj'],
    tracks: {
      kick: ['x...|...x|..x.|....', 'x...|...x|..x.|.x..'],
      snare: { grid: '....|x...|....|x..g', nudge: 8 },
      hat: ['x.o.|x.o.|x.o.|x.o.', 'x.o.|x.o.|x.o.|x.oo'],
      open: '....|....|....|..o.'
    },
    // The DJ scratches over the end of every other bar
    each: (bar) => (bar % 2 ? [[13, 'scratch', 0.9]] : []),
    bass: { notes: ['c...|...c|..e.|....', 'c...|...c|..g.|.f..'] }
  }),
  beat('four_on_the_floor_(club_mix).mew', {
    name: 'Four on the Floor (Club Mix)', bpm: 126, fills: ['buildup', 'crescendo', 'stop'],
    tracks: {
      kick: 'x...|x...|x...|x...', clap: '....|x...|....|x...', hat: '.g.g|.g.g|.g.g|.g.g', open: '..x.|..x.|..x.|..x.',
      shaker: 'g?g?|g?g?|g?g?|g?g?'   // ? : the shaker player only sometimes bothers
    },
    bass: { notes: ['..a.|..a.|..a.|..g.', '..a.|..a.|..f.|..g.'] }
  }),
  beat('2step_garage_vibes.mew', {
    name: '2-Step Garage Vibes', bpm: 132, swing: 0.25, fills: ['linear', 'rolls', 'stop'],
    tracks: {
      kick: 'x...|...x|..x.|....', snare: '....|f...|....|f...', rim: '....|...o|....|...o',
      hat: 'g.x.|g.x.|g.x.|g.x.', shaker: '.g.g|.g.g|.g.g|.g.g'
    },
    bass: { notes: 'c-..|f-..|.c..|g-..' }
  }),
  beat('crunk_anthem_(real).mew', {
    name: 'Crunk Anthem (Real)', bpm: 76, fills: ['dj', 'stop', 'rolls'],
    tracks: {
      kick: 'x...|..x.|..x.|....', boom: 'x...|....|..x.|....', snare: '....|x...|....|x...', clap: '....|x...|....|x...',
      hat: ['x.x.|x.x.|x.x.|xrx.', 'x.x.|x.x.|xtx.|xRx.']
    },
    // BWAA BWAA at the end of every second bar
    each: (bar) => (bar % 2 ? [[12, 'horn', 1], [14, 'horn', 0.9]] : []),
    bass: { notes: 'c---|--c-|..c-|....', type: '808' }
  }),
  beat('nu_metal_angst.mew', {
    name: 'Nu-Metal Angst', bpm: 100, fills: ['toms', 'avalanche', 'dj'],
    tracks: {
      kick: ['x.x.|..x.|xx..|x...', 'x.x.|..x.|xx.x|x.xx'], snare: '....|x...|....|x...', ride: 'x.x.|x.x.|x.x.|x.x.',
      crash: 'x...|....|....|....', scratch: '....|....|...x|....'
    },
    bass: { notes: ['c.c.|..c.|cc..|c...', 'c.c.|..c.|cc.c|c.cc'] }
  }),
  beat('eurodance_banger_2001.mew', {
    name: 'Eurodance Banger 2001', bpm: 140, fills: ['buildup', 'crescendo', 'toms'],
    tracks: { kick: 'x...|x...|x...|x...', open: '..x.|..x.|..x.|..x.', clap: '....|x...|....|x...', hat: '.g.g|.g.g|.g.g|.g.g' },
    bass: { notes: ['a.A.|a.A.|f.F.|g.G.', 'a.A.|a.A.|c.C.|g.G.'] }
  }),
  beat('dnb_ruff.mew', {
    name: 'Drum & Bass (Ruff)', bpm: 174, fills: ['linear', 'buildup', 'glitch'],
    tracks: {
      kick: ['x...|....|..x.|....', 'x...|....|..x.|..x.'], snare: '....|x..3|....|x..3', hat: '..o.|..o.|..o.|..o.', shaker: 'gogo|gogo|gogo|gogo'
    },
    bass: { notes: 'a---|----|--c-|e---', wobble: 1.5 }
  }),
  beat('big_beat_breaks.mew', {
    name: 'Big Beat Breaks', bpm: 110, fills: ['toms', 'glitch', 'dj'],
    tracks: {
      kick: 'x.x.|....|..x.|.x..', snare: '....|x..g|.g..|x...', hat: 'x.x.|x.x.|x.x.|x.x.', open: '....|....|....|..x.',
      bell: '....|x...|....|x...'
    },
    bass: { notes: 'e...|..e.|g...|..a.' }
  }),
  beat('reggaeton_dembow.mew', {
    name: 'Dembow', bpm: 95, fills: ['toms', 'rolls'],
    tracks: { kick: 'x...|x...|x...|x...', snare: '...x|..x.|...x|..x.', hat: 'o.g.|o.g.|o.g.|o.g.' },
    bass: { notes: 'c...|c...|g...|g...', type: '808' }
  }),
  beat('bossa_for_pigeons.mew', {
    name: 'Bossa for Pigeons', bpm: 140, fills: ['soft'], crash: false,
    tracks: { rim: 'x..x|..x.|..x.|.x..', kick: 'x..x|x..x|x..x|x..x', shaker: 'xgog|xgog|xgog|xgog' },
    bass: { notes: 'c...|..g.|c...|..g.' }
  }),
  beat('jazz_lounge_(smooth).mew', {
    name: 'Jazz Lounge (Smooth)', bpm: 150, swing8: 0.67, fills: ['jazz'], crash: false,
    tracks: { ride: 'x...|x.x.|x...|x.x.', hat: '....|x...|....|x...', kick: '2...|....|2...|....' },
    // The left hand comps: a few soft snare hits on the off-beats, different every bar
    each: (bar, rng) => [2, 6, 10, 14, 15].filter(() => chance(rng, 0.3)).map((at) => [at, 'snare', 0.25 + rng() * 0.3]),
    bass: { notes: ['c...|e...|g...|a...', 'd...|f...|a...|b...'] }
  }),
  beat('blast_beat_DO_NOT_PLAY.mew', {
    name: 'Blast Beat (Do Not Play)', bpm: 220, fills: ['avalanche'], crash: false,
    tracks: { kick: 'x.x.|x.x.|x.x.|x.x.', snare: '.x.x|.x.x|.x.x|.x.x', crash: 'x...|x...|x...|x...' },
    bass: { notes: 'e.e.|e.e.|f.f.|e.e.' }
  }),
  beat('trap_(from_the_future).mew', {
    name: 'Trap (From the Future)', bpm: 140, fills: ['rolls', 'buildup', 'stop'],
    tracks: { kick: 'x...|...x|..x.|....', clap: '....|....|x...|....', hat: 'x.x.|x.x.|x.x.|x.x.', open: '....|....|....|..x.' },
    // A hat roll somewhere different every bar: two, three or four hits squeezed into one sixteenth
    each: (bar, rng) => {
      const at = pickOf(rng, [6, 10, 12, 14]), n = pickOf(rng, [2, 3, 4]);
      return Array.from({ length: n }, (_, i) => [at + 1 + i / n, 'hat', 0.55 + 0.4 * i / n]);
    },
    bass: { notes: 'c---|---c|-...|g--.', type: '808', glide: true }
  }),
  beat('lofi_(from_the_future).mew', {
    name: 'Lofi (From the Future)', bpm: 82, swing: 0.2, fills: ['soft', 'stop'], crash: false,
    tracks: {
      kick: { grid: 'x...|..o.|..o.|....', nudge: -4 },   // the kick a hair early...
      snare: { grid: '....|x...|....|x..g', nudge: 18 },  // ...the snare and hats late: the lazy feel
      hat: { grid: 'o.go|.go.|o.go|.go.', nudge: 12, gain: 0.85 },
      rim: '....|....|....|.o..'
    },
    bass: { notes: ['f...|....|e...|....', 'd...|....|c...|....'] }
  }),
  beat('horse_gallop.mew', {
    name: 'Horse Gallop', bpm: 150, fills: ['gallop', 'toms', 'avalanche'],
    tracks: { kick: 'x.xx|x.xx|x.xx|x.xx', snare: '....|x...|....|x...', bell: 'x...|x...|x...|x...', crash: 'x...|....|x...|....' },
    bass: { notes: 'e.ee|e.ee|g.gg|a.aa' }
  }),
  beat('three_over_four.mew', {
    name: 'Three Over Four', bpm: 118, fills: ['sextuplet', 'linear'],
    tracks: {
      kick: 'x...|x...|x...|x...', snare: '....|g...|....|g...', shaker: 'gggg|gggg|gggg|gggg',
      bell: { grid: 'x..', loop: true },     // three steps long, against a bar of sixteen: it comes round differently every bar
      rim: { grid: 'x....', loop: true, gain: 0.7 }  // and five, for good measure
    },
    bass: { notes: 'c...|...c|..c.|.g..' }
  }),
  beat('quintuplet_party.mew', {
    name: 'Quintuplet Party', bpm: 100, fills: ['sextuplet', 'toms'],
    tracks: { kick: 'x...|....|x.x.|....', snare: '....|x...|....|x...', hat: 'x.o.|x.o.|x.o.|x.o.' },
    // Five toms spread evenly over the last half of the bar: off the grid, so written as events
    events: [0, 1, 2, 3, 4].map((k) => [8 + k * 8 / 5, ['tomHi', 'tomHi', 'tomMid', 'tomMid', 'tomLo'][k], 0.6 + k * 0.08]),
    bass: { notes: 'e...|....|e.g.|....' }
  }),
  beat('euclid_garden.mew', {
    name: 'Euclid\'s Garden', bpm: 124, fills: ['glitch', 'toms'],
    tracks: {
      kick: euclid(5, 16), rim: euclid(7, 16, 2), hat: euclid(11, 16, 0, 'g'), snare: euclid(2, 16, 4),
      bell: { grid: euclid(3, 7), loop: true }
    },
    bass: { notes: 'a..a|..c.|.a..|e.g.' }
  }),
  beat('waltz_for_the_moth.mew', {
    name: 'Waltz for the Moth', bpm: 120, meter: '3/4', fills: ['soft', 'flams'], crash: false,
    tracks: { kick: 'x...|....|....', hat: '....|o...|o...', snare: '....|..g.|..g.', ride: 'x...|x...|x..o' },
    bass: { notes: ['c...|g...|g...', 'f...|a...|a...'] }
  }),
  beat('balkan_7_8.mew', {
    name: 'Balkan 7/8', bpm: 170, meter: '7/8', fills: ['toms', 'linear'],
    tracks: { tomLo: 'x...|x...|......', rim: '..x.|..x.|x.f.x.', clap: '....|....|....x.', kick: 'x...|....|x.....', shaker: 'gogo|gogo|gogogo' },
    bass: { notes: 'd...|....|a.....' }
  }),
  beat('odd_five.mew', {
    name: 'Odd Five', bpm: 168, meter: '5/4', swing8: 0.6, fills: ['jazz', 'flams'], crash: false,
    tracks: { ride: 'x...|x.x.|x...|x.x.|x...', kick: 'x...|....|....|x...|....', snare: '....|..g.|x...|....|..x.', hat: '....|x...|....|x...|....' },
    bass: { notes: 'e...|....|b...|e...|b...' }
  }),
  beat('7.5_banana.mew', {
    name: '7½/Banana (Nobody Likes It)', bpm: 140, meter: '15/8', fills: ['toms', 'sextuplet', 'stop'],
    tracks: {
      kick: 'x.......|x.....o.|x.......|x.o...', snare: '....x...|....x...|....x...|....x.',
      hat: 'x.o.o.o.|x.o.o.o.|x.o.o.o.|x.o.o.', open: '........|........|......o.|......'
    },
    bass: { notes: 'e.e.e.e.|e.e.g.g.|a.a.a.a.|b.b.b.' }
  }),
  beat('untitled.mew', { name: 'Untitled', bpm: 120, tracks: {} })
];

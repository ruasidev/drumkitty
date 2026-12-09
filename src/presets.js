// The beat library: what was on everyone's hard drive in 2003, give or take. Written in the beat language (see the
// top of beats.js): mostly grids, with lists for bar-to-bar variations, loops for polymeters, nudges for feel,
// events for anything off the grid, each() for anything worked out bar by bar, chords for the keys, and the kit that
// suits it, and a group to file it under in My Beats (GROUPS, in order). All patterns and progressions are written
// for this app; none are copied from records.
import { beat, euclid, chance, pickOf } from './beats.js';

export const GROUPS = ['Lo-Fi & Chill', 'Hip-Hop', 'Breakbeats', 'Jungle & DnB', 'Electronic', 'Jazz & World', 'Rock & Big Drums', 'Odd & Silly'];

export const PRESETS = [
  beat('boom_bap_FINAL.mew', {
    group: 'Hip-Hop', name: 'Boom Bap (Final)', bpm: 90, kit: 'dusty', swing: 0.18, fills: ['linear', 'flams', 'stop', 'dj'],
    tracks: {
      kick: ['x...|...x|..x.|....', 'x...|...x|..x.|.x..'],
      snare: { grid: '....|x...|....|x..g', nudge: 8 },
      hat: ['x.o.|x.o.|x.o.|x.o.', 'x.o.|x.o.|x.o.|x.oo'],
      open: '....|....|....|..o.'
    },
    // The DJ scratches over the end of every other bar
    each: (bar) => (bar % 2 ? [[13, 'scratch', 0.9]] : []),
    bass: { notes: ['c--.|...c|-.e-|-...', 'c--.|...c|-.g-|.f-.'], type: 'finger' }
  }),
  beat('four_on_the_floor_(club_mix).mew', {
    group: 'Electronic', name: 'Four on the Floor (Club Mix)', bpm: 126, kit: 'electro', fills: ['buildup', 'crescendo', 'stop'],
    tracks: {
      kick: 'x...|x...|x...|x...', clap: '....|x...|....|x...', hat: '.g.g|.g.g|.g.g|.g.g', open: '..x.|..x.|..x.|..x.',
      shaker: 'g?g?|g?g?|g?g?|g?g?'   // ? : the shaker player only sometimes bothers
    },
    bass: { notes: ['..a.|..a.|..a.|..g.', '..a.|..a.|..f.|..g.'] }
  }),
  beat('2step_garage_vibes.mew', {
    group: 'Electronic', name: '2-Step Garage Vibes', bpm: 132, kit: 'electro', swing: 0.25, fills: ['linear', 'rolls', 'stop'],
    tracks: {
      kick: 'x...|...x|..x.|....', snare: '....|f...|....|f...', rim: '....|...o|....|...o',
      hat: 'g.x.|g.x.|g.x.|g.x.', shaker: '.g.g|.g.g|.g.g|.g.g'
    },
    bass: { notes: 'c-..|f-..|.c..|g-..' }
  }),
  beat('crunk_anthem_(real).mew', {
    group: 'Hip-Hop', name: 'Crunk Anthem (Real)', bpm: 76, kit: 'electro', fills: ['dj', 'stop', 'rolls'],
    tracks: {
      kick: 'x...|..x.|..x.|....', boom: 'x...|....|..x.|....', snare: '....|x...|....|x...', clap: '....|x...|....|x...',
      hat: ['x.x.|x.x.|x.x.|xrx.', 'x.x.|x.x.|xtx.|xRx.']
    },
    // BWAA BWAA at the end of every second bar
    each: (bar) => (bar % 2 ? [[12, 'horn', 1], [14, 'horn', 0.9]] : []),
    bass: { notes: 'c---|--c-|..c-|....', type: '808' }
  }),
  beat('nu_metal_angst.mew', {
    group: 'Rock & Big Drums', name: 'Nu-Metal Angst', bpm: 100, kit: 'arena', fills: ['toms', 'avalanche', 'dj'],
    tracks: {
      kick: ['x.x.|..x.|xx..|x...', 'x.x.|..x.|xx.x|x.xx'], snare: '....|x...|....|x...', ride: 'x.x.|x.x.|x.x.|x.x.',
      crash: 'x...|....|....|....', scratch: '....|....|...x|....'
    },
    bass: { notes: ['c.c-|-.c.|cc-.|c--.', 'c.c-|-.c.|cc.c|c.cc'], type: 'finger' }
  }),
  beat('eurodance_banger_2001.mew', {
    group: 'Electronic', name: 'Eurodance Banger 2001', bpm: 140, kit: 'electro', fills: ['buildup', 'crescendo', 'toms'],
    tracks: { kick: 'x...|x...|x...|x...', open: '..x.|..x.|..x.|..x.', clap: '....|x...|....|x...', hat: '.g.g|.g.g|.g.g|.g.g' },
    bass: { notes: ['a.A.|a.A.|f.F.|g.G.', 'a.A.|a.A.|c.C.|g.G.'] }
  }),
  beat('dnb_ruff.mew', {
    group: 'Jungle & DnB', name: 'Drum & Bass (Ruff)', bpm: 174, kit: 'dusty', fills: ['linear', 'buildup', 'glitch'],
    tracks: {
      kick: ['x...|....|..x.|....', 'x...|....|..x.|..x.'], snare: '....|x..3|....|x..3', hat: '..o.|..o.|..o.|..o.', shaker: 'gogo|gogo|gogo|gogo'
    },
    bass: { notes: 'a---|----|--c-|e---', wobble: 1.5, type: 'reese' }
  }),
  beat('big_beat_breaks.mew', {
    group: 'Breakbeats', name: 'Big Beat Breaks', bpm: 110, kit: 'dusty', fills: ['toms', 'glitch', 'dj'],
    tracks: {
      kick: 'x.x.|....|..x.|.x..', snare: '....|x..g|.g..|x...', hat: 'x.x.|x.x.|x.x.|x.x.', open: '....|....|....|..x.',
      bell: '....|x...|....|x...'
    },
    bass: { notes: 'e--.|..e.|g--.|..a.', type: 'finger' }
  }),
  beat('reggaeton_dembow.mew', {
    group: 'Electronic', name: 'Dembow', bpm: 95, kit: 'electro', fills: ['toms', 'rolls'],
    tracks: { kick: 'x...|x...|x...|x...', snare: '...x|..x.|...x|..x.', hat: 'o.g.|o.g.|o.g.|o.g.' },
    bass: { notes: 'c...|c...|g...|g...', type: '808' }
  }),
  beat('bossa_for_pigeons.mew', {
    group: 'Jazz & World', name: 'Bossa for Pigeons', bpm: 140, kit: 'jazz', fills: ['soft'], crash: false,
    tracks: { rim: 'x..x|..x.|..x.|.x..', kick: 'x..x|x..x|x..x|x..x', shaker: 'xgog|xgog|xgog|xgog' },
    // The guitar's part, on the keys: short chords, pushed
    keys: { chords: ['Cmaj9:3 .:3 Cmaj9:2 .:2 Cmaj9:3 .:3', 'Dm9:3 .:3 Dm9:2 .:2 G13:3 .:3'], strum: 0.6 },
    bass: { notes: ['c---|-.g.|c---|-.g.', 'd---|-.a.|g---|-.d.'], type: 'upright' }
  }),
  beat('jazz_lounge_(smooth).mew', {
    group: 'Jazz & World', name: 'Jazz Lounge (Smooth)', bpm: 150, kit: 'jazz', swing8: 0.67, fills: ['jazz'], crash: false,
    tracks: { ride: 'x...|x.x.|x...|x.x.', hat: '....|x...|....|x...', kick: '2...|....|2...|....' },
    // The left hand comps: a few soft snare hits on the off-beats, different every bar
    each: (bar, rng) => [2, 6, 10, 14, 15].filter(() => chance(rng, 0.3)).map((at) => [at, 'snare', 0.25 + rng() * 0.3]),
    // The piano comps the old way: on the one, and on the and of two
    keys: { chords: ['C69:3 .:3 C69:2 .:8', 'Dm9:3 .:3 G13:2 .:8'], strum: 0.5 },
    bass: { notes: ['c--.|e--.|g--.|a--.', 'd--.|f--.|a--.|b--.'], type: 'upright' }
  }),
  beat('blast_beat_DO_NOT_PLAY.mew', {
    group: 'Rock & Big Drums', name: 'Blast Beat (Do Not Play)', bpm: 220, fills: ['avalanche'], crash: false,
    tracks: { kick: 'x.x.|x.x.|x.x.|x.x.', snare: '.x.x|.x.x|.x.x|.x.x', crash: 'x...|x...|x...|x...' },
    bass: { notes: 'e.e.|e.e.|f.f.|e.e.' }
  }),
  beat('trap_(from_the_future).mew', {
    group: 'Hip-Hop', name: 'Trap (From the Future)', bpm: 140, kit: 'electro', fills: ['rolls', 'buildup', 'stop'],
    tracks: { kick: 'x...|...x|..x.|....', clap: '....|....|x...|....', hat: 'x.x.|x.x.|x.x.|x.x.', open: '....|....|....|..x.' },
    // A hat roll somewhere different every bar: two, three or four hits squeezed into one sixteenth
    each: (bar, rng) => {
      const at = pickOf(rng, [6, 10, 12, 14]), n = pickOf(rng, [2, 3, 4]);
      return Array.from({ length: n }, (_, i) => [at + 1 + i / n, 'hat', 0.55 + 0.4 * i / n]);
    },
    bass: { notes: 'c---|---c|-...|g--.', type: '808', glide: true }
  }),
  beat('lofi_(from_the_future).mew', {
    group: 'Lo-Fi & Chill', name: 'Lofi (From the Future)', bpm: 82, swing: 0.2, fills: ['soft', 'stop'], crash: false, kit: 'dusty',
    tracks: {
      kick: { grid: 'x...|..o.|..o.|....', nudge: -4 },   // the kick a hair early...
      snare: { grid: '....|x...|....|x..g', nudge: 18 },  // ...the snare and hats late: the lazy feel
      hat: { grid: 'o.go|.go.|o.go|.go.', nudge: 12, gain: 0.85 },
      rim: '....|....|....|.o..'
    },
    keys: { chords: ['Fmaj9:8 Em9:8', 'Dm9:8 Cmaj9:8'], strum: 1.3 },
    bass: { notes: ['f---|---.|e---|---.', 'd---|---.|c---|---.'], type: 'sub' }
  }),
  beat('horse_gallop.mew', {
    group: 'Rock & Big Drums', name: 'Horse Gallop', bpm: 150, kit: 'arena', fills: ['gallop', 'toms', 'avalanche'],
    tracks: { kick: 'x.xx|x.xx|x.xx|x.xx', snare: '....|x...|....|x...', bell: 'x...|x...|x...|x...', crash: 'x...|....|x...|....' },
    bass: { notes: 'e.ee|e.ee|g.gg|a.aa', type: 'finger' }
  }),
  beat('three_over_four.mew', {
    group: 'Odd & Silly', name: 'Three Over Four', bpm: 118, fills: ['sextuplet', 'linear'],
    tracks: {
      kick: 'x...|x...|x...|x...', snare: '....|g...|....|g...', shaker: 'gggg|gggg|gggg|gggg',
      bell: { grid: 'x..', loop: true },     // three steps long, against a bar of sixteen: it comes round differently every bar
      rim: { grid: 'x....', loop: true, gain: 0.7 }  // and five, for good measure
    },
    bass: { notes: 'c...|...c|..c.|.g..' }
  }),
  beat('quintuplet_party.mew', {
    group: 'Odd & Silly', name: 'Quintuplet Party', bpm: 100, fills: ['sextuplet', 'toms'],
    tracks: { kick: 'x...|....|x.x.|....', snare: '....|x...|....|x...', hat: 'x.o.|x.o.|x.o.|x.o.' },
    // Five toms spread evenly over the last half of the bar: off the grid, so written as events
    events: [0, 1, 2, 3, 4].map((k) => [8 + k * 8 / 5, ['tomHi', 'tomHi', 'tomMid', 'tomMid', 'tomLo'][k], 0.6 + k * 0.08]),
    bass: { notes: 'e...|....|e.g.|....' }
  }),
  beat('euclid_garden.mew', {
    group: 'Electronic', name: 'Euclid\'s Garden', bpm: 124, kit: 'electro', fills: ['glitch', 'toms'],
    tracks: {
      kick: euclid(5, 16), rim: euclid(7, 16, 2), hat: euclid(11, 16, 0, 'g'), snare: euclid(2, 16, 4),
      bell: { grid: euclid(3, 7), loop: true }
    },
    bass: { notes: 'a..a|..c.|.a..|e.g.' }
  }),
  beat('waltz_for_the_moth.mew', {
    group: 'Jazz & World', name: 'Waltz for the Moth', bpm: 120, meter: '3/4', kit: 'jazz', fills: ['soft', 'flams'], crash: false,
    tracks: { kick: 'x...|....|....', hat: '....|o...|o...', snare: '....|..g.|..g.', ride: 'x...|x...|x..o' },
    keys: { chords: ['.:4 Cmaj7:4 Cmaj7:4', '.:4 Fmaj7:4 Fmaj7:4'], strum: 1 },
    bass: { notes: ['c--.|g--.|g--.', 'f--.|a--.|a--.'], type: 'upright' }
  }),
  beat('balkan_7_8.mew', {
    group: 'Jazz & World', name: 'Balkan 7/8', bpm: 170, meter: '7/8', fills: ['toms', 'linear'],
    tracks: { tomLo: 'x...|x...|......', rim: '..x.|..x.|x.f.x.', clap: '....|....|....x.', kick: 'x...|....|x.....', shaker: 'gogo|gogo|gogogo' },
    bass: { notes: 'd...|....|a.....' }
  }),
  beat('odd_five.mew', {
    group: 'Jazz & World', name: 'Odd Five', bpm: 168, meter: '5/4', kit: 'jazz', swing8: 0.6, fills: ['jazz', 'flams'], crash: false,
    tracks: { ride: 'x...|x.x.|x...|x.x.|x...', kick: 'x...|....|....|x...|....', snare: '....|..g.|x...|....|..x.', hat: '....|x...|....|x...|....' },
    bass: { notes: 'e---|---.|b--.|e--.|b--.', type: 'upright' }
  }),
  beat('7.5_banana.mew', {
    group: 'Odd & Silly', name: '7½/Banana (Nobody Likes It)', bpm: 140, meter: '15/8', fills: ['toms', 'sextuplet', 'stop'],
    tracks: {
      kick: 'x.......|x.....o.|x.......|x.o...', snare: '....x...|....x...|....x...|....x.',
      hat: 'x.o.o.o.|x.o.o.o.|x.o.o.o.|x.o.o.', open: '........|........|......o.|......'
    },
    bass: { notes: 'e.e.e.e.|e.e.g.g.|a.a.a.a.|b.b.b.' }
  }),
  beat('beats_2_study_2.mew', {
    group: 'Lo-Fi & Chill', name: 'Beats 2 Study 2', bpm: 76, swing: 0.22, kit: 'dusty', fills: ['soft', 'stop'], crash: false,
    tracks: {
      kick: { grid: ['x...|....|..x.|..x.', 'x...|...x|..x.|....'], nudge: -3 },
      snare: { grid: '....|x...|....|x...', nudge: 14 },
      hat: { grid: 'o.g.|o.go|o.g.|o.gg', nudge: 9, gain: 0.8 },
      rim: '....|....|....|...g',
      shaker: { grid: '..g.|..g.|..g.|..g.', gain: 0.6 }
    },
    // ii, V, I, and a minor chord that leans back round to the start
    keys: { chords: ['Dm9:16', 'G13:16', 'Cmaj9:16', 'Am9:8 A7b9:8'], strum: 1.4 },
    bass: { notes: ['d---|----|-.d-|---.', 'g---|----|-.g-|---.', 'c---|----|-.c-|---.', 'a---|---.|a---|---.'], type: 'upright' }
  }),
  beat('rainy_window.mew', {
    group: 'Lo-Fi & Chill', name: 'Rainy Window', bpm: 70, swing: 0.18, kit: 'dusty', fills: ['soft', 'flams'], crash: false,
    tracks: {
      kick: 'x..x|....|..x.|....', snare: { grid: '....|x...|....|x..g', nudge: 16 },
      hat: { grid: 'x.xo|x.xo|x.xo|x.xo', gain: 0.7, nudge: 6 }, shaker: { grid: 'g', loop: true, gain: 0.35 }
    },
    keys: { chords: ['Fmaj9:16', 'Em7:8 A7b9:8', 'Dm9:16', 'G9sus4:8 G13:8'], strum: 1.5 },
    bass: { notes: ['f---|----|.f--|---.', 'e---|---.|a---|---.', 'd---|----|.d--|---.', 'g---|---.|g---|-.g.'], type: 'finger' }
  }),
  beat('neo_soul_sunday.mew', {
    group: 'Lo-Fi & Chill', name: 'Neo-Soul Sunday', bpm: 86, swing: 0.16, fills: ['flams', 'linear', 'soft'],
    tracks: {
      kick: 'x..x|..x.|..x.|....', snare: { grid: '....|x..g|.g..|x...', nudge: 10 },
      hat: { grid: 'xgog|xgog|xgog|xgog', nudge: 5, gain: 0.8 }, rim: '....|....|...g|....'
    },
    keys: { chords: ['Cmaj9:8 Am11:8', 'Dm9:8 G9sus4:4 G13:4'], strum: 1.2 },
    bass: { notes: ['c---|-.c.|a---|-.a.', 'd---|-.d.|g--.|g--.'], type: 'finger' }
  }),
  beat('breakin_on_cardboard.mew', {
    group: 'Hip-Hop', name: 'Breakin\' on Cardboard', bpm: 112, kit: 'electro', fills: ['toms', 'dj', 'stop'],
    tracks: {
      kick: 'x..x|..x.|..x.|.x..', clap: '....|x...|....|x...', hat: 'x.x.|x.x.|x.x.|x.x.', open: '..x.|....|..x.|....',
      bell: '..x.|..x.|....|x...', tomLo: '....|....|....|..x.', scratch: '....|....|....|.x..'
    },
    bass: { notes: 'c..c|..c.|..e.|.g..', type: '808' }
  }),
  beat('power_ballad_1987.mew', {
    group: 'Rock & Big Drums', name: 'Power Ballad (1987)', bpm: 72, kit: 'arena', fills: ['toms', 'avalanche'],
    tracks: {
      kick: 'x...|....|x.x.|....', snare: '....|x...|....|x...', hat: 'x.x.|x.x.|x.x.|x.x.',
      crash: ['x...|....|....|....', '................', '................', '................']
    },
    keys: { chords: ['Am:16', 'F:16', 'C:16', 'G:16'] },
    bass: { notes: ['a--.|....|a--.|....', 'f--.|....|f--.|....', 'c--.|....|c--.|....', 'g--.|....|g--.|....'], type: 'finger' }
  }),
  beat('8bit_boss_battle.mew', {
    group: 'Odd & Silly', name: '8-Bit Boss Battle', bpm: 168, kit: 'chip', fills: ['toms', 'glitch', 'rolls'],
    tracks: { kick: 'x...|..x.|x...|..x.', snare: '....|x...|....|x..x', hat: 'xoxo|xoxo|xoxo|xoxo', bell: '....|....|....|..x.' },
    bass: { notes: ['e.e.|E.e.|e.e.|D.d.', 'c.c.|C.c.|d.d.|D.d.'] }
  }),
  beat('kitty_cat_shuffle.mew', {
    group: 'Odd & Silly', name: 'Kitty Cat Shuffle', bpm: 96, swing: 0.3, kit: 'kitty', fills: ['toms', 'soft'],
    tracks: { kick: 'x...|..x.|x...|..x.', snare: '....|x...|....|x...', hat: 'x.x.|x.x.|x.x.|x.xx', shaker: '..g.|..g.|..g.|..g.' },
    // A meow on the and of four, a different cat every bar, and every fourth bar the big MEOW
    each: (bar) => [[14, ['tomHi', 'tomMid', 'tomLo'][bar % 3], 0.9]].concat(bar % 4 === 3 ? [[12, 'horn', 1]] : []),
    keys: { chords: ['Cmaj7:8 Am7:8', 'Dm7:8 G7:8'] },
    bass: { notes: ['c...|..c.|a...|..a.', 'd...|..d.|g...|..g.'] }
  }),
  beat('coffee_shop_rain.mew', {
    group: 'Lo-Fi & Chill', name: 'Coffee Shop Rain', bpm: 82, swing: 0.2, kit: 'dusty', fills: ['soft', 'flams'], crash: false,
    tracks: {
      kick: { grid: ['x..x|....|..x.|....', 'x..x|....|..x.|.x..'], nudge: -2 }, snare: { grid: '....|x...|....|x...', nudge: 12 },
      hat: { grid: 'x.og|x.og|x.og|x.oo', gain: 0.75, nudge: 6 }, shaker: { grid: '..g.|..g.|..g.|..g.', gain: 0.4 }
    },
    // Now and then a rim, somewhere near the end of the bar
    each: (bar, rng) => (chance(rng, 0.35) ? [[pickOf(rng, [7, 11, 15]), 'rim', 0.4]] : []),
    keys: { chords: ['Cmaj9:16', 'Bm7b5:8 E7b9:8', 'Am9:16', 'D9:8 G13:8'], strum: 1.4 },
    bass: { notes: ['c---|----|-.c-|---.', 'b---|---.|e---|---.', 'a---|----|-.a-|---.', 'd---|---.|g---|---.'], type: 'upright' }
  }),
  beat('late_night_drive.mew', {
    group: 'Lo-Fi & Chill', name: 'Late Night Drive', bpm: 88, swing: 0.15, kit: 'dusty', fills: ['soft', 'linear'], crash: false,
    tracks: {
      kick: ['x...|..x.|x...|....', 'x...|..x.|x..x|....'], snare: { grid: '....|x...|....|x...', nudge: 10 },
      hat: { grid: 'xgog|xgog|xgog|xgog', gain: 0.7, nudge: 5 }, open: '....|....|....|..o.'
    },
    keys: { chords: ['Fmaj7:16', 'Em7:16', 'Dm7:16', 'Cmaj7:8 G7sus4:8'], strum: 1.2 },
    bass: { notes: ['f---|----|-.f-|---.', 'e---|----|-.e-|---.', 'd---|----|-.d-|---.', 'c---|---.|g---|---.'], type: 'finger' }
  }),
  beat('sunday_morning_tape.mew', {
    group: 'Lo-Fi & Chill', name: 'Sunday Morning Tape', bpm: 74, meter: '3/4', swing: 0.15, kit: 'dusty', fills: ['soft'], crash: false,
    tracks: { kick: 'x...|....|..x.', snare: { grid: '....|....|x...', nudge: 12 }, hat: { grid: 'x.o.|x.o.|x.o.', gain: 0.7 } },
    keys: { chords: ['Fmaj9:12', 'Am7:12', 'Dm9:12', 'G9sus4:6 G13:6'], strum: 1.5 },
    bass: { notes: ['f---|----|---.', 'a---|----|---.', 'd---|----|---.', 'g---|----|---.'], type: 'upright' }
  }),
  beat('brushes_in_the_rain.mew', {
    group: 'Lo-Fi & Chill', name: 'Brushes in the Rain', bpm: 84, swing: 0.25, kit: 'jazz', fills: ['soft', 'jazz'], crash: false,
    tracks: {
      kick: { grid: 'x...|....|..x.|....', gain: 0.8 }, snare: { grid: 'g.g.|x.g.|g.g.|x.gg', nudge: 8 },
      ride: { grid: 'x...|x.xx|x...|x.xx', gain: 0.6 }, hat: '....|x...|....|x...'
    },
    keys: { chords: ['Dm9:8 G13:8', 'Cmaj9:8 A7#9:8', 'Dm9:8 G13:8', 'Em7:8 A7b9:8'], strum: 1.2 },
    bass: { notes: ['d---|---.|g---|---.', 'c---|---.|a---|---.', 'd---|---.|g---|---.', 'e---|---.|a---|---.'], type: 'upright' }
  }),
  beat('kitty_nap_(lofi).mew', {
    group: 'Lo-Fi & Chill', name: 'Kitty Nap (lo-fi)', bpm: 70, swing: 0.2, kit: 'kitty', fills: ['soft'], crash: false,
    tracks: {
      kick: 'x...|....|..x.|....', snare: { grid: '....|x...|....|x...', nudge: 10 }, hat: { grid: 'x.x.|x.x.|x.x.|x.x.', gain: 0.6 },
      boom: ['x...|....|....|....', '................']   // a purr every other bar
    },
    each: (bar) => (bar % 4 === 3 ? [[14, 'tomHi', 0.7]] : []),   // a sleepy little mew
    keys: { chords: ['Fmaj9:16', 'Em9:16', 'Dm9:16', 'Cmaj9:16'], strum: 1.5 },
    bass: { notes: ['f---|----|----|---.', 'e---|----|----|---.', 'd---|----|----|---.', 'c---|----|----|---.'], type: 'sub' }
  }),
  // ---- More lo-fi ----
  beat('moonlit_laundromat.mew', {
    group: 'Lo-Fi & Chill', name: 'Moonlit Laundromat', bpm: 80, swing: 0.24, kit: 'dusty', fills: ['soft', 'flams'], crash: false,
    tracks: {
      kick: { grid: ['x...|..x.|.x..|....', 'x...|..x.|.x..|..x.'], nudge: -3 }, snare: { grid: '....|x..g|....|x...', nudge: 15 },
      hat: { grid: 'o.gg|o.g.|o.gg|o.g.', gain: 0.7, nudge: 7 }
    },
    // The dryer door: an open hat on the last off-beat, every so often
    each: (bar, rng) => (chance(rng, 0.4) ? [[14, 'open', 0.45]] : []),
    keys: { chords: ['Am9:16', 'D9:16', 'Gmaj9:16', 'Cmaj9:16'], strum: 1.4 },
    bass: { notes: ['a---|----|-.a-|---.', 'd---|----|-.d-|---.', 'g---|----|-.g-|---.', 'c---|----|-.c-|.b-.'], type: 'finger' }
  }),
  beat('bedroom_tape_(side_b).mew', {
    group: 'Lo-Fi & Chill', name: 'Bedroom Tape (Side B)', bpm: 72, swing: 0.18, kit: 'dusty', fills: ['soft'], crash: false,
    tracks: {
      kick: { grid: 'x..x|....|..x.|....', nudge: -2 }, snare: { grid: '....|x...|....|x..g', nudge: 12 },
      hat: { grid: 'x.x.|x.x.|x.x.|x.xo', gain: 0.65, nudge: 8 }, rim: '....|....|.g..|....'
    },
    // The sad one: a major seventh, then the same root gone minor
    keys: { chords: ['Fmaj7:16', 'Fm6:16', 'Em7:16', 'A7b9:16'], strum: 1.5 },
    bass: { notes: ['f---|----|-.f-|---.', 'f---|----|-.f-|---.', 'e---|----|-.e-|---.', 'a---|---.|a---|-.e.'], type: 'sub' }
  }),
  beat('snow_day.mew', {
    group: 'Lo-Fi & Chill', name: 'Snow Day', bpm: 66, meter: '6/8', kit: 'dusty', fills: ['soft'], crash: false,
    tracks: { kick: 'x.....|....x.', snare: { grid: '......|x.....', nudge: 10 }, hat: { grid: 'x.o.o.|x.o.o.', gain: 0.6 }, shaker: { grid: '..g..g|..g..g', gain: 0.4 } },
    keys: { chords: ['Dm9:12', 'Bm7b5:6 E7b9:6', 'Am9:12', 'Fmaj9:6 E7#9:6'], strum: 1.5 },
    bass: { notes: ['d-----|-----.', 'b----.|e----.', 'a-----|-----.', 'f----.|e----.'], type: 'upright' }
  }),
  beat('liquid_dnb_sunrise.mew', {
    group: 'Jungle & DnB', name: 'Liquid DnB Sunrise', bpm: 174, fills: ['linear', 'buildup'],
    tracks: {
      kick: ['x...|....|..x.|....', 'x...|....|..x.|..x.'], snare: '....|x...|....|x...',
      hat: { grid: 'x.ox|x.ox|x.ox|x.ox', gain: 0.7 }, ride: { grid: 'x.x.|x.x.|x.x.|x.x.', gain: 0.35 }
    },
    keys: { chords: ['Fmaj9:16', 'Em9:16', 'Am9:16', 'Am9:8 G6:8'], strum: 1.3 },
    bass: { notes: ['f---|----|--f-|----', 'e---|----|--e-|----', 'a---|----|--a-|----', 'a---|----|g---|----'], type: 'sub' }
  }),
  beat('jungle_rain_(lofi).mew', {
    group: 'Jungle & DnB', name: 'Jungle Rain (lo-fi)', bpm: 168, swing: 0.08, kit: 'dusty', fills: ['glitch', 'linear', 'rolls'], crash: false,
    // The break, chopped four ways; the last one ends in a roll
    tracks: {
      kick: ['x.x.|....|..x.|....', 'x.x.|....|..xx|....', 'x...|..x.|..x.|....', 'x.x.|....|....|.x..'],
      snare: ['....|x..g|.g.x|..x.', '....|x..g|.g..|x..g', '..g.|x..g|.gx.|..x.', '....|x.gx|.g..|xrrx'],
      hat: { grid: 'x.o.|x.o.|x.o.|x.o.', gain: 0.55, nudge: 6 },
      ride: { grid: 'o...|o...|o...|o...', gain: 0.35 }
    },
    // A cymbal backwards into every eighth bar; otherwise, now and then, one more ghost snare somewhere
    each: (bar, rng) => (bar % 8 === 7 ? [[8, 'swell', 0.5]] : chance(rng, 0.3) ? [[pickOf(rng, [6.5, 10.5, 13.5]), 'snare', 0.28]] : []),
    // Two bars a chord, the last one pulling back round to the start
    keys: { chords: ['Fmaj9:16', 'Fmaj9:16', 'Em9:16', 'Em9:16', 'Dm9:16', 'Dm9:16', 'Cmaj9:16', 'E7#9:16'], strum: 1.4 },
    bass: { notes: ['f---|----|--.f|----', 'f---|----|c---|a---', 'e---|----|--.e|----', 'e---|----|g---|b---',
      'd---|----|--.d|----', 'd---|----|f---|a---', 'c---|----|--.c|----', 'e---|----|b---|E---'], type: 'sub' }
  }),
  // ---- Jungle and drum & bass ----
  beat('deep_water_(atmospheric).mew', {
    group: 'Jungle & DnB', name: 'Deep Water (atmospheric)', bpm: 170, fills: ['linear', 'rolls'], crash: false,
    tracks: {
      kick: ['x...|....|..x.|....', 'x...|....|..x.|..x.', 'x...|..x.|....|....', 'x...|....|..x.|.x..'],
      snare: ['....|x..g|....|x..g', '..g.|x...|.g..|x...', '....|x..g|..g.|x.g.', '....|x...|.g..|x.gr'],
      hat: { grid: 'x.o.|x.oo|x.o.|x.o.', gain: 0.5 }, ride: { grid: 'x...|x.o.|x...|x.o.', gain: 0.3 },
      shaker: { grid: '..g.|..g.|..g.|..g.', gain: 0.3 }
    },
    // A cymbal backwards into every eighth bar; otherwise now and then a ghost note off the grid
    each: (bar, rng) => (bar % 8 === 7 ? [[8, 'swell', 0.45]] : chance(rng, 0.25) ? [[pickOf(rng, [3.5, 7.5, 11.5]), 'snare', 0.25]] : []),
    keys: { chords: ['Am9:16', 'Am9:16', 'Fmaj9:16', 'Fmaj9:16', 'Dm9:16', 'Dm9:16', 'Em9:16', 'E7b9:16'], strum: 1.5 },
    bass: { notes: ['a---|----|----|----', 'a---|----|--.a|-e--', 'f---|----|----|----', 'f---|----|--.f|-c--',
      'd---|----|----|----', 'd---|----|--.d|-a--', 'e---|----|----|----', 'e---|----|g---|b---'], type: 'sub' }
  }),
  beat('rolling_liquid.mew', {
    group: 'Jungle & DnB', name: 'Rolling Liquid', bpm: 174, fills: ['linear', 'buildup'], crash: false,
    tracks: {
      kick: ['x...|....|..x.|....', 'x...|....|..x.|..x.'], snare: { grid: ['....|x...|....|x..g', '....|x..g|....|x...'], nudge: 4 },
      hat: { grid: 'x.ox|x.ox|x.ox|x.ox', gain: 0.6 }, shaker: { grid: 'gggg|gggg|gggg|gggg', gain: 0.3 }
    },
    keys: { chords: ['Dmaj9:16', 'Bm9:16', 'Gmaj9:16', 'Em9:8 A13:8'], strum: 1.3 },
    bass: { notes: ['d---|----|---.|a---', 'b---|----|---.|d---', 'g---|----|---.|d---', 'e---|----|a---|----'], type: 'sub' }
  }),
  beat('half_asleep_(brushes).mew', {
    group: 'Jungle & DnB', name: 'Half Asleep (brushes)', bpm: 170, kit: 'jazz', fills: ['soft', 'jazz'], crash: false,
    // Half time: the snare only on three, so the fast ride floats over something slow
    tracks: {
      kick: ['x...|....|....|..x.', 'x...|....|..x.|....'], snare: { grid: '....|....|x...|....', nudge: 6 },
      ride: { grid: 'x.o.|x.o.|x.o.|x.o.', gain: 0.4 }, hat: { grid: '..g.|..g.|..g.|..g.', gain: 0.5 }, rim: { grid: '....|..g.|....|.g..', gain: 0.6 }
    },
    each: (bar, rng) => (chance(rng, 0.3) ? [[pickOf(rng, [6.5, 13.5]), 'snare', 0.25]] : []),
    keys: { chords: ['Cmaj9:16', 'Cmaj9:16', 'Am9:16', 'Am9:16', 'Fmaj9:16', 'Fmaj9:16', 'Dm9:16', 'G13:16'], strum: 1.5 },
    bass: { notes: ['c---|----|----|----', 'c---|----|g---|----', 'a---|----|----|----', 'a---|----|e---|----',
      'f---|----|----|----', 'f---|----|c---|----', 'd---|----|----|----', 'g---|----|----|b---'], type: 'sub' }
  }),
  beat('ragga_soundclash.mew', {
    group: 'Jungle & DnB', name: 'Ragga Soundclash', bpm: 165, kit: 'dusty', fills: ['dj', 'glitch', 'rolls'],
    tracks: {
      kick: ['x.x.|....|..x.|....', 'x.x.|..x.|....|....', 'x...|..x.|..x.|....', 'x.x.|....|..x.|.x.x'],
      snare: ['....|x..x|.x..|x.gx', '....|x..g|.gx.|..x.', '....|x.x.|.g.x|..x.', '..x.|x..x|.x..|xrRx'],
      hat: 'x.x.|x.x.|x.x.|x.x.', rim: { grid: '..x.|....|..x.|....', gain: 0.6 }
    },
    // The selector: airhorns at the end of every eighth bar, a scratch in the fourth
    each: (bar) => (bar % 8 === 7 ? [[12, 'horn', 1], [14, 'horn', 0.9]] : bar % 8 === 3 ? [[14, 'scratch', 0.8]] : []),
    // The skank: chords on the off-beats
    keys: { chords: ['.:2 Dm:2 .:2 Dm:2 .:2 Dm:2 .:2 Dm:2', '.:2 Am:2 .:2 Am:2 .:2 Gm:2 .:2 Gm:2'], strum: 0.2 },
    bass: { notes: ['d---|----|..d.|a---', 'a---|----|g---|----'], type: 'reese' }
  }),
  beat('midnight_jungle_bus.mew', {
    group: 'Jungle & DnB', name: 'Midnight Jungle Bus', bpm: 172, kit: 'dusty', fills: ['glitch', 'linear'], crash: false,
    tracks: {
      kick: ['x.x.|....|..x.|....', 'x...|....|x.x.|....'], snare: ['....|x..g|.g..|x.g.', '....|x.gg|.g.x|..x.'],
      hat: { grid: 'x.x.|x.x.|x.xx|x...', gain: 0.6 }, open: '....|....|....|..x.'
    },
    // The break catches: a snare stutters at the top of a half bar; and into every eighth bar, a cymbal backwards
    each: (bar, rng) => (bar % 8 === 7 ? [[8, 'swell', 0.5]] : []).concat(chance(rng, 0.35) ? [0, 0.25, 0.5, 0.75].map((k) => [(bar % 2 ? 12 : 4) + k, 'snare', 0.3 + k * 0.5]) : []),
    keys: { chords: ['Amadd9:16', '.:16', 'Fmaj7:16', 'E7#9:16'], strum: 1.2 },
    bass: { notes: ['a---|----|----|----', 'a---|----|c---|e---', 'f---|----|----|----', 'e---|----|----|----'], type: 'reese', wobble: 0.2 }
  }),
  // ---- Hip-hop ----
  beat('golden_era_basement.mew', {
    group: 'Hip-Hop', name: 'Golden Era Basement', bpm: 92, swing: 0.16, kit: 'dusty', fills: ['dj', 'linear', 'stop'],
    tracks: { kick: ['x..x|....|..x.|.x..', 'x..x|....|..xx|....'], snare: '....|x...|....|x...', hat: 'x.x.|x.x.|x.x.|x.xo', open: '....|....|....|..x.' },
    // The DJ cuts in every fourth bar
    each: (bar) => (bar % 4 === 3 ? [[12, 'scratch', 0.9], [14, 'scratch', 0.7]] : []),
    keys: { chords: ['Em9:8 A13:8', 'Dmaj9:16'] },
    bass: { notes: ['e--.|..e.|a--.|....', 'd--.|....|..d-|.a-.'], type: 'finger' }
  }),
  beat('west_coast_cruise.mew', {
    group: 'Hip-Hop', name: 'West Coast Cruise', bpm: 94, swing: 0.1, kit: 'electro', fills: ['rolls', 'stop'],
    tracks: { kick: 'x...|..x.|x...|....', clap: '....|x...|....|x...', hat: 'xoxo|xoxo|xoxo|xoxo', open: '....|....|....|..o.', bell: '..g.|....|..g.|....' },
    keys: { chords: ['Gm9:16', 'Cm9:8 F13:8'], strum: 0.8 },
    bass: { notes: ['g---|....|..f-|e---', 'c---|....|f---|....'], type: '808', glide: true }
  }),
  // ---- Breakbeats ----
  beat('hammock_breaks.mew', {
    group: 'Breakbeats', name: 'Hammock Breaks', bpm: 86, swing: 0.2, kit: 'dusty', fills: ['soft', 'linear'], crash: false,
    tracks: {
      kick: ['x..x|....|..x.|.x..', 'x..x|....|..x.|....'], snare: { grid: ['....|x..g|.g..|x...', '....|x..g|.g..|x.g.'], nudge: 12 },
      hat: { grid: 'x.x.|x.xo|x.x.|x...', gain: 0.65, nudge: 6 }, open: '....|....|....|..o.'
    },
    keys: { chords: ['Fmaj9:16', 'Am9:8 D9:8', 'Gm9:16', 'C13:16'], strum: 1.4 },
    bass: { notes: ['f---|----|--f-|-c--', 'a---|----|d---|----', 'g---|----|--g-|-d--', 'c---|----|e---|g---'], type: 'finger' }
  }),
  beat('dusk_breaks.mew', {
    group: 'Breakbeats', name: 'Dusk Breaks', bpm: 94, swing: 0.24, kit: 'jazz', fills: ['soft', 'jazz'], crash: false,
    tracks: {
      kick: ['x.x.|....|..x.|.x..', 'x...|..x.|..x.|....'], snare: ['g.g.|x.gg|.g..|x.g.', 'g.g.|x.g.|.gg.|x.gg'],
      ride: { grid: 'x.xx|x.xx|x.xx|x.xx', gain: 0.45 }, hat: '....|x...|....|x...'
    },
    keys: { chords: ['Cmaj9:16', 'Bm7b5:8 E7#9:8', 'Am9:16', 'D9:8 G13:8'], strum: 1.3 },
    bass: { notes: ['c---|----|g---|e---', 'b---|----|e---|----', 'a---|----|e---|c---', 'd---|----|g---|----'], type: 'upright' }
  }),
  beat('broken_cassette.mew', {
    group: 'Breakbeats', name: 'Broken Cassette', bpm: 92, swing: 0.15, kit: 'dusty', fills: ['glitch', 'soft'], crash: false,
    tracks: {
      kick: ['x...|..x.|..x.|....', 'x...|..x.|....|..x.'], snare: { grid: '....|x...|....|x..g', nudge: 10 },
      hat: { grid: 'x.xx|x.x.|x.xx|x.x.', gain: 0.6 }
    },
    // The tape: drags into every fourth bar (a cymbal backwards), and now and then the hats catch and stutter
    each: (bar, rng) => { const at = pickOf(rng, [6, 14]); return (bar % 4 === 3 ? [[12, 'swell', 0.45]] : []).concat(chance(rng, 0.4) ? [0, 0.25, 0.5, 0.75].map((k) => [at + k, 'hat', 0.3 + k * 0.4]) : []); },
    keys: { chords: ['Fmaj7:16', 'Em7:16', 'Dm9:16', 'Cmaj9:8 E7#9:8'], strum: 1.5 },
    bass: { notes: ['f---|----|--.f|----', 'e---|----|--.e|----', 'd---|----|--.d|----', 'c---|----|e---|----'], type: 'finger' }
  }),
  beat('stomp_box_breaks.mew', {
    group: 'Breakbeats', name: 'Stomp Box Breaks', bpm: 112, swing: 0.12, fills: ['linear', 'toms', 'stop'],
    tracks: {
      kick: ['x..x|..x.|..x.|....', 'x..x|..x.|....|x...'], snare: ['....|x..g|.g.x|..x.', '....|x..g|.g..|x..x'],
      clap: { grid: '....|x...|....|x...', gain: 0.6 }, hat: 'x...|x.x.|x...|x.x.', open: '..x.|....|..x.|....'
    },
    // Rhodes stabs, pushed
    keys: { chords: ['.:4 E9:2 .:6 E9:2 .:2', '.:4 E9:2 .:6 A9:2 .:2'], strum: 0.3 },
    bass: { notes: ['e--.|..e-|.g-.|a-g-', 'e--.|..e-|.d-.|e---'], type: 'finger' }
  }),
  beat('melting_clocks_(7_8).mew', {
    group: 'Breakbeats', name: 'Melting Clocks (7/8)', bpm: 122, meter: '7/8', swing: 0.1, kit: 'dusty', fills: ['glitch', 'linear', 'sextuplet'], crash: false,
    // Seven counted 2+2+3: kick on one, snare on two, kick on three, and a snare on the last "a" that pulls into the next bar
    tracks: {
      kick: ['x.x.|....|x..x..', 'x.x.|..x.|x.....', 'x...|..x.|x.x...', 'x.x.|....|..x.x.'],
      snare: { grid: ['....|x..g|.g..x.', '....|x..g|....xg', '..g.|x...|.g..x.', '....|x.gx|.g.rxr'], nudge: 8 },
      hat: { grid: 'x.o.|x.o.|x.o.o.', gain: 0.55, nudge: 5 },
      // Three steps and five steps long, against a bar of fourteen: they never line up the same way twice
      ride: { grid: 'o..', loop: true, gain: 0.3 }, shaker: { grid: 'g.g..', loop: true, gain: 0.3 }
    },
    // Every other bar the rim answers itself, quieter each time, like a tape echo; into every fourth, a cymbal
    // backwards; and now and then one more ghost note
    each: (bar, rng) => (bar % 2 ? [[7, 'rim', 0.5], [9.5, 'rim', 0.3], [12, 'rim', 0.18]] : [])
      .concat(bar % 4 === 3 ? [[6, 'swell', 0.45]] : [], chance(rng, 0.3) ? [[pickOf(rng, [2.5, 6.5, 10.5]), 'snare', 0.25]] : []),
    // D dorian, floating, then a turn that pulls back round
    keys: { chords: ['Dm11:14', 'Dm11:14', 'G9sus4:14', 'Fmaj9:8 E7#9:6'], strum: 1.5 },
    bass: { notes: ['d---|----|..d-a-', 'd---|----|..f-a-', 'g---|----|..g-d-', 'f---|----|e-----'], type: 'finger' }
  }),
  beat('funky_break_no_1.mew', {
    group: 'Breakbeats', name: 'Funky Break No. 1', bpm: 98, swing: 0.14, kit: 'dusty', fills: ['linear', 'stop'],
    tracks: {
      kick: ['x.x.|....|..x.|.x..', 'x.x.|....|..x.|....'], snare: ['....|x..g|.g..|x..g', '....|x..g|.g.x|..x.'],
      hat: ['x.x.|x.x.|x.xo|x.x.', 'x.x.|x.x.|x.x.|x...'], open: ['................', '....|....|....|..x.']
    },
    bass: { notes: ['e--.|..e-|-...|g.a.', 'e--.|..e-|-...|d--.'], type: 'finger' }
  }),
  beat('chopped_up_sunday.mew', {
    group: 'Breakbeats', name: 'Chopped Up Sunday', bpm: 92, swing: 0.12, kit: 'dusty', fills: ['glitch', 'dj'],
    // The same break, cut up four ways
    tracks: {
      kick: ['x.x.|....|..x.|....', 'x.x.|..x.|..x.|....', 'x...|..x.|x.x.|....', '..x.|x...|..x.|..x.'],
      snare: ['....|x..g|.g.x|..x.', '....|x..g|.g..|x...', '....|x.xx|....|x..g', 'x...|.g..|x..g|.rr.'],
      hat: ['x.x.|x.x.|x.x.|x.x.', 'x.x.|x.x.|x.x.|x.xx', 'x.x.|xxx.|x.x.|x.x.', 'x.x.|x.x.|xx..|x.x.']
    },
    // Now and then the tape catches and a hit stutters
    each: (bar, rng) => (chance(rng, 0.3) ? [0, 0.25, 0.5].map((k) => [11 + k, 'snare', 0.4 + k]) : []),
    bass: { notes: ['a--.|..a-|-...|c--.', 'a--.|..a.|e--.|g--.'], type: 'finger' }
  }),
  beat('rave_break_1992.mew', {
    group: 'Breakbeats', name: 'Rave Break 1992', bpm: 150, kit: 'dusty', fills: ['glitch', 'buildup', 'rolls'],
    tracks: {
      kick: ['x.x.|....|..x.|....', 'x.x.|....|..x.|..x.'], snare: ['....|x..x|.x..|x...', '....|x..x|.x..|x.rr'],
      hat: 'x.x.|x.x.|x.x.|x.x.', ride: { grid: 'x...|x...|x...|x...', gain: 0.4 }
    },
    // Piano stabs, the rave way
    keys: { chords: ['Am:2 .:1 Am:2 .:3 F:2 .:2 G:2 .:2', 'Am:2 .:1 Am:2 .:3 Em:2 .:2 G:2 .:2'], strum: 0.2 },
    bass: { notes: ['a---|----|f---|g---', 'a---|----|e---|g---'], wobble: 1, type: 'reese' }
  }),
  beat('drummer_warming_up.mew', {
    group: 'Breakbeats', name: 'Drummer Warming Up', bpm: 96, swing: 0.2, fills: ['linear', 'flams', 'toms'],
    tracks: { kick: 'x..x|..x.|.x..|..x.', snare: '.g..|x.gg|.g.g|x.g.', hat: 'x.o.|x.oo|x.o.|x.o.' },
    // Never quite the same twice: a ghost note here, an open hat there
    each: (bar, rng) => [[pickOf(rng, [3, 7, 9, 13]), 'snare', 0.25]].concat(chance(rng, 0.35) ? [[pickOf(rng, [6, 14]), 'open', 0.5]] : []),
    bass: { notes: 'd--.|..d-|.a-.|c--.', type: 'finger' }
  }),
  beat('nu_skool_breaks.mew', {
    group: 'Breakbeats', name: 'Nu Skool Breaks', bpm: 132, kit: 'electro', fills: ['buildup', 'glitch'],
    tracks: {
      kick: ['x...|..x.|.x..|....', 'x...|..x.|.x..|..x.'], snare: '....|x...|....|x...', hat: 'xo.o|xoxo|xo.o|xoxo', open: '..x.|....|..x.|....'
    },
    bass: { notes: ['e.E.|..e.|.g..|e.d.', 'e.E.|..e.|.g..|a.g.'], wobble: 2, type: 'acid' }
  }),
  beat('brushed_break.mew', {
    group: 'Breakbeats', name: 'Brushed Break', bpm: 90, swing: 0.22, kit: 'jazz', fills: ['soft', 'jazz'], crash: false,
    tracks: { kick: 'x.x.|....|..x.|.x..', snare: 'g.g.|x.gg|.gg.|x.g.', ride: { grid: 'x.x.|x.x.|x.x.|x.x.', gain: 0.5 } },
    keys: { chords: ['Dm9:16', 'G13:8 .:8', 'Cmaj9:16', 'A7b9:8 .:8'], strum: 1.2 },
    bass: { notes: ['d---|-.d-|---.|a--.', 'g---|-.g-|----|---.', 'c---|-.c-|---.|e--.', 'a---|-.a-|----|---.'], type: 'upright' }
  }),
  beat('breaks_in_seven.mew', {
    group: 'Breakbeats', name: 'Breaks in Seven', bpm: 124, meter: '7/8', kit: 'dusty', fills: ['linear', 'glitch'],
    tracks: { kick: 'x.x.|..x.|....x.', snare: '....|x...|..x..g', hat: 'x.x.|x.x.|x.x.x.' },
    bass: { notes: 'e...|..e.|g...a.', type: 'sub' }
  }),
  beat('tape_stop_break.mew', {
    group: 'Breakbeats', name: 'Tape Stop Break', bpm: 87, swing: 0.16, kit: 'dusty', fills: ['stop', 'glitch'],
    tracks: { kick: ['x..x|..x.|..x.|....', 'x..x|..x.|....|x...'], snare: '....|x...|.g..|x...', hat: 'x.xx|x.x.|x.xx|x.x.' },
    // Every fourth bar the tape gets dragged: a cymbal backwards into the next bar, and the snare stutters
    each: (bar) => (bar % 4 === 3 ? [[12, 'swell', 0.6], [14, 'snare', 0.5], [14.5, 'snare', 0.6], [15, 'snare', 0.7], [15.5, 'snare', 0.8]] : []),
    bass: { notes: ['g--.|..g-|-.b-|-...', 'c--.|..c-|-...|d--.'], type: 'finger' }
  }),
  // ---- Electronic ----
  beat('deep_house_sunrise.mew', {
    group: 'Electronic', name: 'Deep House Sunrise', bpm: 122, kit: 'electro', fills: ['buildup', 'stop'],
    tracks: { kick: 'x...|x...|x...|x...', clap: '....|x...|....|x...', open: '..x.|..x.|..x.|..x.', shaker: { grid: 'gogo|gogo|gogo|gogo', gain: 0.4 } },
    // Chord stabs on the off-beats, the way the organ players did it
    keys: { chords: ['.:2 Am9:3 .:5 Am9:3 .:3', '.:2 Dm9:3 .:5 Dm9:3 .:3'], strum: 0.3 },
    bass: { notes: ['a..a|..a.|a..a|..g.', 'd..d|..d.|d..d|..e.'], type: 'sub' }
  }),
  beat('uk_garage_bounce.mew', {
    group: 'Electronic', name: 'UK Garage Bounce', bpm: 134, swing: 0.3, kit: 'electro', fills: ['rolls', 'linear'],
    tracks: { kick: ['x...|...x|..x.|....', 'x...|...x|..x.|...x'], clap: '....|x...|....|x...', hat: 'g.x.|g.x.|g.x.|g.x.', shaker: '.g.g|.g.g|.g.g|.g.g' },
    each: (bar, rng) => [3, 7, 11].filter(() => chance(rng, 0.3)).map((at) => [at, 'rim', 0.55]),
    keys: { chords: ['Am9:6 .:2 Am9:8', 'Fmaj9:6 .:2 G6:8'], strum: 0.5 },
    bass: { notes: ['a-..|..a.|.e..|g-..', 'f-..|..f.|.g..|g-..'], type: 'sub' }
  }),
  beat('jungle_science.mew', {
    group: 'Jungle & DnB', name: 'Jungle Science', bpm: 170, kit: 'dusty', fills: ['glitch', 'linear', 'rolls'],
    tracks: {
      kick: ['x.x.|....|..x.|....', 'x.x.|....|..xx|....'], snare: ['....|x..g|.g.x|..x.', '....|x..g|.g..|x.gx'],
      hat: 'x.x.|x.x.|x.x.|x.x.', ride: { grid: 'x...|x...|x...|x...', gain: 0.4 }
    },
    keys: { chords: ['Em9:16', 'Cmaj9:8 D6:8'], strum: 1.2 },
    bass: { notes: ['e---|----|----|----', 'c---|----|d---|----'], wobble: 0.5, type: 'reese' }
  }),
  beat('acid_tuesday.mew', {
    group: 'Electronic', name: 'Acid Tuesday', bpm: 128, kit: 'electro', fills: ['buildup', 'glitch'],
    tracks: { kick: 'x...|x...|x...|x...', open: '..x.|..x.|..x.|..x.', clap: '....|x...|....|x...', rim: '...x|..x.|...x|.x..' },
    bass: { notes: ['c.cC|.c.c|Cc.c|.cC.', 'c.cC|.c.e|Cc.g|.cC.'], wobble: 4, type: 'acid' }
  }),
  // ---- Jazz and the world ----
  beat('bebop_at_3am.mew', {
    group: 'Jazz & World', name: 'Bebop at 3am', bpm: 208, swing8: 0.67, kit: 'jazz', fills: ['jazz'], crash: false,
    tracks: { ride: 'x...|x.x.|x...|x.x.', hat: '....|x...|....|x...', kick: { grid: '2...|2...|2...|2...', gain: 0.8 } },
    // The left hand talks back: snare and kick "bombs", somewhere new every bar
    each: (bar, rng) => [2, 6, 7, 10, 14, 15].filter(() => chance(rng, 0.25)).map((at) => [at, chance(rng, 0.8) ? 'snare' : 'kick', 0.3 + rng() * 0.4]),
    keys: { chords: ['Cmaj7:8 Am7:8', 'Dm7:8 G7:8', 'Em7:8 A7b9:8', 'Dm7:8 G7b9:8'], strum: 0.4 },
    bass: { notes: ['c--.|e--.|a--.|g--.', 'd--.|f--.|g--.|b--.', 'e--.|g--.|a--.|C--.', 'd--.|f--.|g--.|b--.'], type: 'upright' }
  }),
  beat('samba_de_gato.mew', {
    group: 'Jazz & World', name: 'Samba de Gato', bpm: 100, kit: 'jazz', fills: ['soft', 'flams'], crash: false,
    tracks: {
      kick: 'x..x|x..x|x..x|x..x', tomLo: '....|...x|....|...x', rim: 'x..x|..x.|.x..|x.x.', shaker: 'xgog|xgog|xgog|xgog',
      bell: { grid: 'x.x.|.x.x|..x.|x.x.', gain: 0.5 }
    },
    keys: { chords: ['Dm9:3 .:3 Dm9:4 .:6', 'G13:3 .:3 G13:4 .:6', 'Cmaj9:3 .:3 Cmaj9:4 .:6', 'A7b9:3 .:3 A7b9:4 .:6'], strum: 0.5 },
    bass: { notes: ['d---|--.a|d---|--.a', 'g---|--.d|g---|--.d', 'c---|--.g|c---|--.g', 'a---|--.e|a---|--.e'], type: 'upright' }
  }),
  beat('afrobeat_at_dawn.mew', {
    group: 'Jazz & World', name: 'Afrobeat at Dawn', bpm: 112, swing: 0.08, fills: ['linear', 'toms'],
    tracks: {
      kick: 'x..x|..x.|x...|..x.', snare: '..g.|x.g.|.g..|x..g', hat: 'xgxg|xgxg|xgxg|xgxg', shaker: { grid: 'gggg|gggg|gggg|gggg', gain: 0.35 },
      bell: 'x.x.|x..x|.x.x|..x.'
    },
    keys: { chords: ['Am7:16', 'D9:16'], strum: 0.6 },
    bass: { notes: ['a-.a|-.a-|-.g.|e--.', 'd-.d|-.d-|-.c.|a--.'], type: 'finger' }
  }),
  beat('dub_echo_chamber.mew', {
    group: 'Jazz & World', name: 'Dub Echo Chamber', bpm: 74, swing: 0.12, kit: 'dusty', fills: ['soft'], crash: false,
    tracks: { kick: '....|....|x...|....', rim: '....|....|x...|....', hat: { grid: 'x.x.|x.x.|x.x.|x.x.', gain: 0.6, nudge: 8 } },
    // The echo: the rim again, quieter each time, as if through a tape delay
    each: (bar) => (bar % 2 ? [[11, 'rim', 0.5], [14, 'rim', 0.25]] : [[11, 'rim', 0.35]]),
    // The skank: a chord on every off-beat
    keys: { chords: ['.:2 Am:2 .:2 Am:2 .:2 Am:2 .:2 Am:2', '.:2 Dm:2 .:2 Dm:2 .:2 Dm:2 .:2 Dm:2'], strum: 0.2 },
    bass: { notes: ['a...|..a.|....|e.g.', 'd...|..d.|....|c.e.'], type: 'sub' }
  }),
  beat('second_line_parade.mew', {
    group: 'Jazz & World', name: 'Second Line Parade', bpm: 100, swing: 0.22, fills: ['rolls', 'flams'],
    tracks: {
      snare: 'x.gg|x.g.|gx.g|x.rr', kick: 'x...|..x.|x..x|..x.', crash: ['x...|....|....|....', '................'],
      ride: { grid: 'x.x.|x.x.|x.x.|x.x.', gain: 0.45 }
    },
    keys: { chords: ['C7:16', 'F7:16', 'C7:16', 'G7:8 C7:8'], strum: 0.8 },
    bass: { notes: ['c--.|e--.|g--.|e--.', 'f--.|a--.|C--.|a--.', 'c--.|e--.|g--.|e--.', 'g--.|b--.|c--.|g--.'], type: 'upright' }
  }),
  // ---- Big drums ----
  beat('synthwave_sunset.mew', {
    group: 'Rock & Big Drums', name: 'Synthwave Sunset', bpm: 100, kit: 'arena', fills: ['toms', 'avalanche'],
    tracks: {
      kick: 'x...|..x.|x...|....', snare: '....|x...|....|x...', hat: 'x.x.|x.x.|x.x.|x.x.',
      crash: ['x...|....|....|....', '................', '................', '................']
    },
    keys: { chords: ['Am9:16', 'Fmaj7:16', 'C6:16', 'G6:16'], strum: 0.6 },
    bass: { notes: ['a.a.|a.a.|a.a.|a.a.', 'f.f.|f.f.|f.f.|f.f.', 'c.c.|c.c.|c.c.|c.c.', 'g.g.|g.g.|g.g.|g.g.'] }
  }),
  beat('marching_band_practice.mew', {
    group: 'Rock & Big Drums', name: 'Marching Band Practice', bpm: 120, kit: 'arena', fills: ['rolls', 'flams', 'toms'],
    tracks: {
      snare: ['x.ff|x.rr|xffx|R.x.', 'x.x.|frfr|x.x.|RRx.'], kick: 'x...|x...|x...|x...', tomLo: '..x.|....|..x.|..x.', tomMid: '....|..x.|....|x...',
      crash: ['x...|....|....|....', '................', '................', '................']
    },
    bass: { notes: 'c...|g...|c...|g...', type: 'sub' }   // the tuba
  }),
  // ---- Odd and silly ----
  beat('clockwork_in_five.mew', {
    group: 'Odd & Silly', name: 'Clockwork in Five', bpm: 116, meter: '5/4', kit: 'electro', fills: ['glitch', 'linear'],
    tracks: {
      kick: 'x...|..x.|....|x...|..x.', clap: '....|....|x...|....|x...', hat: { grid: 'x.o', loop: true }, rim: euclid(7, 20, 1),
      bell: { grid: 'x......', loop: true, gain: 0.6 }   // seven steps long, against a bar of twenty: tick, tock, never in the same place
    },
    bass: { notes: 'e...|..e.|....|g...|..d.' }
  }),
  beat('rain_on_a_tin_roof.mew', {
    group: 'Odd & Silly', name: 'Rain on a Tin Roof', bpm: 96, fills: ['soft', 'glitch'], crash: false,
    tracks: {
      kick: 'x...|....|x..x|....', snare: '....|x...|....|x...', shaker: euclid(11, 16, 0, 'g'), rim: euclid(5, 16, 3),
      bell: { grid: 'x....', loop: true, gain: 0.5 }, tomHi: { grid: 'g......', loop: true, gain: 0.5 }
    },
    // Drops: a ghost note or two somewhere new every bar
    each: (bar, rng) => [0, 1].map(() => [Math.floor(rng() * 32) / 2, pickOf(rng, ['rim', 'shaker', 'hat']), 0.2 + rng() * 0.2]),
    keys: { chords: ['Fmaj9:16', 'Fmaj9:8 Em7:8'], strum: 1.5 },
    bass: { notes: ['f...|....|....|....', 'f...|....|e...|....'], type: 'sub' }
  }),
  beat('vending_machine_glitch_hop.mew', {
    group: 'Odd & Silly', name: 'Vending Machine Glitch-Hop', bpm: 105, swing: 0.1, kit: 'chip', fills: ['glitch', 'rolls'],
    tracks: { kick: 'x..x|..x.|x...|..x.', snare: '....|x...|....|x..r', hat: 'x.x.|x.xx|x.x.|xRx.', bell: '....|....|...x|....' },
    // Every bar something jams: a stutter, on something, somewhere
    each: (bar, rng) => { const at = pickOf(rng, [5, 9, 13]), d = pickOf(rng, ['snare', 'rim', 'hat']); return [0, 0.25, 0.5, 0.75].map((k) => [at + k, d, 0.5 + k * 0.4]); },
    bass: { notes: ['c---|..c.|.e--|g...', 'a---|..a.|.g--|e...'], type: '808', glide: true }
  }),
  beat('cat_cafe_bossa.mew', {
    group: 'Odd & Silly', name: 'Cat Cafe Bossa', bpm: 132, kit: 'kitty', fills: ['toms', 'soft'], crash: false,
    tracks: { rim: 'x..x|..x.|..x.|.x..', kick: 'x..x|x..x|x..x|x..x', shaker: 'xgog|xgog|xgog|xgog' },
    each: (bar) => (bar % 4 === 3 ? [[13, 'tomMid', 0.8]] : []),   // the cafe cat has opinions
    keys: { chords: ['Cmaj9:3 .:3 Cmaj9:2 .:2 Cmaj9:3 .:3', 'Dm9:3 .:3 Dm9:2 .:2 G13:3 .:3'], strum: 0.6 },
    bass: { notes: ['c---|-.g.|c---|-.g.', 'd---|-.a.|g---|-.d.'], type: 'upright' }
  }),
  beat('arcade_high_score.mew', {
    group: 'Odd & Silly', name: 'Arcade High Score', bpm: 140, kit: 'chip', fills: ['toms', 'rolls'],
    tracks: {
      kick: 'x...|x...|x...|x...', snare: '....|x...|....|x...', hat: '.x.x|.x.x|.x.x|.x.x',
      bell: ['................', '................', '................', '....|....|..x.|x...']
    },
    keys: { chords: ['C:2 .:2 C:2 .:2 G:2 .:2 G:2 .:2', 'Am:2 .:2 Am:2 .:2 F:2 .:2 F:2 .:2'], strum: 0 },
    bass: { notes: ['c.C.|c.C.|g.G.|g.G.', 'a.A.|a.A.|f.F.|f.F.'] }
  }),
  beat('untitled.mew', { name: 'Untitled', bpm: 120, tracks: {} })
];

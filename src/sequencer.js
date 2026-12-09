// The kit, the time signatures, and the fill for a bar. (How a beat is written and compiled into events is in
// beats.js; nothing here touches the DOM or Web Audio.)
import { planFill } from './fills.js';

// The sixteen instruments, top to bottom in the grid. The pads are laid out four by four like the old sampler
// pads, played from the keyboard: 1 2 3 4 / Q W E R / A S D F / Z X C V.
export const KIT = [
  { id: 'kick', name: 'KICK', key: 'z' }, { id: 'snare', name: 'SNARE', key: 'x' }, { id: 'clap', name: 'CLAP', key: 'c' },
  { id: 'rim', name: 'RIM', key: 'v' }, { id: 'hat', name: 'HAT', key: 'a' }, { id: 'open', name: 'OPEN HAT', key: 's' },
  { id: 'shaker', name: 'SHAKER', key: 'd' }, { id: 'bell', name: 'COWBELL', key: 'f' }, { id: 'tomHi', name: 'TOM HI', key: 'q' },
  { id: 'tomMid', name: 'TOM MID', key: 'w' }, { id: 'tomLo', name: 'TOM LO', key: 'e' }, { id: 'crash', name: 'CRASH', key: 'r' },
  { id: 'ride', name: 'RIDE', key: '1' }, { id: 'boom', name: '808', key: '2' }, { id: 'scratch', name: 'SCRATCH', key: '3' },
  { id: 'horn', name: 'AIRHORN', key: '4' }
];
export const KIT_IDS = KIT.map((k) => k.id);

// The basses a bass line can be played on (engine.js plays them)
export const BASSES = {
  synth: 'Synth', sub: 'Sub', reese: 'Reese', acid: 'Acid', finger: 'Finger (electric)', upright: 'Upright (acoustic)', 808: '808'
};

// The kits a beat can be played on (their sounds are in drums.js)
export const KITS = {
  studio: 'Studio Kit', dusty: 'Dusty Kit (lo-fi)', electro: 'Electro Kit (808-style)', jazz: 'Jazz Kit (brushes)',
  arena: 'Arena Kit (80s gated)', chip: '8-Bit Kit (chiptune)', kitty: 'Kitty Kit (meow!!)'
};

// Time signatures: how many sixteenths in a bar, and how the bar is counted (group sizes in sixteenths)
export const METERS = {
  '4/4': { steps: 16, group: [4, 4, 4, 4] },
  '3/4': { steps: 12, group: [4, 4, 4] },
  '6/8': { steps: 12, group: [6, 6] },
  '5/4': { steps: 20, group: [4, 4, 4, 4, 4] },
  '7/8': { steps: 14, group: [4, 4, 6] },
  '15/8': { steps: 30, group: [8, 8, 8, 6], label: '7½/BANANA' }
};

// What a click on a step turns it into next
export const CYCLE = { '.': 'x', x: 'o', o: 'g', g: 'r', r: '.' };

export const sixteenth = (bpm) => 60 / bpm / 4;

// This bar's fill (or none): every fourth bar, bigger every eighth, a small pickup now and then
export function fillFor(beat, bar, rng = Math.random) {
  return planFill(bar, METERS[beat.meter].steps, beat.fills, rng);
}

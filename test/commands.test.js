import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCommands } from '../src/commands.js';
import { beat } from '../src/beats.js';
import { PRESETS } from '../src/presets.js';

// A pretend app: just enough of one for the commands to work on
function app() {
  const state = { beat: beat('t.mew', { tracks: { kick: 'x...|....|x...|....' } }), sets: 0, played: [], mix: [], toggles: {}, typed: null };
  const ctx = {
    beat: () => state.beat, set: (b) => { state.beat = b; state.sets++; }, play() {}, stop() {}, playing: () => true,
    hit: (k, v) => state.played.push([k, v]), fill: (k) => state.played.push(['fill', k]),
    library: () => PRESETS.map((p) => ({ file: p.file, size: 100, beat: () => p })), load: (b) => { state.beat = b; }, save: (n) => n || 'x.mew',
    undo() {}, redo() {}, mix: (id, what, v) => state.mix.push([id, what, v]), toggle: (k, on) => { state.toggles[k] = on; }, open() {}, close() {},
    type: (lines) => { state.typed = lines; }
  };
  return { state, cmd: makeCommands(ctx) };
}
const text = (out) => out.map((l) => (typeof l === 'string' ? l : l.text)).join('\n');

test('a drum and a grid set its pattern, as in beat.txt; so do bass, keys and each', () => {
  const { state, cmd } = app();
  assert.equal(text(cmd.run('snare ....|x...|....|x...')), '');
  assert.deepEqual(state.beat.tracks.snare.grids, ['....x.......x...']);
  cmd.run('HAT x.o.; bass c...|....|g...|....; keys Dm9:8 G13:8; bpm 96');
  assert.deepEqual(state.beat.tracks.hat.grids, ['x.o.x.o.x.o.x.o.']);
  assert.deepEqual(state.beat.keys.lines, ['Dm9:8 G13:8']);
  assert.equal(state.beat.bass.lines[0], 'c.......g.......');
  assert.equal(state.beat.bpm, 96);
  cmd.run('each bar % 2 ? [[14, "horn", 1]] : []');
  assert.deepEqual(state.beat.each(1, Math.random), [[14, 'horn', 1]]);
  assert.match(text(cmd.run('kick x..')), /3 steps/);
  assert.match(text(cmd.run('kazoo x...')), /not recognized/);
});

test('pattern commands: rev, shift, euclid, double, half, copy, swap, clear', () => {
  const { state, cmd } = app();
  cmd.run('kick x..o|....|....|...g');
  cmd.run('rev kick'); assert.equal(state.beat.tracks.kick.grids[0], 'g...........o..x');
  cmd.run('shift kick 1'); assert.equal(state.beat.tracks.kick.grids[0], 'xg...........o..');
  cmd.run('shift kick -1'); assert.equal(state.beat.tracks.kick.grids[0], 'g...........o..x');
  cmd.run('euclid rim 3 8'); assert.equal(state.beat.tracks.rim.grids[0], 'x..o..o.x..o..o.');
  cmd.run('euclid bell 3 7'); assert.deepEqual(state.beat.tracks.bell, { grids: ['x..o.o.'], loop: true, nudge: 0, gain: 1 });
  cmd.run('snare x.x.|....|....|....'); cmd.run('double snare'); assert.equal(state.beat.tracks.snare.grids[0], 'xx......xx......');
  cmd.run('snare x.x.|o...|....|....'); cmd.run('half snare'); assert.equal(state.beat.tracks.snare.grids[0], 'x...x...o.......');
  cmd.run('copy snare clap'); assert.deepEqual(state.beat.tracks.clap, state.beat.tracks.snare);
  cmd.run('clear clap'); assert.equal(state.beat.tracks.clap, undefined);
  cmd.run('swap kick snare'); assert.equal(state.beat.tracks.snare.grids[0], 'g...........o..x');
  cmd.run('clear all'); assert.deepEqual(state.beat.tracks, {});
});

test('meter refits the pattern; kit, fills and the switches; mixer and hits', () => {
  const { state, cmd } = app();
  cmd.run('meter 3/4');
  assert.equal(state.beat.meter, '3/4'); assert.equal(state.beat.tracks.kick.grids[0].length, 12);
  cmd.run('kit dusty'); assert.equal(state.beat.kit, 'dusty');
  assert.match(text(cmd.run('kit banjo')), /kit must be/);
  cmd.run('fills toms jazz'); assert.deepEqual(state.beat.fills, ['toms', 'jazz']);
  assert.match(text(cmd.run('fills polka')), /no fill called polka/);
  cmd.run('fills off; keys off'); assert.deepEqual(state.toggles, { fills: false, keys: false });
  cmd.run('mute hat; level kick 0.5; pan rim -0.5; hit horn; hit bd 0.4');
  assert.deepEqual(state.mix, [['hat', 'mute', true], ['kick', 'level', 0.5], ['rim', 'pan', -0.5]]);
  assert.deepEqual(state.played, [['horn', 1], ['kick', 0.4]]);
});

test('every runs a command at the start of every nth bar, quietly; js and alias work', () => {
  const { state, cmd } = app();
  cmd.run('every 2 shift kick 4');
  const before = state.beat.tracks.kick.grids[0];
  cmd.onBar(1); assert.equal(state.beat.tracks.kick.grids[0], before, 'not on bar 1');
  cmd.onBar(2); assert.equal(state.beat.tracks.kick.grids[0], before.slice(12) + before.slice(0, 12));
  assert.match(text(cmd.run('every')), /every 2 bars: shift kick 4/);
  cmd.run('every off'); assert.equal(cmd.jobs.length, 0);
  assert.equal(text(cmd.run('js 2 + 2')), '4');
  cmd.run('js set("hat", times("x.", 8)); beat.bpm = 101');
  assert.equal(state.beat.tracks.hat.grids[0], 'x.x.x.x.x.x.x.x.'); assert.equal(state.beat.bpm, 101);
  assert.match(text(cmd.run('js nope(')), /Unexpected|missing|SyntaxError|token/i);
  cmd.run('alias boom = kick x...x...x...x...; bpm 140');
  cmd.run('boom'); assert.equal(state.beat.tracks.kick.grids[0], 'x...x...x...x...'); assert.equal(state.beat.bpm, 140);
});

test('dir, load, show, type, help, and tab completion', () => {
  const { state, cmd } = app();
  assert.match(text(cmd.run('dir')), /boom_bap_FINAL\.mew[\s\S]*File\(s\)/);
  cmd.run('load trap'); assert.equal(state.beat.file, 'trap_(from_the_future).mew');
  assert.match(text(cmd.run('show kick')), /^kick: /);
  assert.match(text(cmd.run('type')), /bpm: 140/);
  assert.match(text(cmd.run('help')), /EVERY n command/);
  assert.deepEqual(cmd.complete('sh'), ['show', 'shift', 'shaker']);
  assert.deepEqual(cmd.complete('load beats'), ['beats_2_study_2.mew']);
  assert.deepEqual(cmd.complete('kit d'), ['dusty']);
  cmd.run('demo'); assert.ok(state.typed.length > 5);
});

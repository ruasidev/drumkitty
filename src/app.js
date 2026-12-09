// DrumKitty 2003: the app. The windows (player, sequencer, pads, mixer, visualizer, library, Beat Script, readme,
// trash, properties) live in index.html; the window manager (wm.js) moves them about. This file fills them in, runs
// the sequencer on the audio clock, and does everything else a program from 2003 would do to you.
import { makeKit, loadSounds, refresh, PANS } from './engine.js';
import { KIT, KIT_IDS, METERS, CYCLE, sixteenth, fillFor } from './sequencer.js';
import { FILLS } from './fills.js';
import { compileBar, inStep, charAt, setStep, refit, toTrack, euclid, CHARS, toScript, fromScript } from './beats.js';
import { PRESETS } from './presets.js';
import { encode, decode } from './share.js';
import { render } from './wav.js';
import { knob } from './knob.js';
import { meters } from './viz.js';
import { stix, TIPS } from './stix.js';
import { createWM, menu } from './wm.js';
import { ICONS, fillIcons } from './icons.js';

const $ = (id) => document.getElementById(id);
const html = document.documentElement;
// Colour groups: drums, hats and shakers, toms, cymbals, and the silly ones
const GROUP = { kick: 1, snare: 1, clap: 1, rim: 1, hat: 2, open: 2, shaker: 2, bell: 2, tomHi: 3, tomMid: 3, tomLo: 3, crash: 4, ride: 4, boom: 5, scratch: 5, horn: 5 };
const PAD_LAYOUT = ['ride', 'boom', 'scratch', 'horn', 'tomHi', 'tomMid', 'tomLo', 'crash', 'hat', 'open', 'shaker', 'bell', 'kick', 'snare', 'clap', 'rim'];
const SKINS = [['classic', 'Windows Classic (default)'], ['luna', 'Luna Blue'], ['olive', 'Olive Green'], ['midnight', 'Midnight (for night owls)'], ['emo', 'Emo (rawr xD)']];
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (err) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (err) { /* storage is optional */ } }
};
const clone = (b) => { const c = JSON.parse(JSON.stringify(b)); if (b.each) c.each = b.each; return c; };
const pad2 = (n) => String(n).padStart(2, '0');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---- State ----
let beat = clone(PRESETS[0]);
const ui = { fills: true, bass: true, humanize: 0.5, volume: 0.8, rec: false, viewBar: 0, mute: {}, solo: {}, level: {}, pan: {}, hits: 0, said: {} };
let ac = null, kit = null, viz = null;
const assistant = stix();

// ---- Sound on (browsers only allow it after a click) ----
// The drums are rendered while the splash screen is up; until they're done there's nothing to play
let sounds = null;
function startAudio() {
  if (!sounds) return false;
  if (ac) { if (ac.state === 'suspended') ac.resume(); return true; }
  ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  kit = makeKit(ac, ac.destination, sounds);
  // The kit was rendered at 48 kHz during the splash; if the sound card runs at another rate, render it again at
  // that rate in the background and swap it in, so the browser doesn't have to resample every hit
  if (ac.sampleRate !== sounds.rate) loadSounds(ac.sampleRate).then((fresh) => refresh(sounds, fresh)).catch(() => {});
  kit.volume.gain.value = ui.volume;
  const split = ac.createChannelSplitter(2), left = ac.createAnalyser(), right = ac.createAnalyser();
  left.fftSize = right.fftSize = 1024;
  kit.volume.connect(split); split.connect(left, 0); split.connect(right, 1);
  viz = meters($('viz'), $('vu'), kit.analyser, left, right);
  applyLevels();
  return true;
}

// ---- Windows ----
const wm = createWM({ taskbarEl: $('tasks'), onClose: (id) => { if (id === 'w-player') { shutDown(); return false; } return true; } });
function setTitle(id, text) {
  const w = wm.wins[id];
  w.el.querySelector('.tb-title').textContent = text;
  w.el.dataset.title = text;
  if (w.task) w.task.lastChild.textContent = text;
}
// Where everything goes the first time (or after Window, Reset Layout)
function defaults(a) {
  const x0 = a.w >= 1100 ? 92 : 8, L = {};
  if (a.w >= 1180) {
    const right = x0 + 462, seqH = Math.min(470, Math.round(a.h * 0.56)), lowY = 10 + seqH + 8, lowH = Math.max(270, a.h - lowY - 8);
    const mixW = Math.min(800, a.w - right - 10 - (a.w - right > 1100 ? 330 : 0));
    L['w-mixer'] = { open: true, x: right, y: lowY, w: mixW, h: lowH, z: 1 };
    if (a.w - right - mixW > 260) L['w-viz'] = { open: true, x: right + mixW + 8, y: lowY, w: a.w - right - mixW - 18, h: lowH, z: 2 };
    L['w-pads'] = { open: true, x: x0, y: 392, z: 3 };
    L['w-seq'] = { open: true, x: right, y: 10, w: a.w - right - 10, h: seqH, z: 4 };
    L['w-player'] = { open: true, x: x0, y: 10, z: 5 };
  } else {
    L['w-pads'] = { open: true, x: Math.max(x0, a.w - 320), y: 60, z: 1 };
    L['w-seq'] = { open: true, x: x0 + 30, y: 200, w: Math.min(760, a.w - x0 - 40), h: Math.min(440, a.h - 210), z: 2 };
    L['w-player'] = { open: true, x: x0, y: 10, z: 3 };
  }
  return L;
}

// ---- Undo: a copy of the beat from before each change ----
const history = { back: [], fwd: [] };
function remember() {
  history.back.push(clone(beat));
  if (history.back.length > 100) history.back.shift();
  history.fwd = [];
}
function travel(from, to, word) {
  if (!from.length) { status('Nothing to ' + word + '!'); return; }
  to.push(clone(beat));
  showLoaded(from.pop());
  status(word === 'undo' ? 'Undid it ^_^' : 'Redid it ^_^');
}
// Put a beat on screen (and in the sequencer, starting over if its time signature changed)
function showLoaded(b) {
  const meterChanged = b.meter !== beat.meter;
  beat = b;
  if (meterChanged) { ui.viewBar = 0; if (seq.on) { seq.step = 0; seq.bar = 0; seq.next = ac.currentTime + 0.05; } buildGrid(); } else paintAll();
  showBeat();
  syncScript(true);
}

// ---- The step grid ----
const grid = $('grid'), chase = $('chase');
const rows = {};
const groupStarts = () => METERS[beat.meter].group.reduce((acc, n) => { acc.push(acc[acc.length - 1] + n); return acc; }, [0]).slice(0, -1);
function buildGrid() {
  const steps = METERS[beat.meter].steps, starts = groupStarts();
  grid.style.setProperty('--steps', steps);
  chase.style.setProperty('--steps', steps);
  chase.innerHTML = Array.from({ length: steps }, (_, s) => '<i class="' + (s && starts.includes(s) ? 'gs' : '') + '"></i>').join('');
  grid.textContent = '';
  KIT.forEach((k, r) => {
    const row = document.createElement('div');
    row.className = 'row';
    row.style.setProperty('--c', 'var(--c' + GROUP[k.id] + ')');
    row.innerHTML = '<i class="row-led"></i><span class="row-name"></span><span class="row-ms">' +
      '<button class="ms" type="button" data-k="m" aria-pressed="false" title="Mute">M</button><button class="ms" type="button" data-k="s" aria-pressed="false" title="Solo">S</button></span><div class="row-steps"></div>';
    const cells = row.querySelector('.row-steps'), list = [];
    for (let s = 0; s < steps; s++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'step' + (s % 4 === 0 ? ' beat' : '') + (s && starts.includes(s) ? ' gs' : '');
      b.dataset.id = k.id; b.dataset.s = s;
      b.tabIndex = r === 0 && s === 0 ? 0 : -1;
      cells.appendChild(b);
      list.push(b);
    }
    grid.appendChild(row);
    rows[k.id] = { row, led: row.querySelector('.row-led'), name: row.querySelector('.row-name'), cells: list, m: row.querySelector('[data-k="m"]'), s: row.querySelector('[data-k="s"]') };
    row.dataset.id = k.id;
  });
  paintAll();
  syncMS();
}
const WORDS = { x: 'loud', o: 'on', g: 'ghost', r: 'roll', t: 'triple roll', R: 'four-hit roll', f: 'flam', '?': 'maybe' };
function paint(id, s) {
  const tr = beat.tracks[id], c = rows[id].cells[s], steps = METERS[beat.meter].steps;
  const ch = tr ? charAt(tr, ui.viewBar, s, steps) : '.';
  const name = KIT.find((k) => k.id === id).name.toLowerCase();
  if (ch === '.' || !CHARS[ch]) { c.removeAttribute('data-v'); c.setAttribute('aria-label', name + ' ' + (s + 1) + ', off'); return; }
  const v = /\d/.test(ch) ? 'd' : ch === '?' ? 'q' : ch;
  c.dataset.v = v;
  if (v === 'd') c.style.setProperty('--o', 0.15 + +ch / 10);
  c.setAttribute('aria-label', name + ' ' + (s + 1) + ', ' + (WORDS[ch] || 'velocity ' + ch));
}
function paintAll() {
  const steps = METERS[beat.meter].steps;
  KIT.forEach((k) => {
    const tr = beat.tracks[k.id];
    rows[k.id].name.innerHTML = k.name + (tr && tr.loop ? '<em>&#8635;' + tr.grids[0].length + '</em>' : tr && tr.grids.length > 1 ? '<em>&times;' + tr.grids.length + '</em>' : '');
    for (let s = 0; s < steps; s++) paint(k.id, s);
  });
  barInfo();
}
// How many different bars the beat has (lists take turns; loops and each() change every bar, so 8 is plenty to look at)
function barCount() {
  let n = 1;
  Object.values(beat.tracks).forEach((t) => { n = Math.max(n, t.loop ? 8 : t.grids.length); });
  if (beat.bass) n = Math.max(n, beat.bass.lines.length);
  return Math.min(8, n);
}
function barInfo() {
  $('barNum').textContent = (ui.viewBar % barCount()) + 1 + '/' + barCount();
  $('seqNote').textContent = beat.file + '  ' + beat.bpm + ' BPM  ' + (METERS[beat.meter].label || beat.meter);
}
$('barPrev').addEventListener('click', () => { if (!seq.on) { ui.viewBar = (ui.viewBar + barCount() - 1) % barCount(); paintAll(); } });
$('barNext').addEventListener('click', () => { if (!seq.on) { ui.viewBar = (ui.viewBar + 1) % barCount(); paintAll(); } });
// Clicking and painting
let painting = null;
grid.addEventListener('pointerdown', (e) => {
  const c = e.target.closest('.step');
  if (!c || e.button !== 0) return;
  const id = c.dataset.id, s = +c.dataset.s, tr = beat.tracks[id];
  const next = CYCLE[tr ? charAt(tr, ui.viewBar, s, METERS[beat.meter].steps) : '.'] || '.';
  remember();
  writeStep(id, s, next);
  painting = next;
  if (c.hasPointerCapture(e.pointerId)) c.releasePointerCapture(e.pointerId);
});
grid.addEventListener('pointerover', (e) => {
  const c = e.target.closest('.step');
  if (!c || painting === null) return;
  const tr = beat.tracks[c.dataset.id];
  if ((tr ? charAt(tr, ui.viewBar, +c.dataset.s, METERS[beat.meter].steps) : '.') !== painting) writeStep(c.dataset.id, +c.dataset.s, painting, true);
});
window.addEventListener('pointerup', () => { if (painting !== null) { painting = null; syncScript(); } });
grid.addEventListener('contextmenu', (e) => {
  const c = e.target.closest('.step');
  if (!c) return;
  e.preventDefault();
  remember();
  writeStep(c.dataset.id, +c.dataset.s, '.');
  syncScript();
});
function writeStep(id, s, ch, quiet) {
  setStep(beat, id, ui.viewBar, s, ch);
  paint(id, s);
  if (!quiet && CHARS[ch] && kit) kit.play(id, ac.currentTime, Math.min(1, CHARS[ch]));
}
grid.addEventListener('keydown', (e) => {
  const c = e.target.closest('.step');
  if (!c) return;
  const id = c.dataset.id, s = +c.dataset.s, r = KIT_IDS.indexOf(id), steps = METERS[beat.meter].steps;
  const move = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
  if (move) {
    const to = rows[KIT_IDS[(r + move[0] + KIT.length) % KIT.length]].cells[(s + move[1] + steps) % steps];
    c.tabIndex = -1; to.tabIndex = 0; to.focus();
  } else if (e.key === ' ' || e.key === 'Enter') {
    const tr = beat.tracks[id];
    remember();
    writeStep(id, s, CYCLE[tr ? charAt(tr, ui.viewBar, s, steps) : '.'] || '.');
    syncScript();
  } else if (e.key === 'Delete' || e.key === 'Backspace') { remember(); writeStep(id, s, '.'); syncScript(); }
  else return;
  e.preventDefault();
  e.stopPropagation();
});

// ---- Mute, solo, levels and pans (the grid and the mixer share them) ----
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('.ms');
  if (!b || !b.closest('[data-id]')) return;
  const id = b.closest('[data-id]').dataset.id, which = b.dataset.k === 'm' ? ui.mute : ui.solo;
  which[id] = !which[id];
  syncMS();
  applyLevels();
});
function syncMS() {
  document.querySelectorAll('[data-id] .ms').forEach((b) => {
    const id = b.closest('[data-id]').dataset.id, on = (b.dataset.k === 'm' ? ui.mute : ui.solo)[id];
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}
const soloing = () => KIT_IDS.some((id) => ui.solo[id]);
const audible = (id) => (soloing() ? !!ui.solo[id] : !ui.mute[id]);
function applyLevels() {
  KIT_IDS.forEach((id) => {
    if (rows[id]) rows[id].row.classList.toggle('is-muted', !audible(id));
    if (kit) { kit.level(id, audible(id) ? (ui.level[id] === undefined ? 1 : ui.level[id]) : 0); if (ui.pan[id] !== undefined) kit.pan(id, ui.pan[id]); }
  });
  if (kit) kit.level('bass', ui.level.bass === undefined ? 1 : ui.level.bass);
}

// ---- The pads ----
const padEls = {};
PAD_LAYOUT.forEach((id) => {
  const k = KIT.find((x) => x.id === id), b = document.createElement('button');
  b.type = 'button';
  b.className = 'pad';
  b.style.setProperty('--c', 'var(--c' + GROUP[id] + ')');
  b.innerHTML = '<b>' + k.name + '</b><kbd>' + k.key.toUpperCase() + '</kbd>';
  b.setAttribute('aria-label', k.name + ' (key ' + k.key.toUpperCase() + ')');
  b.addEventListener('pointerdown', (e) => { if (e.button === 0) { e.preventDefault(); hitPad(id); } });
  b.addEventListener('click', (e) => { if (e.detail === 0) hitPad(id); });
  b.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    menu(e.clientX, e.clientY, [{ label: 'Hit it', act: () => hitPad(id), bold: true }, { sep: true },
      { label: 'Load Sound...', icon: 'open', act: () => pickSound(id) }, { label: 'Use the Original Sound', disabled: !b.classList.contains('is-custom'), act: () => customSound(id, null) },
      { sep: true }, { label: 'Pad Properties...', act: () => msg('Pad Properties', 'info', '<p><b>' + k.name + '</b></p><p>Sensitivity: Yes<br>Velocity: Fast<br>Bounciness: 11<br>Feelings: hurt when you hit it too hard :(</p>') }]);
  });
  // Drop a sound file on a pad to play that instead
  b.addEventListener('dragover', (e) => { e.preventDefault(); b.classList.add('is-drop'); });
  b.addEventListener('dragleave', () => b.classList.remove('is-drop'));
  b.addEventListener('drop', (e) => { e.preventDefault(); b.classList.remove('is-drop'); if (e.dataTransfer.files[0]) customSound(id, e.dataTransfer.files[0]); });
  $('pads').appendChild(b);
  padEls[id] = b;
});
// Your own sounds: decoded by the browser (WAV, MP3, OGG, whatever it can read), kept until the page closes
const filePick = Object.assign(document.createElement('input'), { type: 'file', accept: 'audio/*,.wav,.mp3,.ogg,.aif,.aiff,.flac' });
function pickSound(id) {
  filePick.onchange = () => { if (filePick.files[0]) customSound(id, filePick.files[0]); filePick.value = ''; };
  filePick.click();
}
async function customSound(id, file) {
  if (!startAudio()) return;
  const name = KIT.find((k) => k.id === id).name, pad = padEls[id];
  if (!file) { kit.load(id, null); pad.classList.remove('is-custom'); pad.title = ''; hitPad(id); toast(name + ' is back to normal ^_^'); return; }
  try {
    const buffer = await ac.decodeAudioData(await file.arrayBuffer());
    kit.load(id, buffer);
    pad.classList.add('is-custom');
    pad.title = name + ': ' + file.name;
    hitPad(id);
    toast('Loaded ' + file.name + ' onto the ' + name + ' pad!! :D');
  } catch (err) {
    msg('DrumKitty', 'warn', '<p>DrumKitty can\'t read <b>' + esc(file.name) + '</b> :(</p><p>Try a .wav or an .mp3!!</p>');
  }
}
const horns = [];
function hitPad(id) {
  if (!startAudio()) return;
  kit.play(id, ac.currentTime, 1);
  flash(id);
  if (ui.rec && seq.on) { record(id); syncScriptSoon(); }
  ui.hits++;
  $('sbHits').textContent = ui.hits + ' hit' + (ui.hits === 1 ? '' : 's') + (ui.hits % 100 === 0 ? '!!! w00t' : '');
  if (navigator.vibrate) try { navigator.vibrate(id === 'kick' || id === 'boom' ? 18 : 8); } catch (err) { /* phones only */ }
  if (id === 'horn') {
    horns.push(performance.now());
    if (horns.length > 5) horns.shift();
    if (horns.length === 5 && horns[4] - horns[0] < 3000) { assistant.say('ok thats enough airhorn lol'); horns.length = 0; }
  }
  if (id === 'bell') status('Downloading more cowbell... ' + (90 + Math.floor(Math.random() * 10)) + '%');
}
const flashTimers = {};
function flash(id) {
  const els = [rows[id] && rows[id].led, padEls[id], document.querySelector('.strip[data-id="' + id + '"] .strip-led')].filter(Boolean);
  els.forEach((el) => el.classList.add('is-hit'));
  clearTimeout(flashTimers[id]);
  flashTimers[id] = setTimeout(() => els.forEach((el) => el.classList.remove('is-hit')), 90);
}

// ---- The sequencer: each sixteenth scheduled a little ahead on the audio clock ----
const seq = { on: false, bar: 0, step: 0, next: 0, timer: 0, compiled: [], plan: null, recent: [] };
const at = (t, fn) => setTimeout(fn, Math.max(0, (t - ac.currentTime) * 1000));
function tick() {
  const steps = METERS[beat.meter].steps;
  while (seq.next < ac.currentTime + 0.12) {
    const s = seq.step, t0 = seq.next, sd = sixteenth(beat.bpm);
    if (s === 0) {
      seq.plan = fillFor(beat, seq.bar);
      seq.compiled = compileBar(beat, seq.bar, { fills: ui.fills, plan: seq.plan, humanize: ui.humanize });
      const bar = seq.bar, plan = ui.fills ? seq.plan : null;
      at(t0, () => barUI(bar, plan));
    }
    for (const e of inStep(seq.compiled, s)) {
      const t = t0 + (e.pos - s) * sd + e.ms / 1000;
      if (e.kind === 'bass') { if (ui.bass && beat.bass) kit.bass(t, e.midi, e.dur * sd - 0.02, beat.bass); continue; }
      kit.play(e.kind, t, e.v, e.len ? e.len * sd : undefined);
      if (rows[e.kind]) at(t, () => flash(e.kind));
    }
    seq.recent.push({ bar: seq.bar, s, t: t0 });
    if (seq.recent.length > 64) seq.recent.shift();
    const bar = seq.bar;
    at(t0, () => stepUI(bar, s));
    seq.step = (s + 1) % steps;
    if (seq.step === 0) seq.bar++;
    seq.next += sd;
  }
}
function play() {
  if (!startAudio() || seq.on) return;
  seq.on = true; seq.bar = 0; seq.step = 0; seq.recent = [];
  seq.next = ac.currentTime + 0.08;
  kit.resetGlide();
  tick();
  seq.timer = setInterval(tick, 25);
  $('play').setAttribute('aria-pressed', 'true');
  lcd('status', ui.rec ? 'REC' : 'PLAY');
  if (!ui.said.play) { ui.said.play = 1; setTimeout(() => assistant.say('yay it works!! now click some squares while it plays ^_^'), 3500); }
}
function stop() {
  seq.on = false;
  clearInterval(seq.timer);
  $('play').setAttribute('aria-pressed', 'false');
  ui.viewBar = 0;
  stepUI(0, -1);
  barUI(0, null);
  lcd('status', 'STOP');
  lcd('bar', '01.1');
}
function barUI(bar, plan) {
  if (!seq.on) plan = null;
  const was = ui.viewBar;
  ui.viewBar = seq.on ? bar : ui.viewBar;
  if (was % barCount() !== ui.viewBar % barCount() || Object.values(beat.tracks).some((t) => t.loop)) paintAll(); else barInfo();
  [...chase.children].forEach((c, s) => c.classList.toggle('is-fill', !!plan && !plan.small && s >= plan.from));
  if (seq.on) lcd('status', plan && !plan.small ? 'FILL!' : ui.rec ? 'REC' : 'PLAY');
}
let nowCol = -1;
function stepUI(bar, s) {
  if (nowCol >= 0) { KIT_IDS.forEach((id) => { const c = rows[id].cells[nowCol]; if (c) c.classList.remove('is-now'); }); if (chase.children[nowCol]) chase.children[nowCol].classList.remove('is-now'); }
  nowCol = s;
  if (s < 0) return;
  KIT_IDS.forEach((id) => { const c = rows[id].cells[s]; if (c) c.classList.add('is-now'); });
  if (chase.children[s]) chase.children[s].classList.add('is-now');
  let n = 0;
  groupStarts().forEach((st, i) => { if (s >= st) n = i; });
  lcd('bar', pad2((bar % 99) + 1) + '.' + (n + 1));
}
function record(id) {
  const now = ac.currentTime - (ac.outputLatency || 0);
  let best = null;
  seq.recent.forEach((r) => { if (!best || Math.abs(r.t - now) < Math.abs(best.t - now)) best = r; });
  if (!best) return;
  setStep(beat, id, best.bar, best.s, 'x');
  if (best.bar % barCount() === ui.viewBar % barCount()) paint(id, best.s);
}

// ---- The LCD ----
const JOKES = ['DO NOT TURN OFF UR COMPUTER', 'U HAVE 0 NEW MESSAGES', 'NOW WITH 40% MORE COWBELL', 'Y2K COMPLIANT', 'BEST VIEWED AT 800X600',
  'SIGN MY GUESTBOOK!!', '0 SAMPLES HARMED', 'REMEMBER 2 DEFRAG', 'PHAT BEATS LOADING', 'RAWR XD', 'BRB', 'THIS IS TEH BEST DRUM MACHINE EVER'];
// The BPM is padded to the three digits of its unlit "888" behind it
function lcd(what, value) { $({ bpm: 'lcdBpm', bar: 'lcdBar', meter: 'lcdMeter', status: 'lcdStatus' }[what]).textContent = what === 'bpm' ? String(value).padStart(3, ' ') : value; }
function marquee() {
  const m = METERS[beat.meter];
  const text = '*** ' + beat.name.toUpperCase() + ' *** ' + beat.file + ' *** ' + (m.label || beat.meter) + ' @ ' + beat.bpm + ' BPM *** ' +
    JOKES[Math.floor(Math.random() * JOKES.length)] + ' ***';
  $('lcdMarquee').textContent = text;
  $('lcdMarquee').parentElement.style.setProperty('--marquee', Math.max(10, text.length * 0.2) + 's');
}
function showBeat() {
  setTitle('w-seq', 'Step Sequencer - ' + beat.file);
  document.title = 'DrumKitty 2003 - ' + beat.file;
  lcd('bpm', beat.bpm);
  lcd('meter', METERS[beat.meter].label || beat.meter);
  tempoKnob.set(beat.bpm);
  swingKnob.set(beat.swing || 0);
  $('meter').value = beat.meter;
  barInfo();
  marquee();
}
function loadBeat(b, note) {
  remember();
  ui.viewBar = 0;
  showLoaded(clone(b));
  if (note) toast(note);
}

// ---- Tap tempo: tap T (or the BPM on the display) along with the music ----
const taps = [];
function tap() {
  const now = performance.now();
  if (taps.length && now - taps[taps.length - 1] > 2000) taps.length = 0;
  taps.push(now);
  if (taps.length > 6) taps.shift();
  lcd('status', 'TAP');
  if (taps.length < 3) { status('Keep tapping...'); return; }
  const bpm = Math.round(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1)));
  if (bpm < 40 || bpm > 260) return;
  if (taps.length === 3) remember();
  beat.bpm = bpm;
  tempoKnob.set(bpm); lcd('bpm', bpm); barInfo(); syncScriptSoon();
  status('Tapped tempo: ' + bpm + ' BPM');
  clearTimeout(tap.t);
  tap.t = setTimeout(() => lcd('status', seq.on ? 'PLAY' : 'READY'), 1500);
}
$('lcdBpm').parentElement.addEventListener('click', tap);
$('lcdBpm').parentElement.title = 'Click along to the beat to set the tempo (or press T)';

// ---- Knobs and switches ----
const tempoKnob = knob({ label: 'TEMPO', min: 40, max: 260, value: beat.bpm, step: 1, format: (v) => String(v), onChange: (v) => {
  beat.bpm = v; lcd('bpm', v); barInfo(); syncScriptSoon();
  if (v > 200 && !ui.said.fast) { ui.said.fast = 1; assistant.say('whoa slow down!! o_O'); }
} });
const swingKnob = knob({ label: 'SWING', min: 0, max: 0.6, value: beat.swing, step: 0.01, format: (v) => Math.round(v * 100) + '%', onChange: (v) => { beat.swing = v; syncScriptSoon(); } });
const humanKnob = knob({ label: 'HUMAN', min: 0, max: 1, value: ui.humanize, step: 0.05, format: (v) => Math.round(v * 100) + '%', onChange: (v) => { ui.humanize = v; } });
const volKnob = knob({ label: 'VOLUME', min: 0, max: 1, value: ui.volume, step: 0.01, format: (v) => Math.round(v * 100) + '%', onChange: (v) => setVolume(v) });
[tempoKnob, swingKnob, humanKnob, volKnob].forEach((k) => $('knobs').appendChild(k.el));
function setVolume(v, from) {
  ui.volume = v;
  if (kit) kit.volume.gain.setTargetAtTime($('volMute').checked ? 0 : v, ac.currentTime, 0.02);
  if (from !== 'knob') volKnob.set(v);
  if (from !== 'tray') $('volSlider').value = Math.round(v * 100);
  const master = document.querySelector('.strip.master .fader');
  if (master && from !== 'mixer') master.value = Math.round(v * 100);
}
Object.entries(METERS).forEach(([k, m]) => { const o = document.createElement('option'); o.value = k; o.textContent = m.label || k; $('meter').appendChild(o); });
$('meter').addEventListener('change', (e) => {
  remember();
  refit(beat, e.target.value);
  ui.viewBar = 0;
  if (seq.on) { seq.step = 0; seq.bar = 0; seq.next = ac.currentTime + 0.05; }
  buildGrid();
  showBeat();
  syncScript(true);
  if (e.target.value === '15/8') assistant.say('7½/BANANA?? bold choice :3');
});
function setToggle(key, on) {
  ui[key] = on;
  $({ fills: 'fills', bass: 'bassBtn' }[key]).setAttribute('aria-pressed', on ? 'true' : 'false');
  $({ fills: 'optFills', bass: 'optBass' }[key]).checked = on;
}
$('fills').addEventListener('click', () => setToggle('fills', !ui.fills));
$('bassBtn').addEventListener('click', () => setToggle('bass', !ui.bass));
$('play').addEventListener('click', () => (seq.on ? stop() : play()));
$('stop').addEventListener('click', stop);
function setRec(on) {
  if (on && !ui.rec) remember();
  ui.rec = on;
  $('rec').setAttribute('aria-pressed', on ? 'true' : 'false');
  $('padRec').setAttribute('aria-pressed', on ? 'true' : 'false');
  if (on && !seq.on) play();
  lcd('status', on ? 'REC' : seq.on ? 'PLAY' : 'READY');
}
$('rec').addEventListener('click', () => setRec(!ui.rec));
$('padRec').addEventListener('click', () => setRec(!ui.rec));

// ---- The mixer: a strip per drum, the bass, and the master ----
function buildMixer() {
  const mx = $('mixer');
  const strip = (id, name, master) => {
    const el = document.createElement('div');
    el.className = 'strip' + (master ? ' master' : '');
    el.dataset.id = id;
    el.style.setProperty('--c', GROUP[id] ? 'var(--c' + GROUP[id] + ')' : '#fff');
    const top = master || id === 'bass' ? '<i class="strip-led" style="visibility:hidden"></i>' : '<i class="strip-led"></i>';
    el.innerHTML = '<small>' + name + '</small>' + top + '<span class="pan-slot"></span><input class="fader" type="range" min="0" max="120" step="1" aria-label="' + name + ' level" /><output></output>' +
      (KIT_IDS.includes(id) ? '<span class="ms-row"><button class="ms" type="button" data-k="m" title="Mute">M</button><button class="ms" type="button" data-k="s" title="Solo">S</button></span>' : '<span class="ms-row" style="height:15px"></span>');
    const fader = el.querySelector('.fader'), out = el.querySelector('output');
    const show = (v) => { out.textContent = id === 'bell' && v >= 1.1 ? '11' : (Math.round(v * 100) / 10).toFixed(v >= 1 ? 0 : 1); };
    if (master) {
      fader.max = 100; fader.value = Math.round(ui.volume * 100); out.textContent = fader.value;
      fader.addEventListener('input', () => { setVolume(fader.value / 100, 'mixer'); out.textContent = fader.value; });
    } else {
      const v0 = ui.level[id] === undefined ? 1 : ui.level[id];
      fader.value = Math.round(v0 * 100); show(v0);
      fader.addEventListener('input', () => { ui.level[id] = fader.value / 100; show(ui.level[id]); applyLevels(); });
      if (id !== 'bass') {
        const p = knob({ label: 'PAN', min: -1, max: 1, value: ui.pan[id] === undefined ? PANS[id] || 0 : ui.pan[id], step: 0.05, format: (v) => v.toFixed(2), onChange: (v) => { ui.pan[id] = v; if (kit) kit.pan(id, v); } });
        p.el.title = 'Pan (double-click to center... well, to where it started)';
        el.querySelector('.pan-slot').appendChild(p.el);
      }
    }
    mx.appendChild(el);
  };
  KIT.forEach((k) => strip(k.id, k.name.replace(' HAT', '').replace('COWBELL', 'C.BELL'), false));
  strip('bass', 'BASS', false);
  strip('master', 'MASTER', true);
  syncMS();
}

// ---- The keyboard ----
window.addEventListener('keydown', (e) => {
  if (!$('modal').hidden) { if (e.key === 'Escape') closeDialog(); return; }
  if (e.key === 'Escape') { closeMenus(); closeStart(); assistant.hide(); return; }
  const typing = e.target.closest && e.target.closest('input, select, textarea');
  if ((e.ctrlKey || e.metaKey) && !e.altKey) {
    if (e.key === 's') { e.preventDefault(); ACTIONS.save(); }
    if (e.key === 'o') { e.preventDefault(); wm.open('w-lib'); }
    if (!typing && (e.key === 'z' || e.key === 'y' || e.key === 'Z')) { e.preventDefault(); ACTIONS[e.key === 'z' ? 'undo' : 'redo'](); }
    return;
  }
  if (typing || e.altKey || !$('splash').hidden) return;
  if (e.key === ' ' && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); seq.on ? stop() : play(); return; }
  if (e.key === 't' && !e.repeat) { tap(); return; }
  const k = KIT.find((x) => x.key === e.key.toLowerCase());
  if (k) { e.preventDefault(); if (!e.repeat) hitPad(k.id); }
});

// ---- Menus ----
document.querySelectorAll('.menu').forEach((m) => {
  m.querySelector('.menu-btn').addEventListener('click', (e) => { e.stopPropagation(); const open = !m.classList.contains('is-open'); closeMenus(); m.classList.toggle('is-open', open); });
  m.addEventListener('pointerenter', () => { if (document.querySelector('.menu.is-open') && !m.classList.contains('is-open')) { closeMenus(); m.classList.add('is-open'); } });
});
function closeMenus() { document.querySelectorAll('.menu.is-open').forEach((m) => m.classList.remove('is-open')); }
document.addEventListener('click', (e) => {
  const item = e.target.closest && e.target.closest('[data-act]');
  if (!e.target.closest || !e.target.closest('.menu')) closeMenus();
  if (!item) return;
  closeMenus();
  closeStart();
  const act = item.dataset.act;
  if (act.startsWith('w:')) wm.open(act.slice(2)); else ACTIONS[act]();
});

// ---- Dialogs: a message box at a time ----
let dialogReturn = null;
function dialog(title, icon, body, onOpen) {
  dialogReturn = document.activeElement;
  $('dialogTitle').textContent = title;
  $('dialogIcon').innerHTML = ICONS.kitty16;
  $('dialogBody').innerHTML = body;
  fillIcons($('dialogBody'));
  $('modal').hidden = false;
  if (onOpen) onOpen();
  const first = $('dialogBody').querySelector('[data-default]') || $('dialogBody').querySelector('input, button');
  if (first) first.focus();
}
// A message box: an icon, some words, some buttons ([label, action]; the first is the default)
function msg(title, icon, text, buttons) {
  buttons = buttons || [['OK', null]];
  dialog(title, icon, '<div class="msg">' + (icon ? '<span data-icon="' + icon + '"></span>' : '') + '<div>' + text + '</div></div><div class="dialog-buttons">' +
    buttons.map((b, i) => '<button class="btn" type="button" data-b="' + i + '"' + (i ? '' : ' data-default') + '>' + b[0] + '</button>').join('') + '</div>', () => {
    $('dialogBody').querySelectorAll('[data-b]').forEach((btn) => btn.addEventListener('click', () => { closeDialog(true); const f = buttons[+btn.dataset.b][1]; if (f) f(); }));
  });
}
let busy = false;
function closeDialog(force) {
  if ($('modal').hidden || (busy && !force)) return;
  $('modal').hidden = true;
  if (dialogReturn && dialogReturn.focus && document.contains(dialogReturn)) dialogReturn.focus();
}
$('modal').addEventListener('click', (e) => { if (e.target.closest('[data-close-dialog]')) closeDialog(); });

// ---- Everything the menus can do ----
const ACTIONS = {
  new: () => loadBeat(PRESETS.find((p) => p.file === 'untitled.mew'), 'New beat!! The world is ur cowbell :3'),
  save: saveAs,
  library: () => wm.open('w-lib'),
  share, burn: burnDialog, shutdown: shutDown,
  clear: () => { remember(); beat.tracks = {}; delete beat.events; delete beat.each; buildGrid(); syncScript(true); toast('Pattern cleared. The bass stays. The bass always stays.'); },
  lucky,
  double: () => {
    remember();
    const steps = METERS[beat.meter].steps;
    beat.tracks.hat = toTrack(Array.from({ length: steps }, (_, s) => (s % 4 === 0 ? 'x' : s % 2 === 0 ? 'o' : 'g')).join(''));
    paintAll(); syncScript(true);
    toast('Hats in double time. Hold on 2 ur hat!!');
  },
  undo: () => travel(history.back, history.fwd, 'undo'),
  redo: () => travel(history.fwd, history.back, 'redo'),
  tap,
  defrag, cascade: () => wm.cascade(), tile: () => wm.tile(), desktop: () => wm.showDesktop(),
  resetLayout: () => { wm.reset(defaults); toast('Windows put back where they started ^_^'); },
  tip: tipOfTheDay,
  keys: () => msg('Keyboard Shortcuts', 'info', '<table>' + [
    ['Space', 'Play / Stop'], ['1 2 3 4', 'Ride, 808, Scratch, AIRHORN'], ['Q W E R', 'Toms and Crash'], ['A S D F', 'Hats, Shaker, Cowbell'],
    ['Z X C V', 'Kick, Snare, Clap, Rim'], ['T', 'Tap tempo (tap along!!)'], ['Ctrl+Z / Ctrl+Y', 'Undo / Redo'], ['Ctrl+S', 'Save As'], ['Ctrl+O', 'My Beats'], ['Arrow keys', 'Move around the grid'], ['Enter / Delete', 'Change / clear a step']
  ].map((r) => '<tr><td><kbd>' + r[0] + '</kbd></td><td>' + r[1] + '</td></tr>').join('') + '</table>'),
  about: () => msg('About DrumKitty', 'kitty', '<p><b>DrumKitty 2003</b><br>Version 2.0.3 (Build 1337)</p><p>Thank u for registering!! :D</p>' +
    '<p>This product is licensed to:<br><b>YOU</b></p><p>Physical memory available to DrumKitty: like a lot<br>Samples used: 0 (it\'s all math!!)</p>' +
    '<div class="badges"><span class="badge b1">DRUMKITTY<br><b>POWERED</b></span><span class="badge b2">MADE WITH<br><b>NOTEPAD</b></span></div>'),
  web: () => msg('DrumKitty on the Web', 'warn', '<p>This feature requires Internet Explorer 5.5 or later.</p><p>You appear to be using: <b>a browser</b>.</p><p>Click OK to give up.</p>'),
  update: checkUpdates,
  scriptRevert: () => { syncScript(true); scriptStatus('Back to how the beat is. ^_^'); },
  scriptHelp: () => msg('How to write a beat', 'info', '<p>One line per thing. Like this:</p><pre style="margin:0;font:11px \'Lucida Console\',monospace">bpm: 120\nmeter: 4/4\nkick:  x...|....|x...|....\nsnare: ....|x...|....|x...\nhat:   x.o.|x.o.|x.o.|x.o.\nbell:  x.. loop\nbass:  c...|....|g...|....\nevent: 10.5 tomHi 0.8</pre>' +
    '<p style="margin-top:8px">x = loud, o = normal, g = ghost, 1-9 = exact, r t R = rolls, f = flam, ? = maybe, . = nothing. Put a comma between grids to make it change every bar. Add nudge=8 to make a drum lazy, gain=0.5 to make it quiet.</p>')
};

// ---- I'm Feeling Lucky: a random beat in the current time signature ----
let luckyN = 0;
function lucky() {
  const m = METERS[beat.meter], steps = m.steps, starts = groupStarts(), r = Math.random;
  const g = (fn) => Array.from({ length: steps }, (_, s) => fn(s)).join('');
  const back = new Set();
  m.group.forEach((n, i) => { if (n >= 8) back.add(starts[i] + n / 2); else if (i % 2) back.add(starts[i]); });
  const kick = g((s) => (starts.includes(s) && !back.has(s) ? 'x' : s % 2 === 0 && !back.has(s) && r() < 0.2 ? 'o' : '.'));
  const tracks = { kick, snare: g((s) => (back.has(s) ? 'x' : r() < 0.07 ? 'g' : '.')), hat: g((s) => (s % 2 === 0 ? (s % 4 === 0 ? 'x' : 'o') : r() < 0.25 ? 'g' : r() < 0.06 ? 'r' : '.')) };
  ['rim', 'shaker', 'bell', 'clap', 'tomLo', 'scratch', 'open'].sort(() => r() - 0.5).slice(0, 2)
    .forEach((id) => { tracks[id] = euclid(2 + Math.floor(r() * 5), steps, Math.floor(r() * steps), 'o'); });
  if (r() < 0.2) tracks.horn = g((s) => (s === steps - 2 ? 'x' : '.'));
  const root = 'cdefga'[Math.floor(r() * 6)];
  const def = { file: 'lucky_beat_' + pad2(++luckyN) + '.mew', name: 'Lucky Beat #' + luckyN, bpm: beat.bpm, meter: beat.meter, swing: r() < 0.4 ? 0.15 : 0, tracks: {} };
  Object.keys(tracks).forEach((id) => { def.tracks[id] = toTrack(tracks[id]); });
  def.bass = { lines: [kick.replace(/[xo]/g, root)], type: r() < 0.4 ? '808' : 'synth', glide: false, wobble: 0 };
  loadBeat(def, 'Here\'s a random beat!! Results may vary lol');
}

// ---- Save As, Send to Friend ----
function savedBeats() { try { return JSON.parse(store.get('dk-saved', '[]')) || []; } catch (err) { return []; } }
function saveAs() {
  const name = /^(untitled|from_a_friend)\.mew$/.test(beat.file) ? 'my_beat_FINAL.mew' : beat.file.replace(/\.mew$/, '_v2.mew');
  dialog('Save As', 'save', '<p>Save in: <b>My Beats</b></p><p><label>File name:<br><input id="saveName" maxlength="60"></label></p><p>Save as type: DrumKitty Beat (*.mew)</p>' +
    '<div class="dialog-buttons"><button class="btn" type="button" id="saveGo">Save</button><button class="btn" type="button" data-close-dialog>Cancel</button></div>', () => {
    const input = $('saveName');
    input.value = name;
    setTimeout(() => input.select());
    const go = () => {
      let file = input.value.trim().replace(/[^\w.()\- ]/g, '') || 'untitled';
      if (!/\.mew$/.test(file)) file += '.mew';
      const doSave = () => {
        beat.file = file;
        beat.name = file.replace(/\.mew$/, '').replace(/_/g, ' ');
        const saved = savedBeats().filter((s) => s.file !== file);
        saved.unshift({ file, code: encode(beat) });
        store.set('dk-saved', JSON.stringify(saved.slice(0, 50)));
        showBeat(); fillLibrary(); syncScript(true);
        toast('Saved ' + file + '!! :D');
      };
      if (savedBeats().some((s) => s.file === file)) msg('Confirm Save As', 'warn', '<p>' + esc(file) + ' already exists.</p><p>Do you want to replace it?</p>', [['Yes', doSave], ['No', saveAs]]);
      else { closeDialog(true); doSave(); }
    };
    $('saveGo').addEventListener('click', go);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  });
}
async function share() {
  const url = location.origin + location.pathname + '#beat=' + encode(beat);
  try { await navigator.clipboard.writeText(url); toast('Link copied 2 ur clipboard!! Paste it in AIM :D'); }
  catch (err) {
    dialog('Send to a Friend', 'send', '<p>Copy this link and send it 2 a friend:</p><input id="shareUrl" readonly><div class="dialog-buttons"><button class="btn" type="button" data-close-dialog>OK</button></div>', () => {
      $('shareUrl').value = url; setTimeout(() => $('shareUrl').select());
    });
  }
}

// ---- Burn to CD: a real WAV, a pretend CD ----
function burnDialog() {
  dialog('Burn to CD', 'burn', '<div class="cd" id="cd"></div><p>How many bars do u want on the CD?</p>' +
    '<p><label><input type="radio" name="bars" value="4"> 4</label> &nbsp; <label><input type="radio" name="bars" value="8" checked> 8</label> &nbsp; <label><input type="radio" name="bars" value="16"> 16</label></p>' +
    '<div class="blocks"><div id="burnBlocks"></div></div><p class="burn-status" id="burnStatus" style="margin-top:6px">Insert a blank CD-R and click Burn.</p>' +
    '<div class="dialog-buttons"><button class="btn" type="button" id="burnGo">Burn!</button><button class="btn" type="button" data-close-dialog>Cancel</button></div>', () => {
    $('burnGo').addEventListener('click', burn);
  });
}
async function burn() {
  if (busy) return;
  busy = true;
  document.body.classList.add('is-busy');
  const bars = +document.querySelector('input[name="bars"]:checked').value;
  $('burnGo').disabled = true;
  $('cd').classList.add('is-spinning');
  lcd('status', 'BURN');
  const lines = ['Spinning up the laser...', 'Burning at 4x...', 'Writing track 1 of 1...', 'Closing session...', 'Almost done!! Don\'t touch the mouse.'];
  let n = 0;
  const blocks = $('burnBlocks');
  const timer = setInterval(() => { if (n < 30) blocks.insertAdjacentHTML('beforeend', '<i></i>'); $('burnStatus').textContent = lines[Math.min(4, Math.floor(n / 6))]; n++; }, 90);
  const levels = {};
  KIT_IDS.forEach((id) => { levels[id] = audible(id) ? (ui.level[id] === undefined ? 1 : ui.level[id]) : 0; });
  try {
    const playing = ui.bass ? beat : Object.assign(clone(beat), { bass: undefined });
    const [blob] = await Promise.all([render(playing, bars, { fills: ui.fills, humanize: ui.humanize, levels, sounds }), new Promise((r) => setTimeout(r, 2800))]);
    clearInterval(timer);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = beat.file.replace(/\.mew$/, '') + '_FINAL_v2.wav';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    $('burnStatus').textContent = 'Done!! Write ' + a.download + ' on it in Sharpie :D';
  } catch (err) {
    clearInterval(timer);
    $('burnStatus').textContent = 'Buffer underrun!! The CD is now a coaster :( (' + err.message + ')';
  }
  $('cd').classList.remove('is-spinning');
  document.body.classList.remove('is-busy');
  busy = false;
  lcd('status', seq.on ? 'PLAY' : 'READY');
}

// ---- NUDGE!: the window shakes and the drummer throws in a fill, right now ----
$('nudge').addEventListener('click', () => {
  if (!startAudio()) return;
  const w = $('w-player');
  w.animate([{ translate: '0 0' }, { translate: '-6px 2px' }, { translate: '7px -2px' }, { translate: '-5px -2px' }, { translate: '5px 2px' }, { translate: '0 0' }], { duration: 400, easing: 'steps(10)' });
  const kinds = Object.keys(FILLS).filter((k) => k !== 'soft');
  const fill = FILLS[kinds[Math.floor(Math.random() * kinds.length)]](8, Math.random), sd = sixteenth(beat.bpm), t0 = ac.currentTime + 0.03;
  fill.ev.forEach((e) => { const t = t0 + Math.max(0, e[0]) * sd; kit.play(e[1], t, e[2], e[1] === 'swell' ? 8 * sd : undefined); if (rows[e[1]]) at(t, () => flash(e[1])); });
  status('You have just sent a Nudge!');
});
$('burn').addEventListener('click', burnDialog);
$('share').addEventListener('click', share);

// ---- Beat Script: the beat as text, both ways ----
const script = $('script');
let scriptTimer = 0;
function scriptStatus(t) { $('scriptStatus').textContent = t; }
function syncScript(force) {
  if (!force && document.activeElement === script) return;
  script.value = toScript(beat);
}
let syncTimer = 0;
function syncScriptSoon() { clearTimeout(syncTimer); syncTimer = setTimeout(() => syncScript(), 300); }
script.addEventListener('input', () => {
  clearTimeout(scriptTimer);
  scriptTimer = setTimeout(() => {
    const { beat: b, errors } = fromScript(script.value, beat);
    if (errors.length) { scriptStatus('Line ' + errors[0].line + ': ' + errors[0].msg + ' :(' + (errors.length > 1 ? '  (+' + (errors.length - 1) + ' more)' : '')); return; }
    remember();
    const meterChanged = b.meter !== beat.meter;
    beat = b;
    if (meterChanged) { ui.viewBar = 0; buildGrid(); } else paintAll();
    showBeat();
    scriptStatus('Applied ^_^');
  }, 350);
});
const caret = () => { const before = script.value.slice(0, script.selectionStart).split('\n'); $('scriptPos').textContent = 'Ln ' + before.length + ', Col ' + (before[before.length - 1].length + 1); };
script.addEventListener('keyup', caret);
script.addEventListener('click', caret);
script.addEventListener('blur', () => syncScript());

// ---- The library and the trash ----
let libSel = 0;
function fillLibrary() {
  const list = $('libList'), saved = savedBeats();
  const item = (key, file, note) => '<button class="lib-item" type="button" role="option" data-i="' + key + '"><span>' + ICONS.new + '</span><b>' + esc(file) + '</b><small>' + note + '</small></button>';
  list.innerHTML = '<div class="lib-group">Sample Beats</div>' + PRESETS.map((p, i) => item('p' + i, p.file, p.bpm + ' bpm')).join('') +
    '<div class="lib-group">My Beats</div>' + (saved.length ? saved.map((s, i) => item('s' + i, s.file, '')).join('') : '<div class="lib-item" style="color:var(--lo)">(nothing here yet. File &gt; Save As!!)</div>');
  $('libCount').textContent = (PRESETS.length + saved.length) + ' object(s)        1.44 MB free';
  select(Math.min(libSel, list.querySelectorAll('button.lib-item').length - 1));
}
function select(i, listEl) {
  const items = [...(listEl || $('libList')).querySelectorAll('button.lib-item')];
  libSel = Math.max(0, i);
  items.forEach((b, k) => b.setAttribute('aria-selected', k === libSel ? 'true' : 'false'));
  return items[libSel];
}
function openItem(item) {
  const key = item.dataset.i;
  if (key[0] === 'p') { const p = PRESETS[+key.slice(1)]; loadBeat(p, 'Opened ' + p.file); return; }
  const s = savedBeats()[+key.slice(1)], b = s && decode(s.code);
  if (b) { b.file = s.file; loadBeat(b, 'Opened ' + s.file); } else msg('DrumKitty', 'warn', '<p>The file is corrupted. Blame the 56k modem :(</p>');
}
$('libList').addEventListener('click', (e) => { const b = e.target.closest('button.lib-item'); if (b) select([...$('libList').querySelectorAll('button.lib-item')].indexOf(b)); });
$('libList').addEventListener('dblclick', (e) => { const b = e.target.closest('button.lib-item'); if (b) openItem(b); });
$('libList').addEventListener('keydown', (e) => {
  const items = $('libList').querySelectorAll('button.lib-item');
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); select(Math.min(items.length - 1, libSel + (e.key === 'ArrowDown' ? 1 : -1))).scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') { e.preventDefault(); openItem(items[libSel]); }
});
$('libList').addEventListener('contextmenu', (e) => {
  const b = e.target.closest('button.lib-item');
  if (!b) return;
  e.preventDefault();
  select([...$('libList').querySelectorAll('button.lib-item')].indexOf(b));
  const key = b.dataset.i;
  menu(e.clientX, e.clientY, [
    { label: 'Open', bold: true, act: () => openItem(b) },
    { label: 'Delete', icon: 'trash', disabled: key[0] !== 's', act: () => msg('Confirm File Delete', 'warn', '<p>Are you sure you want to send \'' + esc(b.querySelector('b').textContent) + '\' to the Trash Can?</p>', [['Yes', () => {
      const saved = savedBeats(); saved.splice(+key.slice(1), 1); store.set('dk-saved', JSON.stringify(saved)); fillLibrary();
    }], ['No', null]]) },
    { sep: true },
    { label: 'Properties', act: () => msg(b.querySelector('b').textContent + ' Properties', 'info', '<p>Type: DrumKitty Beat<br>Size: 1.44 MB (lol jk, like 400 bytes)<br>Attributes: Cute :3</p>') }
  ]);
});
// The Trash Can: two terrible beats, restorable at your own risk
const TRASH = [
  { file: 'my_first_beat_BAD.mew', beat: { file: 'my_first_beat_BAD.mew', name: 'My First Beat (Bad)', bpm: 133, meter: '4/4', swing: 0, tracks: { kick: toTrack('x.x..xx.x...xx.x'), snare: toTrack('.x...x.xx.x..x..'), horn: toTrack('...x.......x....'), bell: toTrack('xxxxxxxxxxxxxxxx') } } },
  { file: 'cowbell_overdose.mew', beat: { file: 'cowbell_overdose.mew', name: 'Cowbell Overdose', bpm: 118, meter: '4/4', swing: 0.1, tracks: { kick: toTrack('x...x...x...x...'), snare: toTrack('....x.......x...'), bell: toTrack('rxrxrxrxrxrxrxrx') } } }
];
let trashEmpty = false;
function fillTrash() {
  $('trashList').innerHTML = trashEmpty ? '<div class="lib-item" style="color:var(--lo)">The Trash Can is empty :(</div>' :
    TRASH.map((t, i) => '<button class="lib-item" type="button" role="option" data-t="' + i + '"><span>' + ICONS.new + '</span><b>' + t.file + '</b><small>deleted 2003</small></button>').join('');
  wm.wins['w-trash'].el.querySelector('.tb-title').textContent = 'Trash Can' + (trashEmpty ? '' : ' (2 items)');
}
let trashSel = 0;
$('trashList').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; trashSel = +b.dataset.t; $('trashList').querySelectorAll('[data-t]').forEach((x) => x.setAttribute('aria-selected', x === b ? 'true' : 'false')); });
$('trashList').addEventListener('dblclick', (e) => { const b = e.target.closest('[data-t]'); if (b) restoreTrash(+b.dataset.t); });
$('trashRestore').addEventListener('click', () => { if (!trashEmpty) restoreTrash(trashSel); });
function restoreTrash(i) { const t = TRASH[i]; loadBeat(t.beat, 'Restored ' + t.file + '. Why would u do that o_O'); }
$('trashEmpty').addEventListener('click', () => {
  if (trashEmpty) return;
  msg('Confirm Multiple File Delete', 'warn', '<p>Are you sure you want to delete these 2 items?</p><p>They are really bad tho.</p>', [['Yes', () => { trashEmpty = true; fillTrash(); toast('Trash emptied. Good riddance.'); }], ['No', null], ['Listen first', () => restoreTrash(0)]]);
});

// ---- README.TXT ----
$('readme').value = [
  '=====================================================',
  '   DrumKitty 2003   v2.0.3  (Build 1337)',
  '   (c) 2001-2003 Kitty Soft Inc.',
  '=====================================================',
  '',
  'THANK YOU for downloading DrumKitty!!! :D',
  '',
  'DrumKitty is a drum machine for making PHAT BEATS on',
  'ur computer. No samples. No CD needed. No llamas.',
  '',
  '-----------------------------------------------------',
  ' WHATS NEW IN 2.0.3',
  '-----------------------------------------------------',
  ' * ALL NEW DRUMS!!! Every hit is worked out from how',
  '   real drums vibrate. Real physics. On ur computer.',
  '   Each drum has a few different hits so it never',
  '   sounds like a robot (unless u want it to).',
  ' * Drag a .wav onto a pad to make it play ur sound!!',
  ' * Windows stick together now. Like magnets. :3',
  ' * Undo!!! (Ctrl+Z). We know. Took us long enough.',
  ' * Tap tempo: press T along with any song.',
  ' * Added AIRHORN. Ur welcome.',
  ' * Added 7½/BANANA time signature. Sorry.',
  ' * Added Beat Script (beat.txt on ur desktop). Type a',
  '   beat and DrumKitty plays it!! For l33t users only.',
  ' * Fixed a bug where the cowbell was not loud enough.',
  ' * Fixed a bug where the cowbell was too loud.',
  ' * Stix now has eyebrows.',
  ' * Burn to CD is now 40% more burny.',
  '',
  '-----------------------------------------------------',
  ' SYSTEM REQUIREMENTS',
  '-----------------------------------------------------',
  ' - Pentium II 300 MHz (Pentium III recommended)',
  ' - 64 MB RAM (128 MB for the airhorn)',
  ' - Sound Blaster compatible sound card',
  ' - Speakers, headphones, or a friend with speakers',
  ' - Mouse (2 buttons, scroll wheel optional)',
  '',
  '-----------------------------------------------------',
  ' HOW TO MAKE A BEAT (4 N00BS)',
  '-----------------------------------------------------',
  ' 1. Click squares in the Step Sequencer',
  ' 2. Press PLAY',
  ' 3. ???',
  ' 4. Profit!!',
  '',
  '-----------------------------------------------------',
  ' KNOWN ISSUES',
  '-----------------------------------------------------',
  ' - The airhorn may cause excitement.',
  ' - The drums take a second to load because they are',
  '   being invented from scratch. Every single time.',
  ' - 7½/BANANA is not a real time signature. We know.',
  ' - Stix cannot be uninstalled. Stix is forever.',
  ' - The Trash Can has 2 beats in it. Do not listen.',
  '',
  '-----------------------------------------------------',
  ' GREETZ',
  '-----------------------------------------------------',
  ' Shouts out 2 everyone on the forums, my mom, my cat',
  ' Mr. Whiskers, and YOU for reading this far <3',
  '',
  ' If u like DrumKitty plz sign our guestbook!!!',
  ' (the guestbook is down rite now, sorry)',
  '',
  ' kthxbye ^_^',
  ''
].join('\n');

// ---- Properties ----
const tabs = $('tabs');
tabs.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab]');
  if (!t) return;
  tabs.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b === t ? 'true' : 'false'));
  document.querySelectorAll('.tab-panel').forEach((p) => { p.hidden = p.dataset.panel !== t.dataset.tab; });
});
SKINS.forEach(([id, label]) => {
  const l = document.createElement('label');
  l.innerHTML = '<input type="radio" name="skin" value="' + id + '"> ' + label;
  $('skinList').appendChild(l);
});
$('skinList').addEventListener('change', (e) => { document.querySelector('.preview').dataset.skin = e.target.value; });
document.querySelectorAll('[data-props]').forEach((b) => b.addEventListener('click', () => {
  if (b.textContent === 'OK') { const sel = document.querySelector('input[name="skin"]:checked'); if (sel) setSkin(sel.value); }
  wm.close('w-props');
}));
wm.wins['w-props'].el.addEventListener('wm:open', () => {
  const r = document.querySelector('input[name="skin"][value="' + html.dataset.skin + '"]');
  if (r) r.checked = true;
  document.querySelector('.preview').dataset.skin = html.dataset.skin;
  $('optStix').checked = !assistant.off();
  $('optTips').checked = store.get('dk-tips', '1') === '1';
});
$('optFills').addEventListener('change', (e) => setToggle('fills', e.target.checked));
$('optBass').addEventListener('change', (e) => setToggle('bass', e.target.checked));
$('optStix').addEventListener('change', (e) => assistant.setOff(!e.target.checked));
$('optTips').addEventListener('change', (e) => store.set('dk-tips', e.target.checked ? '1' : '0'));
$('optCowbell').addEventListener('change', (e) => {
  if (!e.target.checked) return;
  remember();
  ui.level.bell = 1.2; applyLevels();
  const f = document.querySelector('.strip[data-id="bell"] .fader');
  if (f) { f.value = 120; f.dispatchEvent(new Event('input')); }
  if (!beat.tracks.bell) { beat.tracks.bell = toTrack(Array.from({ length: METERS[beat.meter].steps }, (_, s) => (s % 4 === 0 ? 'x' : '.')).join('')); paintAll(); syncScript(true); }
  toast('MORE COWBELL ENABLED. U asked for this.');
});
$('optTurbo').addEventListener('change', (e) => {
  beat.bpm = Math.max(40, Math.min(260, Math.round(beat.bpm * (e.target.checked ? 1.07 : 1 / 1.07))));
  showBeat(); syncScript(true);
  toast(e.target.checked ? 'TURBO ON!! Everything is 7% more turbo.' : 'Turbo off. Back 2 normal speed.');
});
function setSkin(id) {
  html.dataset.skin = id;
  store.set('dk-skin', id);
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(html).getPropertyValue('--title-a').trim();
}

// ---- Silly stuff that takes a while ----
function progressDialog(title, icon, lines, done, ms) {
  dialog(title, icon, '<div class="msg"><span data-icon="' + icon + '"></span><div><p id="progText">' + lines[0] + '</p></div></div><div class="blocks"><div id="progBlocks"></div></div>' +
    '<div class="dialog-buttons"><button class="btn" type="button" disabled>Cancel</button></div>');
  busy = true;
  let n = 0;
  const steps = 30, t = setInterval(() => {
    n++;
    $('progBlocks').insertAdjacentHTML('beforeend', '<i></i>');
    $('progText').textContent = lines[Math.min(lines.length - 1, Math.floor(n / steps * lines.length))];
    if (n >= steps) { clearInterval(t); busy = false; closeDialog(true); done(); }
  }, (ms || 2400) / steps);
}
function defrag() {
  progressDialog('Defragmenting Beat', 'info', ['Reading drive information...', 'Moving kicks to the front...', 'Putting the hats together...', 'Consolidating cowbell...', 'Almost done!!'],
    () => msg('Defragmentation Complete', 'info', '<p>Ur beat is now 0% fragmented.</p><p>It was also 0% fragmented before. ^_^</p>'));
}
function checkUpdates() {
  progressDialog('DrumKitty Update', 'info', ['Connecting to the Internet...', 'Dialing (screeeeech)...', 'Checking for updates...'], () => msg('DrumKitty Update', 'info',
    '<p>A new version is available: <b>DrumKitty 2004</b>!!</p><p>It\'s exactly the same but it says 2004.</p><p>Install now?</p>', [
      ['Install', () => progressDialog('Installing DrumKitty 2004', 'info', ['Copying files...', 'Registering 2004.dll...', 'Changing the 3 to a 4...'],
        () => msg('DrumKitty Update', 'warn', '<p>Update failed successfully.</p><p>U are still on 2003. :P</p>'))],
      ['Remind me in 2004', null]]), 1800);
}
function ringtones() {
  msg('!!! CONGRATULATIONS !!!', 'warn', '<p><b>U ARE THE 1,000,000th VISITOR!!!</b></p><p>Click OK to get ur FREE polyphonic ringtone!!!</p>', [['OK', freeRingtone], ['Cancel', freeRingtone]]);
}
function freeRingtone() {
  if (startAudio()) [0, 0.55, 1.1].forEach((d) => kit.play('horn', ac.currentTime + 0.05 + d, 1));
  setTimeout(() => msg('Ringtone Sent', 'info', '<p>Ur free ringtone was sent 2 ur phone!!</p><p>(no it wasn\'t. we don\'t even have ur number. it was just the airhorn :3)</p>'), 1800);
}
function tipOfTheDay() {
  let i = Math.floor(Math.random() * TIPS.length);
  dialog('Tip of the Day', 'bulb', '<div class="msg"><span data-icon="bulb"></span><div><p><b>Did you know...</b></p><p id="tipText"></p></div></div>' +
    '<label style="display:flex;gap:4px;align-items:center;margin-top:6px"><input type="checkbox" id="tipStartup"> Show tips at startup</label>' +
    '<div class="dialog-buttons"><button class="btn" type="button" id="tipNext">Next Tip</button><button class="btn" type="button" id="tipClose" data-default>Close</button></div>', () => {
    $('tipText').textContent = TIPS[i];
    $('tipStartup').checked = store.get('dk-tips', '1') === '1';
    $('tipStartup').addEventListener('change', (e) => store.set('dk-tips', e.target.checked ? '1' : '0'));
    $('tipNext').addEventListener('click', () => { i = (i + 1) % TIPS.length; $('tipText').textContent = TIPS[i]; });
    $('tipClose').addEventListener('click', () => { startAudio(); closeDialog(); });
  });
}
function shutDown() {
  dialog('Shut Down DrumKitty', 'info', '<div class="msg"><span data-icon="info"></span><div><p>What do u want DrumKitty to do?</p>' +
    '<p><label><input type="radio" name="sd" value="off" checked> Shut down</label><br><label><input type="radio" name="sd" value="restart"> Restart</label><br><label><input type="radio" name="sd" value="nap"> Stand by (take a nap)</label></p></div></div>' +
    '<div class="dialog-buttons"><button class="btn" type="button" id="sdGo" data-default>OK</button><button class="btn" type="button" data-close-dialog>Cancel</button></div>', () => {
    $('sdGo').addEventListener('click', () => {
      const what = document.querySelector('input[name="sd"]:checked').value;
      closeDialog(true);
      if (what === 'restart') { location.reload(); return; }
      stop();
      const off = document.createElement('div');
      off.className = 'off';
      off.innerHTML = what === 'nap' ? '<div><p>zzz... (click to wake up)</p></div>' : '<div><p>It\'s now safe to close this tab. ^_^<br>(the kitty is taking a nap)</p><button class="btn" type="button">Turn it back on</button></div>';
      off.addEventListener('click', () => off.remove());
      document.body.appendChild(off);
    });
  });
}
ACTIONS.ringtones = ringtones;

// ---- The desktop: icons, right-clicks, the Start menu, the tray ----
const icons = [...document.querySelectorAll('.icon')];
function openIcon(b) { if (b.dataset.open === 'ringtones') ringtones(); else wm.open(b.dataset.open); }
icons.forEach((b) => {
  b.addEventListener('click', () => { icons.forEach((x) => x.classList.toggle('is-sel', x === b)); });
  b.addEventListener('dblclick', () => openIcon(b));
  b.addEventListener('keydown', (e) => { if (e.key === 'Enter') openIcon(b); });
});
$('desktop').addEventListener('pointerdown', (e) => { if (e.target === $('desktop') || e.target === $('icons')) icons.forEach((x) => x.classList.remove('is-sel')); });
$('desktop').addEventListener('contextmenu', (e) => {
  if (e.target.closest('.icon')) { e.preventDefault(); const b = e.target.closest('.icon'); menu(e.clientX, e.clientY, [{ label: 'Open', bold: true, act: () => openIcon(b) }, { sep: true }, { label: 'Properties', act: () => msg(b.textContent + ' Properties', 'info', '<p>It\'s an icon. On ur desktop. Double-click it!! :D</p>') }]); return; }
  e.preventDefault();
  menu(e.clientX, e.clientY, [
    { label: 'Arrange Icons', act: () => { icons.sort(() => Math.random() - 0.5).forEach((b) => $('icons').appendChild(b)); toast('Icons arranged. (randomly lol)'); } },
    { label: 'Refresh', act: () => { $('icons').style.visibility = 'hidden'; setTimeout(() => { $('icons').style.visibility = ''; }, 120); } },
    { sep: true },
    { label: 'New Lucky Beat', icon: 'lucky', act: lucky },
    { label: 'Cascade Windows', act: () => wm.cascade() },
    { label: 'Tile Windows', act: () => wm.tile() },
    { sep: true },
    { label: 'Properties', act: () => wm.open('w-props') }
  ]);
});
$('taskbarBar').addEventListener('contextmenu', (e) => {
  if (e.target.closest('.task')) return;
  e.preventDefault();
  menu(e.clientX, e.clientY, [
    { label: 'Cascade Windows', act: () => wm.cascade() }, { label: 'Tile Windows', act: () => wm.tile() }, { label: 'Show the Desktop', act: () => wm.showDesktop() },
    { sep: true }, { label: 'Reset Layout', act: ACTIONS.resetLayout }, { label: 'Properties', act: () => wm.open('w-props') }
  ], true);
});
const START = [
  ['w-player', 'kitty16', 'DrumKitty Player'], ['w-seq', 'new', 'Step Sequencer'], ['w-pads', 'drum16', 'Drum Pads'], ['w-mixer', 'speaker', 'Mixer'],
  ['w-viz', 'burn', 'Visualizer'], ['w-lib', 'open', 'My Beats'], ['w-script', 'notepad', 'Beat Script (beat.txt)'], ['w-readme', 'notepad', 'README.TXT'], null,
  ['w-props', 'info', 'Properties'], ['defrag', 'lucky', 'Defragment Beat'], ['ringtones', 'warn', 'FREE RINGTONES!!!'], ['tip', 'bulb', 'Tip of the Day'], null,
  ['shutdown', 'stop', 'Shut Down...']
];
START.forEach((it) => {
  if (!it) { $('startItems').appendChild(document.createElement('hr')); return; }
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('role', 'menuitem');
  b.innerHTML = '<span class="ctx-icon">' + (ICONS[it[1]] || '') + '</span><span></span>';
  b.lastChild.textContent = it[2];
  b.addEventListener('click', () => { closeStart(); if (it[0].startsWith('w-')) wm.open(it[0]); else ACTIONS[it[0]](); });
  $('startItems').appendChild(b);
});
function closeStart() { $('startMenu').hidden = true; $('startBtn').setAttribute('aria-expanded', 'false'); }
$('startBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  const open = $('startMenu').hidden;
  $('startMenu').hidden = !open;
  $('startBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) $('startItems').querySelector('button').focus();
});
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#startMenu, #startBtn')) closeStart();
  if (!e.target.closest('#volPop, #trayVolume')) $('volPop').hidden = true;
});
$('trayVolume').addEventListener('click', () => { $('volPop').hidden = !$('volPop').hidden; });
$('volSlider').addEventListener('input', (e) => setVolume(e.target.value / 100, 'tray'));
$('volMute').addEventListener('change', () => setVolume(ui.volume));
$('trayAv').addEventListener('click', () => msg('AntiVirus 2003', 'info', '<p>Scan complete!!</p><p>Viruses found: 0<br>Cowbells found: 1 (harmless)<br>Stix found: 1 (annoying but harmless)</p>'));
function clock() {
  const d = new Date();
  $('clock').textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  $('clock').title = d.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}
clock();
setInterval(clock, 10000);

// ---- Status, toasts, away messages ----
function status(t) { $('sbReady').textContent = t; clearTimeout(status.t); status.t = setTimeout(() => { $('sbReady').textContent = 'Ready'; }, 2600); }
const SPEEDS = ['56.6 kbps', '28.8 kbps', 'Broadband!! 1.5 Mbps', '33.6 kbps (someone picked up the phone)', '14.4 kbps (it\'s raining)'];
setInterval(() => { $('sbSpeed').textContent = SPEEDS[Math.floor(Math.random() * SPEEDS.length)]; }, 17000);
function toast(text, title) {
  $('toastTitle').textContent = title || 'DrumKitty';
  $('toastText').textContent = text;
  $('toast').classList.add('is-on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $('toast').classList.remove('is-on'), 3600);
}
document.addEventListener('visibilitychange', () => { document.title = document.hidden ? '~*~ brb drumming ~*~' : 'DrumKitty 2003 - ' + beat.file; });
// The visualizer's two modes
$('w-viz').addEventListener('contextmenu', (e) => {
  if (e.target.closest('.titlebar')) return;
  e.preventDefault();
  const set = (m) => { if (viz) viz.mode = m; $('vizMode').textContent = 'Mode: ' + (m === 'bars' ? 'Bars' : 'Oscilloscope') + ' (right-click to change)'; };
  menu(e.clientX, e.clientY, [{ label: 'Bars', act: () => set('bars') }, { label: 'Oscilloscope', act: () => set('scope') }]);
});

// ---- The splash screen (it really is loading the drums), then Tip of the Day ----
let fromLink = false;
function splashDone() {
  if ($('splash').hidden || !sounds) return;
  $('splash').hidden = true;
  if (store.get('dk-tips', '1') === '1') tipOfTheDay();
  setTimeout(() => toast('Stix has signed in.', 'DrumKitty Messenger'), 1200);
  if (fromLink) setTimeout(() => toast('Ur friend sent u a beat!! Press play :D'), 5000);
  setTimeout(() => toast('A new version of DrumKitty is available!! Help > Check for Updates', 'DrumKitty Update'), 90000);
}
const DLLS = { kick: 'kick.dll', snare: 'snare.dll', clap: 'clap.ocx', rim: 'rimshot.dll', hat: 'hihat32.dll', open: 'hihat32.dll (the open one)',
  shaker: 'maracas.vxd', bell: 'cowbell.ocx', tomHi: 'toms.dll (1 of 3)', tomMid: 'toms.dll (2 of 3)', tomLo: 'toms.dll (3 of 3)',
  crash: 'crash.dll', ride: 'ride.dll', boom: '808.sys', scratch: 'wikiwiki.dll', horn: 'AIRHORN.EXE' };
const EXTRA = ['Feeding the kitty...', 'Untangling yarn...', 'Waking up Stix...', 'Reticulating snares...'];
let splashReady = false;
loadSounds(48000, (kind, done, total) => {
  $('splashLoad').textContent = 'Loading ' + DLLS[kind] + '...';
  $('splashBlocks').innerHTML = '<i></i>'.repeat(Math.round(done / total * 22));
}).then((s) => {
  sounds = s;
  let i = 0;
  // A few more blocks for show, then go
  const t = setInterval(() => {
    $('splashLoad').textContent = i < EXTRA.length ? EXTRA[i] : 'Done! ^_^';
    $('splashBlocks').insertAdjacentHTML('beforeend', '<i></i>');
    if (++i > EXTRA.length + 1 || splashReady) { clearInterval(t); splashDone(); }
  }, 140);
}).catch(() => {
  $('splashLoad').textContent = 'Error loading drums!! Press F5 and try again :(';
});
$('splash').addEventListener('click', () => {
  splashReady = true;
  if (sounds) { startAudio(); splashDone(); } else $('splashLoad').textContent += ' (hold on, still loading the drums!!)';
});

// ---- Start ----
const m = /#beat=([\w-]+)/.exec(location.hash);
if (m) { const b = decode(m[1]); if (b) { beat = b; fromLink = true; } }
setSkin(store.get('dk-skin', 'classic'));
fillIcons();
buildGrid();
buildMixer();
showBeat();
syncScript(true);
fillLibrary();
fillTrash();
wm.restore(defaults);

// The sound. Sixteen drums from one of the kits, an electric piano for chords, and a bass. The drums and keys are
// played from takes that drums.js renders (in a worker, while the splash screen is up); the bass is synthesized
// live, since it has to play any note. makeKit works on any audio context: the live one for playing, or an offline
// one for BURN TO CD, which renders the beat to a WAV file faster than real time.
//
// Every instrument has its own channel: a level, a place in the stereo field and a send to the room. Everything
// meets on a master bus with a tone control, a little glue saturation, a compressor and a limiter, so a busy beat
// gets thicker instead of distorting. A kit can bring effects of its own (KIT_FX): the dusty one plays on a record
// and through tape.
import { KITS, KIT_FX, room, parts } from './drums.js';

export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// [pan, room send, level, drive]
const MIX = {
  kick: [0, 0.05, 1, 0], snare: [0, 0.24, 0.9, 0], clap: [0.08, 0.3, 0.85, 0], rim: [-0.2, 0.26, 0.75, 0],
  hat: [0.32, 0.08, 0.8, 0], open: [0.32, 0.12, 0.75, 0], shaker: [-0.38, 0.14, 0.75, 0], bell: [0.22, 0.2, 0.7, 0],
  tomHi: [0.38, 0.22, 0.9, 0], tomMid: [0.1, 0.22, 0.9, 0], tomLo: [-0.3, 0.22, 0.95, 0], crash: [-0.18, 0.16, 0.8, 0],
  ride: [-0.42, 0.12, 0.75, 0], boom: [0, 0.03, 0.95, 0], scratch: [0.2, 0.14, 0.8, 0], horn: [0, 0.28, 0.75, 0],
  swell: [-0.18, 0.2, 0.55, 0], bass: [0, 0.03, 0.85, 0], keys: [0, 0.22, 0.7, 0]
};

// Where each instrument sits in the stereo field to begin with (the Mixer starts its pan knobs here)
export const PANS = Object.fromEntries(Object.entries(MIX).map(([k, m]) => [k, m[0]]));

// A soft clipper: tanh, scaled so full scale stays full scale
function curve(drive) {
  const n = 1024, c = new Float32Array(n), k = Math.tanh(drive);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(drive * x) / k; }
  return c;
}

// ---- Loading ----
// A job renders in a worker (sound-worker.js) so the page stays responsive, handing back each part as it's done
// (onPart(name, data)); without workers, the page does it in turns. Jobs: { kit } for a kit's drums, { extras: true }
// for the keys and the record noise.
function work(job, rate, onPart) {
  const onPage = async () => {
    for (const [name, data] of parts(job, rate)) { onPart(name, data); await new Promise((r) => setTimeout(r)); }
  };
  if (typeof Worker === 'undefined') return onPage();
  return new Promise((resolve, reject) => {
    let w, got = 0;
    try { w = new Worker(new URL('./sound-worker.js', import.meta.url), { type: 'module' }); } catch (err) { onPage().then(resolve, reject); return; }
    w.onmessage = (e) => {
      if (e.data.done) { w.terminate(); resolve(); } else { got++; onPart(e.data.name, e.data.data); }
    };
    w.onerror = () => { w.terminate(); if (got) reject(new Error('the sound worker stopped')); else onPage().then(resolve, reject); };
    w.postMessage({ job, rate });
  });
}
const toBuffer = (chs, rate) => {
  const b = new AudioBuffer({ numberOfChannels: chs.length, length: chs[0].length, sampleRate: rate });
  chs.forEach((x, c) => b.copyToChannel(x, c));
  return b;
};
// A kit's drums at `rate` (best at the sound card's own, which spares the browser resampling every hit), as
// AudioBuffers any audio context can play: { id, rate, fx, kinds: { kick: [{ v, takes: [AudioBuffer] }], ... },
// swell }. onProgress(name, done, total) after each drum.
export async function loadKit(id, rate, onProgress) {
  const total = Object.keys(KITS[id]).length, out = { id, rate, fx: KIT_FX[id], kinds: {} };
  await work({ kit: id }, rate, (kind, layers) => {
    out.kinds[kind] = layers.map((l) => ({ v: l.v, takes: l.takes.map((chs) => toBuffer(chs, rate)) }));
    if (onProgress) onProgress(kind, Object.keys(out.kinds).length, total);
  });
  // The swell is the crash played backwards, so it rises into the next downbeat
  const c = out.kinds.crash[0].takes[0];
  out.swell = toBuffer(Array.from({ length: c.numberOfChannels }, (_, ch) => c.getChannelData(ch).slice().reverse()), rate);
  return out;
}
// The electric piano, the bass guitars and the record noise:
// { rate, keys: [{ midi, layers: [{ v, take: AudioBuffer }] }], basses: { finger: [{ midi, take }], upright }, vinyl }
export async function loadExtras(rate, onProgress) {
  const out = { rate };
  await work({ extras: true }, rate, (name, data) => {
    if (name === 'keys') out.keys = data.map((n) => ({ midi: n.midi, layers: n.layers.map((l) => ({ v: l.v, take: toBuffer([l.take], rate) })) }));
    else if (name === 'basses') out.basses = Object.fromEntries(Object.entries(data).map(([k, notes]) => [k, notes.map((n) => ({ midi: n.midi, take: toBuffer([n.take], rate) }))]));
    else out.vinyl = toBuffer(data, rate);
    if (onProgress) onProgress(name, ['keys', 'basses', 'vinyl'].filter((k) => out[k]).length, 3);
  });
  return out;
}

// The room's impulse response, made at the context's own rate (a convolver insists on it)
const rooms = {};
function roomBuffer(ctx) {
  const sr = ctx.sampleRate;
  if (!rooms[sr]) rooms[sr] = room(sr);
  const b = ctx.createBuffer(2, rooms[sr][0].length, sr);
  rooms[sr].forEach((x, c) => b.copyToChannel(x, c));
  return b;
}

export function makeKit(ctx, destination, sounds, extras) {
  // ---- The master bus ----
  const master = ctx.createGain(), tone = ctx.createBiquadFilter();
  master.gain.value = 0.75;
  tone.type = 'lowpass'; tone.frequency.value = 20000; tone.Q.value = 0.5;
  const glue = ctx.createWaveShaper(), comp = ctx.createDynamicsCompressor(), limit = ctx.createDynamicsCompressor();
  const volume = ctx.createGain(), analyser = ctx.createAnalyser();
  glue.curve = curve(1.15); glue.oversample = '2x';
  comp.threshold.value = -14; comp.ratio.value = 3; comp.knee.value = 8; comp.attack.value = 0.008; comp.release.value = 0.14;
  limit.threshold.value = -1.5; limit.ratio.value = 20; limit.knee.value = 0; limit.attack.value = 0.002; limit.release.value = 0.08;
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.7;
  master.connect(tone); tone.connect(glue); glue.connect(comp); comp.connect(limit); limit.connect(volume); volume.connect(analyser); analyser.connect(destination);

  // ---- The room: an impulse response from drums.js ----
  const verb = ctx.createConvolver(), wet = ctx.createGain();
  verb.buffer = roomBuffer(ctx);
  wet.gain.value = 0.42;
  verb.connect(wet); wet.connect(master);

  // ---- Channels ----
  const chans = {}, ducks = [], levels = {}, pans = {}, lfos = [];
  let wow = [], bassTone = null;
  function chan(kind) {
    if (chans[kind]) return chans[kind];
    const m = MIX[kind], input = ctx.createGain();
    let node = input;
    // The bass dips on every kick, so the beat pumps; it has a tone control of its own, for kits that want it warmer
    if (kind === 'bass') {
      const dk = ctx.createGain(); node.connect(dk); node = dk; ducks.push(dk);
      bassTone = ctx.createBiquadFilter(); bassTone.type = 'lowpass'; bassTone.frequency.value = 20000; bassTone.Q.value = 0.5;
      node.connect(bassTone); node = bassTone;
    }
    // The keys go through tape that wobbles (a slow wow and a fast flutter, as deep as the kit asks, which for most
    // is not at all) and a tremolo that swings them side to side, as on the old suitcase pianos
    if (kind === 'keys') {
      const d = ctx.createDelay(0.05);
      d.delayTime.value = 0.012;
      wow = [[0.55, 0.0018], [6.1, 0.00012]].map(([hz, depth]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = hz; g.gain.value = 0; g.depth = depth;
        o.connect(g); g.connect(d.delayTime); o.start(); lfos.push(o);
        return g;
      });
      node.connect(d); node = d;
    }
    if (m[3]) { const sh = ctx.createWaveShaper(); sh.curve = curve(m[3]); sh.oversample = '2x'; node.connect(sh); node = sh; }
    const lvl = ctx.createGain();
    lvl.gain.value = m[2] * (m[3] ? 1.4 * Math.tanh(m[3]) / m[3] : 1);
    node.connect(lvl);
    const fader = ctx.createGain();   // the track's own volume and mute, from the mixer
    fader.gain.value = levels[kind] === undefined ? 1 : levels[kind];
    lvl.connect(fader);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = pans[kind] === undefined ? m[0] : pans[kind];
      fader.connect(pan); pan.connect(master);
      input.panner = pan;
      if (kind === 'keys') {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 4.2; g.gain.value = 0.35;
        o.connect(g); g.connect(pan.pan); o.start(); lfos.push(o);
      }
    } else fader.connect(master);
    if (m[1]) { const send = ctx.createGain(); send.gain.value = m[1]; fader.connect(send); send.connect(verb); }
    input.fader = fader;
    chans[kind] = input;
    return input;
  }
  chan('keys');
  chan('bass');

  // ---- The record ----
  // Surface noise, looping for as long as the kit is in use; it's only heard while the beat plays
  const vinylGain = ctx.createGain();
  vinylGain.gain.value = 0;
  vinylGain.connect(master);
  let vinylSrc = null, rolling = false;
  function spin() {
    if (vinylSrc) { vinylSrc.stop(); vinylSrc.disconnect(); vinylSrc = null; }
    if (!extras || !extras.vinyl) return;
    vinylSrc = ctx.createBufferSource();
    vinylSrc.buffer = extras.vinyl; vinylSrc.loop = true;
    vinylSrc.connect(vinylGain);
    vinylSrc.start();
  }
  spin();
  // The kit's effects: the record, the tape, the tone
  function applyFx() {
    const fx = sounds.fx || {}, t = ctx.currentTime;
    tone.frequency.setTargetAtTime(fx.tone || 20000, t, 0.05);
    bassTone.frequency.setTargetAtTime(fx.bassTone || 20000, t, 0.05);
    wow.forEach((g) => g.gain.setTargetAtTime(g.depth * (fx.wow || 0), t, 0.1));
    vinylGain.gain.setTargetAtTime(rolling && fx.vinyl ? 0.45 * fx.vinyl : 0, t, 0.15);
  }
  applyFx();

  // ---- The drums ----
  // A hit: the take from the layer nearest in strength, any take but the one played last, scaled to the exact
  // velocity. Sounds with only one layer get duller as well as quieter when hit softly, as real ones do. A sound
  // loaded onto a pad (overrides) plays instead of the kit's, whatever the kit.
  const lastTake = {}, overrides = {};
  function hit(kind, t, v) {
    const layers = overrides[kind] || sounds.kinds[kind];
    if (!layers || !(v > 0)) return null;
    let L = layers[0];
    layers.forEach((l) => { if (Math.abs(Math.log(l.v / v)) < Math.abs(Math.log(L.v / v))) L = l; });
    const n = L.takes.length;
    let k = Math.floor(Math.random() * n);
    if (n > 1 && k === lastTake[kind]) k = (k + 1 + Math.floor(Math.random() * (n - 1))) % n;
    lastTake[kind] = k;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = L.takes[k];
    g.gain.value = Math.min(1.5, v / L.v);
    let node = src;
    if (layers.length === 1 && v < 0.85) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = Math.min(20000, 1500 * Math.pow(2, 5 * v)); lp.Q.value = 0.5;
      src.connect(lp); node = lp;
    }
    node.connect(g); g.connect(chan(kind));
    src.onended = () => g.disconnect();
    src.start(t);
    return g;
  }
  // A closed hat cuts the open one short, as on a real hi-hat; a choke grabs the crash
  let openHat = null, lastHorn = null, crashes = [];
  function cut(g, t) { if (g) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.012); } }
  // The swell: the crash backwards, lined up so its end (the crash's attack) lands `len` seconds after t
  function swell(t, v, len) {
    const b = sounds.swell, src = ctx.createBufferSource(), g = ctx.createGain();
    len = Math.min(len || 1, b.duration);
    src.buffer = b;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + len * 0.4);
    src.connect(g); g.connect(chan('swell'));
    src.onended = () => g.disconnect();
    src.start(t, b.duration - len);
  }

  // ---- The keys ----
  // A note: the nearest rendered note at the nearest strength, bent to pitch, held for `dur` seconds, then the
  // damper comes down. It starts a hair early to make up for the tape's delay.
  function key(t, midi, v, dur) {
    if (!extras || !extras.keys) return;
    let n = extras.keys[0];
    extras.keys.forEach((k) => { if (Math.abs(k.midi - midi) < Math.abs(n.midi - midi)) n = k; });
    let L = n.layers[0];
    n.layers.forEach((l) => { if (Math.abs(Math.log(l.v / v)) < Math.abs(Math.log(L.v / v))) L = l; });
    const src = ctx.createBufferSource(), g = ctx.createGain();
    t = Math.max(ctx.currentTime, t - 0.012);
    src.buffer = L.take;
    src.playbackRate.value = Math.pow(2, (midi - n.midi) / 12);
    const end = t + Math.max(0.08, dur);
    g.gain.setValueAtTime(Math.min(1.5, v / L.v), t);
    g.gain.setTargetAtTime(0, end, 0.07);
    src.connect(g); g.connect(chan('keys'));
    src.onended = () => g.disconnect();
    src.start(t); src.stop(end + 0.6);
  }

  // ---- The bass ----
  // Seven of them (BASSES in sequencer.js). The two bass guitars play rendered notes (from loadExtras); the rest are
  // synthesized here, since they slide and wobble. Each has its own saturation, tuned to it.
  let lastBass = 0, lastType = 'synth';
  // An oscillator into dest for the length of a note
  function osc(type, f, detune, gain, dest, t, dur) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f; o.detune.value = detune; g.gain.value = gain;
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.3);
    return o;
  }
  // Up to `level` in `attack`, held for the note, then let go
  function hold(param, t, level, dur, attack, release) {
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(level, t + attack);
    param.setValueAtTime(level, t + dur);
    param.setTargetAtTime(0, t + dur, release);
  }
  const shaper = (drive) => { const w = ctx.createWaveShaper(); w.curve = curve(drive); w.oversample = '2x'; return w; };
  const PATCHES = {
    // Synth: two saws a little apart through a low-pass that closes after the attack, a sine under them for weight.
    // With wobble, the filter opens and closes in time instead (that many wobbles a second).
    synth(t, f, dur, line) {
      const lp = ctx.createBiquadFilter(), amp = ctx.createGain();
      lp.type = 'lowpass'; lp.Q.value = line.wobble ? 6 : 1.5;
      osc('sawtooth', f, -6, 0.3, lp, t, dur); osc('sawtooth', f, 6, 0.3, lp, t, dur);
      if (line.wobble) {
        const lfo = ctx.createOscillator(), depth = ctx.createGain();
        lp.frequency.value = 700; lfo.frequency.value = line.wobble; depth.gain.value = 550;
        lfo.connect(depth); depth.connect(lp.frequency); lfo.start(t); lfo.stop(t + dur + 0.3);
      } else { lp.frequency.setValueAtTime(1900, t); lp.frequency.setTargetAtTime(420, t, 0.08); }
      osc('sine', f, 0, 0.45, amp, t, dur);
      lp.connect(amp);
      hold(amp.gain, t, 0.75, dur, 0.006, 0.04);
      return amp;
    },
    // Sub: a sine, a touch of saturation so small speakers can hear it too, and a tiny drop in pitch for the attack
    sub(t, f, dur) {
      const o = ctx.createOscillator(), amp = ctx.createGain(), w = shaper(1.6);
      o.frequency.setValueAtTime(f * 1.05, t); o.frequency.setTargetAtTime(f, t, 0.008);
      o.connect(w); w.connect(amp); o.start(t); o.stop(t + dur + 0.3);
      hold(amp.gain, t, 0.75, dur, 0.004, 0.05);
      return amp;
    },
    // Reese: saws pulled a few cents apart so they phase against each other, through two low-passes that drift
    // slowly up and down; an unfiltered sine underneath keeps the bottom steady
    reese(t, f, dur, line) {
      const lp1 = ctx.createBiquadFilter(), lp2 = ctx.createBiquadFilter(), amp = ctx.createGain(), w = shaper(1.4);
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      [lp1, lp2].forEach((lp) => { lp.type = 'lowpass'; lp.Q.value = 0.9; lp.frequency.value = 520; depth.connect(lp.frequency); });
      lfo.frequency.value = line.wobble || 0.3 + Math.random() * 0.2; depth.gain.value = 320;
      lfo.connect(depth); lfo.start(t); lfo.stop(t + dur + 0.3);
      osc('sawtooth', f, -14, 0.28, lp1, t, dur); osc('sawtooth', f, 11, 0.28, lp1, t, dur); osc('sawtooth', f * 2, -4, 0.08, lp1, t, dur);
      lp1.connect(lp2); lp2.connect(w); w.connect(amp);
      osc('sine', f, 0, 0.5, amp, t, dur);
      hold(amp.gain, t, 0.7, dur, 0.012, 0.08);
      return amp;
    },
    // Acid: one saw into a very resonant low-pass that snaps open and closes fast, sliding from the last note if
    // the line glides; wobble makes the squelch last longer
    acid(t, f, dur, line) {
      const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), amp = ctx.createGain(), w = shaper(2.2);
      o.type = 'sawtooth';
      if (line.glide && lastBass) { o.frequency.setValueAtTime(lastBass, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); } else o.frequency.value = f;
      lp.type = 'lowpass'; lp.Q.value = 13;
      lp.frequency.setValueAtTime(3000, t); lp.frequency.setTargetAtTime(320, t + 0.004, 0.07 + (line.wobble || 0) * 0.02);
      o.connect(lp); lp.connect(w); w.connect(amp); o.start(t); o.stop(t + dur + 0.3);
      hold(amp.gain, t, 0.45, dur, 0.003, 0.03);
      return amp;
    },
    // The 808: a sine with a punchy start, sliding from the last note if asked, always somewhere between 40 and
    // 80 Hz (lower and most speakers can't play it), driven a little so it growls
    808(t, f, dur, line) {
      while (f >= 80) f /= 2;
      while (f < 40) f *= 2;
      const o = ctx.createOscillator(), amp = ctx.createGain(), w = shaper(2);
      if (line.glide && lastBass) { o.frequency.setValueAtTime(lastBass, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08); }
      else { o.frequency.setValueAtTime(f * 1.8, t); o.frequency.setTargetAtTime(f, t, 0.012); }
      o.connect(w); w.connect(amp); o.start(t); o.stop(t + dur + 0.5);
      amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(0.8, t + 0.004);
      amp.gain.setTargetAtTime(0.6, t + 0.004, 0.12); amp.gain.setTargetAtTime(0, t + dur, 0.06);
      return { amp, f };
    }
  };
  // A bass guitar note: the nearest rendered note, bent to pitch; the finger lets go at the end (the string's muted)
  function plucked(t, midi, dur, type) {
    const notes = extras && extras.basses && extras.basses[type];
    if (!notes) return null;
    let n = notes[0];
    notes.forEach((k) => { if (Math.abs(k.midi - midi) < Math.abs(n.midi - midi)) n = k; });
    const src = ctx.createBufferSource(), amp = ctx.createGain();
    src.buffer = n.take;
    src.playbackRate.value = Math.pow(2, (midi - n.midi) / 12);
    amp.gain.setValueAtTime(1.15, t); amp.gain.setTargetAtTime(0, t + dur, 0.03);
    src.connect(amp); src.onended = () => amp.disconnect();
    src.start(t); src.stop(t + dur + 0.3);
    return amp;
  }

  return {
    ctx, analyser, master, volume,
    get kitId() { return sounds.id; },
    // Play an instrument at time t (seconds on this context's clock), velocity 0 to 1; len is only for the swell
    play(kind, t, v, len) {
      t = Math.max(ctx.currentTime, t);
      if (kind === 'choke') { crashes.forEach((g) => cut(g, t)); crashes = []; return; }
      if (kind === 'swell') { swell(t, v, len); return; }
      if (kind === 'hat' || kind === 'open') cut(openHat, t);
      // Another blast of the horn cuts the last one off, like slamming the button again
      if (kind === 'horn') cut(lastHorn, t);
      const g = hit(kind, t, v);
      if (!g) return;
      if (kind === 'open') openHat = g;
      if (kind === 'horn') lastHorn = g;
      if (kind === 'crash') { crashes.push(g); if (crashes.length > 4) crashes.shift(); }
      if (kind === 'kick' || kind === 'boom') {
        const dip = lastType === 'finger' || lastType === 'upright' ? 0.85 : 0.55;
        ducks.forEach((d) => { d.gain.setTargetAtTime(dip, t, 0.006); d.gain.setTargetAtTime(1, t + 0.04, 0.07); });
      }
    },
    // A bass note: midi number, length in seconds, and the line (its type from BASSES, glide, wobble)
    bass(t, midi, dur, line) {
      const type = PATCHES[line.type] || line.type === 'finger' || line.type === 'upright' ? line.type : 'synth';
      let f = mtof(midi), out = type === 'finger' || type === 'upright' ? plucked(t, midi, dur, type) : null;
      if (!out) {
        const r = PATCHES[PATCHES[type] ? type : 'synth'](t, f, dur, line);
        out = r.amp || r;
        if (r.f) f = r.f;
      }
      out.connect(chan('bass'));
      lastBass = f; lastType = type;
    },
    // A note on the keys: midi number, velocity, length in seconds
    keys: key,
    // The mixer: a track's volume (0 to 1.2), muted or not
    level(kind, value) {
      levels[kind] = value;
      if (chans[kind]) chans[kind].fader.gain.setTargetAtTime(value, ctx.currentTime, 0.02);
    },
    // The mixer: a track's place left to right (-1 to 1)
    pan(kind, value) {
      pans[kind] = value;
      if (chans[kind] && chans[kind].panner) chans[kind].panner.pan.setTargetAtTime(value, ctx.currentTime, 0.02);
    },
    resetGlide() { lastBass = 0; },
    // Swap a drum for a sound of your own (an AudioBuffer), or put the kit's back with no buffer
    load(kind, buffer) { if (buffer) overrides[kind] = [{ v: 1, takes: [buffer] }]; else delete overrides[kind]; },
    // Another kit (from loadKit), or the keys and record re-rendered (from loadExtras)
    setKit(s) { sounds = s; applyFx(); },
    setExtras(e) { extras = e; spin(); },
    // The beat started or stopped (the record noise only plays while it runs)
    transport(on) { rolling = on; applyFx(); }
  };
}

// The sound. Sixteen drums and a bass. The drums are played from takes that drums.js renders at startup (in a
// worker, while the splash screen is up); the bass is synthesized live, since it has to play any note. makeKit works
// on any audio context: the live one for playing, or an offline one for BURN TO CD, which renders the beat to a WAV
// file faster than real time.
//
// Every instrument has its own channel: a level, a place in the stereo field and a send to the room. Everything
// meets on a master bus with a little glue saturation, a compressor and a limiter, so a busy beat gets thicker
// instead of distorting.
import { SOUNDS, render, room } from './drums.js';

export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// [pan, room send, level, drive]
const MIX = {
  kick: [0, 0.05, 1, 0], snare: [0, 0.24, 0.9, 0], clap: [0.08, 0.3, 0.85, 0], rim: [-0.2, 0.26, 0.75, 0],
  hat: [0.32, 0.08, 0.8, 0], open: [0.32, 0.12, 0.75, 0], shaker: [-0.38, 0.14, 0.75, 0], bell: [0.22, 0.2, 0.7, 0],
  tomHi: [0.38, 0.22, 0.9, 0], tomMid: [0.1, 0.22, 0.9, 0], tomLo: [-0.3, 0.22, 0.95, 0], crash: [-0.18, 0.16, 0.8, 0],
  ride: [-0.42, 0.12, 0.75, 0], boom: [0, 0.03, 0.95, 0], scratch: [0.2, 0.14, 0.8, 0], horn: [0, 0.28, 0.75, 0],
  swell: [-0.18, 0.2, 0.55, 0], bass: [0, 0.03, 0.6, 1.6]
};

// Where each instrument sits in the stereo field to begin with (the Mixer starts its pan knobs here)
export const PANS = Object.fromEntries(Object.entries(MIX).map(([k, m]) => [k, m[0]]));

// A soft clipper: tanh, scaled so full scale stays full scale
function curve(drive) {
  const n = 1024, c = new Float32Array(n), k = Math.tanh(drive);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(drive * x) / k; }
  return c;
}

// ---- Loading the kit ----
// Render every drum at `rate` (onProgress(kind, done, total) after each) and turn the takes into AudioBuffers, which
// any audio context can play (best at their own rate, which spares the browser resampling them).
// Returns { rate, kinds: { kick: [{ v, takes: [AudioBuffer] }], ... }, defaults (the same, kept for when a pad gets
// its sound back), swell }. A worker does the math so the page stays responsive; if workers aren't available, the
// page does it in turns.
export function loadSounds(rate, onProgress) {
  const kinds = Object.keys(SOUNDS), total = kinds.length, sounds = { rate, kinds: {}, defaults: {} };
  const toBuffer = (chs) => {
    const b = new AudioBuffer({ numberOfChannels: chs.length, length: chs[0].length, sampleRate: rate });
    chs.forEach((x, c) => b.copyToChannel(x, c));
    return b;
  };
  const got = (kind, data) => {
    sounds.kinds[kind] = sounds.defaults[kind] = data.map((l) => ({ v: l.v, takes: l.takes.map(toBuffer) }));
    if (onProgress) onProgress(kind, Object.keys(sounds.kinds).length, total);
  };
  const finish = () => {
    // The swell is the crash played backwards, so it rises into the next downbeat
    const c = sounds.kinds.crash[0].takes[0];
    sounds.swell = toBuffer(Array.from({ length: c.numberOfChannels }, (_, ch) => c.getChannelData(ch).slice().reverse()));
    return sounds;
  };
  const onPage = async () => {
    for (const kind of kinds) { got(kind, render(kind, rate)); await new Promise((r) => setTimeout(r)); }
    return finish();
  };
  if (typeof Worker === 'undefined') return onPage();
  return new Promise((resolve) => {
    let w;
    try { w = new Worker(new URL('./sound-worker.js', import.meta.url), { type: 'module' }); }
    catch (err) { resolve(onPage()); return; }
    w.onmessage = (e) => {
      if (e.data.done) { w.terminate(); resolve(finish()); }
      else got(e.data.kind, e.data.data);
    };
    w.onerror = () => { w.terminate(); sounds.kinds = {}; resolve(onPage()); };
    w.postMessage({ sr: rate, kinds });
  });
}

// Swap in the same kit rendered at another rate, keeping any sounds loaded onto pads
export function refresh(sounds, fresh) {
  Object.keys(fresh.kinds).forEach((k) => {
    if (sounds.kinds[k] === sounds.defaults[k]) sounds.kinds[k] = fresh.kinds[k];
    sounds.defaults[k] = fresh.kinds[k];
  });
  sounds.swell = fresh.swell;
  sounds.rate = fresh.rate;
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

export function makeKit(ctx, destination, sounds) {
  // ---- The master bus ----
  const master = ctx.createGain();
  master.gain.value = 0.75;
  const glue = ctx.createWaveShaper(), comp = ctx.createDynamicsCompressor(), limit = ctx.createDynamicsCompressor();
  const volume = ctx.createGain(), analyser = ctx.createAnalyser();
  glue.curve = curve(1.15); glue.oversample = '2x';
  comp.threshold.value = -14; comp.ratio.value = 3; comp.knee.value = 8; comp.attack.value = 0.008; comp.release.value = 0.14;
  limit.threshold.value = -1.5; limit.ratio.value = 20; limit.knee.value = 0; limit.attack.value = 0.002; limit.release.value = 0.08;
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.7;
  master.connect(glue); glue.connect(comp); comp.connect(limit); limit.connect(volume); volume.connect(analyser); analyser.connect(destination);

  // ---- The room: an impulse response from drums.js ----
  const verb = ctx.createConvolver(), wet = ctx.createGain();
  verb.buffer = roomBuffer(ctx);
  wet.gain.value = 0.42;
  verb.connect(wet); wet.connect(master);

  // ---- Channels ----
  const chans = {}, ducks = [], levels = {}, pans = {};
  function chan(kind) {
    if (chans[kind]) return chans[kind];
    const m = MIX[kind], input = ctx.createGain();
    let node = input;
    // The bass dips on every kick, so the beat pumps
    if (kind === 'bass') { const dk = ctx.createGain(); node.connect(dk); node = dk; ducks.push(dk); }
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
    } else fader.connect(master);
    if (m[1]) { const send = ctx.createGain(); send.gain.value = m[1]; fader.connect(send); send.connect(verb); }
    input.fader = fader;
    chans[kind] = input;
    return input;
  }

  // ---- The drums ----
  // A hit: the take from the layer nearest in strength, any take but the one played last, scaled to the exact
  // velocity. Sounds with only one layer get duller as well as quieter when hit softly, as real ones do.
  const lastTake = {};
  function hit(kind, t, v) {
    const layers = sounds.kinds[kind];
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
  let openHat = null, crashes = [];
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

  // ---- The bass ----
  // Up to peak in `attack`, then an exponential fall that's all but gone after `decay`
  function env(param, t, peak, attack, decay) {
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(peak, t + attack);
    param.setTargetAtTime(0, t + attack, decay / 4);
  }
  let lastBass = 0;
  // Synth: two detuned saws and a square an octave down through a resonant low-pass, a sine under it for weight.
  // With wobble, the filter opens and closes in time (wobbles a second).
  function synthBass(t, f, dur, wobble) {
    const lp = ctx.createBiquadFilter(), amp = ctx.createGain(), out = chan('bass');
    lp.type = 'lowpass'; lp.Q.value = wobble ? 9 : 4;
    [['sawtooth', f, 0, 0.3], ['sawtooth', f, 14, 0.3], ['square', f / 2, 0, 0.25]].forEach((p) => {
      const s = ctx.createOscillator(), g = ctx.createGain();
      s.type = p[0]; s.frequency.value = p[1]; s.detune.value = p[2]; g.gain.value = p[3];
      s.connect(g); g.connect(lp); s.start(t); s.stop(t + dur + 0.15);
    });
    if (wobble) {
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lp.frequency.value = 900; lfo.frequency.value = wobble; depth.gain.value = 800;
      lfo.connect(depth); depth.connect(lp.frequency); lfo.start(t); lfo.stop(t + dur + 0.15);
    } else {
      lp.frequency.setValueAtTime(2600, t);
      lp.frequency.setTargetAtTime(420, t, Math.min(dur, 0.25) / 2);
    }
    amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(0.65, t + 0.008);
    amp.gain.setValueAtTime(0.65, t + dur); amp.gain.setTargetAtTime(0, t + dur, 0.03);
    lp.connect(amp); amp.connect(out);
    const sub = ctx.createOscillator(), sg = ctx.createGain();
    sub.frequency.value = f;
    env(sg.gain, t, 0.35, 0.008, dur + 0.1);
    sub.connect(sg); sg.connect(out); sub.start(t); sub.stop(t + dur + 0.2);
  }
  // The 808: a sine an octave down with a punchy start, sliding from the last note if asked, and a quiet second
  // harmonic so laptop speakers can hear it
  function bass808(t, f, dur, glide) {
    f /= 2;
    const out = chan('bass'), o = ctx.createOscillator(), h = ctx.createOscillator(), g = ctx.createGain(), hg = ctx.createGain();
    if (glide && lastBass) { o.frequency.setValueAtTime(lastBass, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08); }
    else { o.frequency.setValueAtTime(f * 1.8, t); o.frequency.setTargetAtTime(f, t, 0.012); }
    lastBass = f;
    h.frequency.value = f * 2;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.004);
    g.gain.setTargetAtTime(0.7, t + 0.004, 0.1); g.gain.setTargetAtTime(0, t + dur, 0.06);
    env(hg.gain, t, 0.12, 0.004, dur);
    o.connect(g); h.connect(hg); g.connect(out); hg.connect(out);
    o.start(t); h.start(t); o.stop(t + dur + 0.4); h.stop(t + dur + 0.4);
  }

  return {
    ctx, analyser, master, volume,
    // Play an instrument at time t (seconds on this context's clock), velocity 0 to 1; len is only for the swell
    play(kind, t, v, len) {
      t = Math.max(ctx.currentTime, t);
      if (kind === 'choke') { crashes.forEach((g) => cut(g, t)); crashes = []; return; }
      if (kind === 'swell') { swell(t, v, len); return; }
      if (kind === 'hat' || kind === 'open') cut(openHat, t);
      const g = hit(kind, t, v);
      if (!g) return;
      if (kind === 'open') openHat = g;
      if (kind === 'crash') { crashes.push(g); if (crashes.length > 4) crashes.shift(); }
      if (kind === 'kick' || kind === 'boom') ducks.forEach((d) => { d.gain.setTargetAtTime(0.35, t, 0.006); d.gain.setTargetAtTime(1, t + 0.04, 0.07); });
    },
    // A bass note: midi number, length in seconds, and the line's sound ('synth', '808' with optional glide, wobble)
    bass(t, midi, dur, line) {
      const f = mtof(midi);
      if (line.type === '808') bass808(t, f, dur, line.glide);
      else synthBass(t, f, dur, line.wobble || 0);
    },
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
    // Swap a drum for a sound of your own (an AudioBuffer), or put the original back with no buffer
    load(kind, buffer) {
      sounds.kinds[kind] = buffer ? [{ v: 1, takes: [buffer] }] : sounds.defaults[kind];
    }
  };
}

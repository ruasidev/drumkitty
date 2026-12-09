// BURN TO CD: a WAV file, 16-bit stereo, the format every CD burner in 2003 wanted. encodeWav is plain arithmetic (it's
// tested); render() plays the beat into an offline audio context, which runs faster than real time.
import { makeKit } from './engine.js';
import { fillFor, sixteenth, METERS } from './sequencer.js';
import { compileBar } from './beats.js';

// channels: one Float32Array per channel, all the same length. Returns the whole file as an ArrayBuffer.
export function encodeWav(channels, sampleRate) {
  const nch = channels.length, frames = channels[0].length, bytes = frames * nch * 2;
  const buf = new ArrayBuffer(44 + bytes), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nch, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * nch * 2, true); v.setUint16(32, nch * 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, bytes, true);
  let o = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < nch; c++) {
      const x = Math.max(-1, Math.min(1, channels[c][i]));
      v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true);
      o += 2;
    }
  }
  return buf;
}

// Render `bars` bars of a beat and return a WAV Blob. opts: { fills, humanize, bass, keys (on or off), levels and
// pans (as in the mixer), sounds (the kit, from loadKit), extras (from loadExtras), custom (sounds loaded onto pads) }
export async function render(beat, bars, opts) {
  const steps = METERS[beat.meter].steps, sd = sixteenth(beat.bpm), tail = 2.5;
  const rate = opts.sounds.rate, length = Math.ceil((bars * steps * sd + tail) * rate);
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new OAC(2, length, rate);
  const kit = makeKit(ctx, ctx.destination, opts.sounds, opts.extras);
  Object.keys(opts.levels || {}).forEach((id) => kit.level(id, opts.levels[id]));
  Object.keys(opts.pans || {}).forEach((id) => kit.pan(id, opts.pans[id]));
  Object.keys(opts.custom || {}).forEach((id) => kit.load(id, opts.custom[id]));
  kit.volume.gain.value = 1;
  kit.transport(true);
  for (let bar = 0; bar < bars; bar++) {
    const t0 = 0.05 + bar * steps * sd;
    for (const e of compileBar(beat, bar, { fills: opts.fills, plan: fillFor(beat, bar), humanize: opts.humanize })) {
      const t = t0 + e.pos * sd + e.ms / 1000;
      if (e.kind === 'bass') { if (opts.bass !== false) kit.bass(t, e.midi, e.dur * sd - 0.02, beat.bass); }
      else if (e.kind === 'keys') { if (opts.keys !== false) kit.keys(t, e.midi, e.v, e.dur * sd - 0.03); }
      else kit.play(e.kind, t, e.v, e.len ? e.len * sd : undefined);
    }
  }
  const out = await ctx.startRendering();
  const chans = [];
  for (let c = 0; c < out.numberOfChannels; c++) chans.push(out.getChannelData(c));
  return new Blob([encodeWav(chans, out.sampleRate)], { type: 'audio/wav' });
}

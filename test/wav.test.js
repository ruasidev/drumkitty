import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeWav } from '../src/wav.js';

test('the WAV header says what the data is', () => {
  const l = new Float32Array([0, 0.5, -0.5, 1]), r = new Float32Array([0, -1, 2, -2]);
  const v = new DataView(encodeWav([l, r], 44100));
  const str = (o, n) => String.fromCharCode(...new Uint8Array(v.buffer, o, n));
  assert.equal(str(0, 4), 'RIFF'); assert.equal(str(8, 4), 'WAVE'); assert.equal(str(36, 4), 'data');
  assert.equal(v.getUint16(22, true), 2, 'stereo');
  assert.equal(v.getUint32(24, true), 44100, 'sample rate');
  assert.equal(v.getUint16(34, true), 16, '16 bit');
  assert.equal(v.getUint32(40, true), 4 * 2 * 2, 'data size');
  assert.equal(v.byteLength, 44 + 16);
});

test('samples are interleaved and clipped to full scale', () => {
  const v = new DataView(encodeWav([new Float32Array([0.5, 2]), new Float32Array([-0.5, -2])], 8000));
  assert.equal(v.getInt16(44, true), 16383, 'half scale (0.5 x 32767, truncated)');
  assert.equal(v.getInt16(46, true), -16384);
  assert.equal(v.getInt16(48, true), 32767, 'clipped high');
  assert.equal(v.getInt16(50, true), -32768, 'clipped low');
});

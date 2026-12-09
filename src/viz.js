// The meters: the Visualizer window (bars like the old media players, or an oscilloscope) and the little VU meter on
// the player. Both read the master bus. Everything is drawn in hard pixels, nothing smoothed or glowing.
export function meters(vizCv, vuCv, analyser, left, right) {
  const v = vizCv.getContext('2d'), vu = vuCv.getContext('2d');
  const freq = new Uint8Array(analyser.frequencyBinCount), wave = new Float32Array(1024), scope = new Uint8Array(analyser.fftSize);
  const peaks = new Float32Array(64), held = [0, 0];
  const state = { mode: 'bars' };
  const level = (an) => {
    an.getFloatTimeDomainData(wave);
    let sum = 0;
    for (let i = 0; i < wave.length; i++) sum += wave[i] * wave[i];
    return Math.min(1, Math.sqrt(sum / wave.length) * 3.2);
  };
  // Pixel-sized canvases: one canvas pixel per screen pixel, so the blocks stay crisp
  function fit(cv) {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (w && h && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; }
  }
  // Bar colours bottom to top: green, then yellow, then red
  const colour = (f) => (f > 0.8 ? '#ff2a1a' : f > 0.55 ? '#f0e020' : '#20d020');
  function frame() {
    requestAnimationFrame(frame);
    if (vizCv.offsetParent) {
      fit(vizCv);
      const W = vizCv.width, H = vizCv.height;
      v.fillStyle = '#000';
      v.fillRect(0, 0, W, H);
      if (state.mode === 'bars') {
        analyser.getByteFrequencyData(freq);
        const bars = Math.max(8, Math.min(64, Math.floor(W / 9))), bw = Math.floor(W / bars) - 2, nyq = analyser.context.sampleRate / 2;
        for (let b = 0; b < bars; b++) {
          const f0 = 40 * Math.pow(400, b / bars), f1 = 40 * Math.pow(400, (b + 1) / bars);
          const i0 = Math.floor(f0 / nyq * freq.length), i1 = Math.max(i0 + 1, Math.floor(f1 / nyq * freq.length));
          let m = 0;
          for (let i = i0; i < i1; i++) m = Math.max(m, freq[i]);
          const val = Math.pow(m / 255, 1.3), x = 1 + b * (bw + 2), segs = Math.floor(H / 3);
          for (let s = 0; s < segs * val; s++) { v.fillStyle = colour(s / segs); v.fillRect(x, H - 3 - s * 3, bw, 2); }
          peaks[b] = Math.max(peaks[b] - 0.01, val);
          v.fillStyle = '#c0c0c0';
          v.fillRect(x, H - 3 - Math.floor(peaks[b] * segs) * 3, bw, 1);
        }
      } else {
        analyser.getByteTimeDomainData(scope);
        v.fillStyle = '#20d020';
        for (let x = 0; x < W; x++) {
          const y = Math.floor(scope[Math.floor(x / W * scope.length)] / 255 * (H - 2));
          v.fillRect(x, y, 1, 2);
        }
      }
    }
    // The VU meter: two rows of LEDs, left and right
    if (vuCv.offsetParent) {
      fit(vuCv);
      const VW = vuCv.width, VH = vuCv.height, SEG = 10;
      vu.fillStyle = '#000';
      vu.fillRect(0, 0, VW, VH);
      [left, right].forEach((an, c) => {
        held[c] = Math.max(held[c] * 0.9, level(an));
        const y = c ? Math.floor(VH / 2) + 2 : 4, h = Math.floor(VH / 2) - 6, sw = Math.floor((VW - 6) / SEG);
        for (let s = 0; s < SEG; s++) {
          vu.fillStyle = s / SEG < held[c] ? colour(s / SEG) : '#1a1a1a';
          vu.fillRect(3 + s * sw, y, sw - 1, h);
        }
      });
    }
  }
  requestAnimationFrame(frame);
  return state;
}

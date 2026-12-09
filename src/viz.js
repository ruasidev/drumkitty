// The meters: the little VU meter on the player, and any number of Visualizer windows, each in a mode of its own.
// They all read the master bus once a frame. The beat wheel, the starfield and friends also hear about every hit
// (hit) and where the bar is (bar, step), so they move with the drums rather than just the sound. Everything is
// drawn in hard pixels, nothing smoothed or glowing, the way a media player did it in 2003.
export const MODES = {
  bars: 'Bars', scope: 'Oscilloscope', waterfall: 'Waterfall', wheel: 'Beat Wheel',
  starfield: 'Starfield', mystify: 'Mystify', tunnel: 'Tunnel', needles: 'VU Needles'
};

// Bar colours bottom to top: green, then yellow, then red
const ledColour = (f) => (f > 0.8 ? '#ff2a1a' : f > 0.55 ? '#f0e020' : '#20d020');
// The waterfall's palette, quiet to loud: black, deep blue, purple, red, orange, yellow, white
const FIRE = [[0, 0, 0], [0, 0, 90], [90, 0, 140], [200, 0, 60], [255, 110, 0], [255, 230, 0], [255, 255, 255]];
const fire = Array.from({ length: 256 }, (_, i) => {
  const x = i / 255 * (FIRE.length - 1), k = Math.min(FIRE.length - 2, Math.floor(x)), f = x - k;
  return 'rgb(' + FIRE[k].map((c, j) => Math.round(c + (FIRE[k + 1][j] - c) * f)).join(',') + ')';
});
// Draw order for the beat wheel, inside out: feet, hands, metal, the silly ones
const WHEEL = ['kick', 'boom', 'snare', 'clap', 'rim', 'tomLo', 'tomMid', 'tomHi', 'hat', 'open', 'shaker', 'bell', 'ride', 'crash', 'scratch', 'horn'];

// colours: each drum's colour, for the beat wheel
export function createViz(colours) {
  const views = new Set();
  let an = null, left = null, right = null, vuCv = null, vu = null;
  const freq = new Uint8Array(1024), wave = new Float32Array(2048), side = new Float32Array(1024);
  const d = { level: 0, low: 0, kick: 0, snare: 0, hue: 0 };
  const held = [0, 0];
  const beat = { steps: 16, s: -1, hits: {}, lit: {} };

  // Pixel-sized canvases: one canvas pixel per screen pixel, so the blocks stay crisp
  function fit(cv) {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (w && h && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; return true; }
    return false;
  }
  const rms = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length); };

  // ---- The modes: each draws one frame into g (W x H), keeping what it needs between frames in st ----
  const DRAW = {
    bars(g, W, H, st) {
      st.peaks = st.peaks || new Float32Array(64);
      const bars = Math.max(8, Math.min(64, Math.floor(W / 9))), bw = Math.floor(W / bars) - 2, nyq = an.context.sampleRate / 2, segs = Math.floor(H / 3);
      for (let b = 0; b < bars; b++) {
        const i0 = Math.floor(40 * Math.pow(400, b / bars) / nyq * freq.length), i1 = Math.max(i0 + 1, Math.floor(40 * Math.pow(400, (b + 1) / bars) / nyq * freq.length));
        let m = 0;
        for (let i = i0; i < i1; i++) m = Math.max(m, freq[i]);
        const val = Math.pow(m / 255, 1.3), x = 1 + b * (bw + 2);
        for (let s = 0; s < segs * val; s++) { g.fillStyle = ledColour(s / segs); g.fillRect(x, H - 3 - s * 3, bw, 2); }
        st.peaks[b] = Math.max(st.peaks[b] - 0.01, val);
        g.fillStyle = '#c0c0c0';
        g.fillRect(x, H - 3 - Math.floor(st.peaks[b] * segs) * 3, bw, 1);
      }
    },
    // A green trace on a graticule, like the one on the bench
    scope(g, W, H) {
      g.fillStyle = '#0a2a0a';
      for (let i = 1; i < 8; i++) { g.fillRect(Math.floor(W * i / 8), 0, 1, H); g.fillRect(0, Math.floor(H * i / 8), W, 1); }
      g.fillStyle = '#145214';
      g.fillRect(0, Math.floor(H / 2), W, 1); g.fillRect(Math.floor(W / 2), 0, 1, H);
      g.fillStyle = '#40ff40';
      let last = null;
      for (let x = 0; x < W; x++) {
        const y = Math.floor((0.5 - wave[Math.floor(x / W * wave.length)] * 0.45) * (H - 2));
        g.fillRect(x, last === null ? y : Math.min(y, last), 1, last === null ? 2 : Math.abs(y - last) + 2);
        last = y;
      }
    },
    // The spectrum scrolling right to left, quiet black to loud white, low notes at the bottom
    waterfall(g, W, H, st, cv) {
      if (!st.init) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); st.init = true; }
      g.drawImage(cv, -2, 0);
      const nyq = an.context.sampleRate / 2;
      for (let y = 0; y < H; y++) {
        const f = 30 * Math.pow(600, 1 - y / H), i = Math.min(freq.length - 1, Math.floor(f / nyq * freq.length));
        g.fillStyle = fire[freq[i]];
        g.fillRect(W - 2, y, 2, 1);
      }
    },
    // One ring per drum the bar uses, inside out; a segment per step, lit up when it's hit; a hand sweeping round
    wheel(g, W, H) {
      const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 6;
      const kinds = WHEEL.filter((k) => beat.hits[k]);
      if (!kinds.length) kinds.push('kick');
      const ring = Math.max(3, Math.min(24, (R - 14) / kinds.length)), seg = Math.PI * 2 / beat.steps, now = performance.now();
      g.lineWidth = Math.max(2, ring - 2);
      kinds.forEach((k, i) => {
        const r = 14 + ring * (i + 0.5), hits = beat.hits[k] || {};
        for (let s = 0; s < beat.steps; s++) {
          const lit = beat.lit[k + s], fresh = lit && now - lit < 300;
          g.strokeStyle = hits[s] ? (fresh ? '#fff' : colours[k] || '#888') : '#1c1c1c';
          g.globalAlpha = hits[s] && !fresh ? 0.45 + 0.5 * hits[s] : 1;
          g.beginPath();
          g.arc(cx, cy, r, -Math.PI / 2 + s * seg + 0.04, -Math.PI / 2 + (s + 1) * seg - 0.04);
          g.stroke();
        }
      });
      g.globalAlpha = 1;
      if (beat.s >= 0) {
        const a = -Math.PI / 2 + (beat.s + 0.5) * seg;
        g.fillStyle = '#ff2a1a';
        for (let r = 6; r < 14 + ring * kinds.length; r += 2) g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 2, 2);
      }
      g.fillStyle = d.kick > 0.3 ? '#fff' : '#555';
      g.fillRect(Math.round(cx) - 3, Math.round(cy) - 3, 6, 6);
    },
    // The screensaver: flying through stars, faster with the music, a jump forward on every kick
    starfield(g, W, H, st) {
      if (!st.stars) st.stars = Array.from({ length: 220 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() }));
      const speed = 0.004 + d.level * 0.03 + d.kick * 0.05, cx = W / 2, cy = H / 2;
      for (const s of st.stars) {
        s.z -= speed;
        if (s.z <= 0.02) { s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; s.z = 1; }
        const px = Math.round(cx + s.x / s.z * cx * 0.6), py = Math.round(cy + s.y / s.z * cy * 0.6);
        if (px < 0 || py < 0 || px >= W || py >= H) { s.z = 1; continue; }
        const size = s.z < 0.25 ? 3 : s.z < 0.55 ? 2 : 1, c = Math.round(255 * Math.min(1, 1.2 - s.z));
        g.fillStyle = d.snare > 0.3 && size === 3 ? '#ffd0ff' : 'rgb(' + c + ',' + c + ',' + c + ')';
        g.fillRect(px, py, size, size);
      }
    },
    // The other screensaver: two shapes bouncing round the screen trailing copies of themselves. The music sets the
    // speed, and a snare changes the colours.
    mystify(g, W, H, st) {
      if (!st.shapes) st.shapes = [0, 1].map(() => ({ pts: Array.from({ length: 4 }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: Math.random() * 4 - 2, vy: Math.random() * 4 - 2 })), trail: [], hue: Math.random() * 360 }));
      const speed = 0.5 + d.level * 3 + d.kick * 2;
      st.shapes.forEach((sh) => {
        if (d.snare > 0.6 && !sh.flipped) { sh.hue = (sh.hue + 90 + Math.random() * 120) % 360; sh.flipped = true; }
        if (d.snare < 0.3) sh.flipped = false;
        sh.pts.forEach((p) => {
          p.x += p.vx * speed; p.y += p.vy * speed;
          if (p.x < 0 || p.x > W) { p.vx = -p.vx; p.x = Math.max(0, Math.min(W, p.x)); }
          if (p.y < 0 || p.y > H) { p.vy = -p.vy; p.y = Math.max(0, Math.min(H, p.y)); }
        });
        sh.trail.unshift(sh.pts.map((p) => [Math.round(p.x) + 0.5, Math.round(p.y) + 0.5]));
        if (sh.trail.length > 7) sh.trail.pop();
        sh.trail.forEach((pts, i) => {
          g.strokeStyle = 'hsl(' + sh.hue + ', 100%, ' + (60 - i * 6) + '%)';
          g.lineWidth = 1;
          g.beginPath();
          pts.forEach((p, j) => (j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
          g.closePath();
          g.stroke();
        });
      });
    },
    // The last frame zoomed in, turned a little and fading, with the sound drawn as a ring on top. Kicks pump it.
    tunnel(g, W, H, st, cv) {
      if (!st.back) { st.back = document.createElement('canvas'); st.back.width = W; st.back.height = H; }
      st.back.getContext('2d').drawImage(cv, 0, 0);
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      g.save();
      g.imageSmoothingEnabled = false;
      g.globalAlpha = 0.9;
      const z = 1.05 + d.kick * 0.06;
      g.translate(W / 2, H / 2); g.rotate(0.015 + d.level * 0.03); g.scale(z, z); g.translate(-W / 2, -H / 2);
      g.drawImage(st.back, 0, 0);
      g.restore();
      d.hue = (d.hue + 1.5 + d.snare * 40) % 360;
      g.fillStyle = 'hsl(' + d.hue + ', 100%, 60%)';
      const r0 = Math.min(W, H) * (0.12 + d.low * 0.2), n = 160;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, r = r0 + wave[Math.floor(i / n * wave.length)] * r0 * 1.6;
        g.fillRect(Math.round(W / 2 + Math.cos(a) * r), Math.round(H / 2 + Math.sin(a) * r), 2, 2);
      }
    },
    // A pair of meters with needles, the way a tape deck has them: cream faces, red past 0 VU
    needles(g, W, H, st) {
      st.l = st.l || 0; st.r = st.r || 0;
      const vuOf = (x) => Math.max(0, Math.min(1, (20 * Math.log10(Math.max(1e-5, x * 1.6)) + 20) / 23));
      st.l += (vuOf(held[0]) - st.l) * 0.25; st.r += (vuOf(held[1]) - st.r) * 0.25;
      const mw = Math.floor((W - 18) / 2), mh = Math.min(H - 12, Math.floor(mw * 0.62));
      [st.l, st.r].forEach((val, c) => {
        const x0 = 6 + c * (mw + 6), y0 = Math.floor((H - mh) / 2), cx = x0 + mw / 2, cy = y0 + mh * 1.05, R = mh * 0.82;
        g.fillStyle = '#efe4c0'; g.fillRect(x0, y0, mw, mh);
        g.fillStyle = '#5a4a2a'; g.fillRect(x0, y0, mw, 1); g.fillRect(x0, y0, 1, mh);
        g.fillStyle = '#fffbe8'; g.fillRect(x0, y0 + mh - 1, mw, 1); g.fillRect(x0 + mw - 1, y0, 1, mh);
        // The scale: -20 to +3, the last stretch red
        for (let i = 0; i <= 23; i++) {
          const a = Math.PI * (1.25 + 0.5 * i / 23), red = i > 20, len = i % 5 === 0 || i === 20 ? 7 : 4;
          g.fillStyle = red ? '#c01010' : '#2a2010';
          for (let k = 0; k < len; k++) g.fillRect(Math.round(cx + Math.cos(a) * (R - k)), Math.round(cy + Math.sin(a) * (R - k)), red ? 2 : 1, red ? 2 : 1);
        }
        g.fillStyle = '#2a2010';
        g.font = '9px Silkscreen, monospace';
        g.fillText(c ? 'R' : 'L', x0 + 5, y0 + mh - 5);
        g.fillText('VU', cx - 6, y0 + mh * 0.62);
        // The needle swings from a pivot just under the face, so only the part over the face shows
        const a = Math.PI * (1.25 + 0.5 * val);
        g.fillStyle = '#111';
        for (let k = 0; k < R + 2; k++) {
          const x = Math.round(cx + Math.cos(a) * k), y = Math.round(cy + Math.sin(a) * k);
          if (y < y0 + mh - 1 && y > y0) g.fillRect(x, y, 1, 1);
        }
      });
    }
  };

  function frame() {
    requestAnimationFrame(frame);
    if (!an) return;
    an.getByteFrequencyData(freq);
    an.getFloatTimeDomainData(wave);
    left.getFloatTimeDomainData(side); held[0] = Math.max(held[0] * 0.9, Math.min(1, rms(side) * 3.2));
    right.getFloatTimeDomainData(side); held[1] = Math.max(held[1] * 0.9, Math.min(1, rms(side) * 3.2));
    let low = 0;
    for (let i = 1; i < 12; i++) low += freq[i];
    d.level = d.level * 0.8 + Math.min(1, rms(wave) * 3) * 0.2;
    d.low = d.low * 0.7 + low / 11 / 255 * 0.3;
    d.kick *= 0.88; d.snare *= 0.88;
    views.forEach((v) => {
      if (!v.cv.offsetParent) return;
      if (fit(v.cv)) v.st = {};
      const W = v.cv.width, H = v.cv.height;
      if (v.mode !== 'waterfall' && v.mode !== 'tunnel') { v.g.fillStyle = '#000'; v.g.fillRect(0, 0, W, H); }
      DRAW[v.mode](v.g, W, H, v.st, v.cv);
    });
    // The VU meter on the player: two rows of LEDs, left and right
    if (vuCv && vuCv.offsetParent) {
      fit(vuCv);
      const VW = vuCv.width, VH = vuCv.height, SEG = 10;
      vu.fillStyle = '#000';
      vu.fillRect(0, 0, VW, VH);
      held.forEach((h, c) => {
        const y = c ? Math.floor(VH / 2) + 2 : 4, hh = Math.floor(VH / 2) - 6, sw = Math.floor((VW - 6) / SEG);
        for (let s = 0; s < SEG; s++) { vu.fillStyle = s / SEG < h ? ledColour(s / SEG) : '#1a1a1a'; vu.fillRect(3 + s * sw, y, sw - 1, hh); }
      });
    }
  }
  requestAnimationFrame(frame);

  return {
    // Start listening to the master bus (its analyser, and one per side for the meters)
    connect(analyser, l, r, vuCanvas) { an = analyser; left = l; right = r; vuCv = vuCanvas; vu = vuCanvas.getContext('2d'); },
    // A canvas to draw in, in a mode; returns the view, whose mode can be changed with setMode
    add(cv, mode) {
      const v = { cv, g: cv.getContext('2d'), mode: MODES[mode] ? mode : 'bars', st: {} };
      v.setMode = (m) => { v.mode = m; v.st = {}; };
      views.add(v);
      return v;
    },
    remove(v) { views.delete(v); },
    // A drum was hit (as it's heard)
    hit(kind, v) {
      if (kind === 'kick' || kind === 'boom') d.kick = Math.max(d.kick, v);
      if (kind === 'snare' || kind === 'clap') d.snare = Math.max(d.snare, v);
      if (beat.s >= 0) beat.lit[kind + beat.s] = performance.now();
    },
    // A new bar starts: what it plays (compiled events) and how many steps it has
    bar(compiled, steps) {
      beat.steps = steps; beat.hits = {}; beat.lit = {};
      compiled.forEach((e) => {
        if (e.kind === 'bass' || e.kind === 'keys' || e.at < 0) return;
        const s = Math.min(steps - 1, Math.floor(e.at)), h = beat.hits[e.kind] || (beat.hits[e.kind] = {});
        h[s] = Math.max(h[s] || 0, Math.min(1, e.v));
      });
    },
    step(s) { beat.s = s; }
  };
}

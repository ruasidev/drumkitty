// A knob: drag up and down (or scroll, or use the arrow keys) to turn it, double-click to reset. It's a slider to
// screen readers. The dial turns from -135° to +135°.
export function knob({ label, min, max, value, step, format, onChange }) {
  const el = document.createElement('div');
  el.className = 'knob';
  el.innerHTML = '<div class="knob-dial" tabindex="0" role="slider"></div><small></small><output></output>';
  const dial = el.querySelector('.knob-dial'), out = el.querySelector('output');
  el.querySelector('small').textContent = label;
  dial.setAttribute('aria-label', label);
  dial.setAttribute('aria-valuemin', min);
  dial.setAttribute('aria-valuemax', max);
  const start = value;
  const set = (v, quiet) => {
    v = Math.min(max, Math.max(min, Math.round(v / step) * step));
    value = +v.toFixed(4);
    dial.style.setProperty('--a', (-135 + 270 * (value - min) / (max - min)) + 'deg');
    dial.setAttribute('aria-valuenow', value);
    dial.setAttribute('aria-valuetext', format(value));
    out.textContent = format(value);
    if (!quiet) onChange(value);
  };
  let drag = null;
  dial.addEventListener('pointerdown', (e) => { drag = { y: e.clientY, v: value }; dial.setPointerCapture(e.pointerId); e.preventDefault(); });
  dial.addEventListener('pointermove', (e) => { if (drag) set(drag.v + (drag.y - e.clientY) * (max - min) / 160); });
  dial.addEventListener('pointerup', () => { drag = null; });
  dial.addEventListener('dblclick', () => set(start));
  dial.addEventListener('wheel', (e) => { e.preventDefault(); set(value - Math.sign(e.deltaY) * step); }, { passive: false });
  dial.addEventListener('keydown', (e) => {
    const big = (max - min) / 10;
    const by = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: big, PageDown: -big }[e.key];
    if (by === undefined) return;
    e.preventDefault(); e.stopPropagation();
    set(value + by);
  });
  set(value, true);
  return { el, set: (v) => set(v, true) };
}

// Seven-segment digits for the player's display, drawn as SVG so every unlit segment sits exactly under its lit one,
// the way a real LCD shows its ghost 8s. A '.' lights the decimal point of the digit before it.
const H = (y, x1, x2) => `M${x1} ${y}l1-1h${x2 - x1 - 2}l1 1-1 1h${-(x2 - x1 - 2)}z`;
const V = (x, y1, y2) => `M${x} ${y1}l1 1v${y2 - y1 - 2}l-1 1-1-1v${-(y2 - y1 - 2)}z`;
const SEG = { a: H(1, 2, 10), g: H(11, 2, 10), d: H(21, 2, 10), f: V(1, 2, 10), b: V(11, 2, 10), e: V(1, 12, 20), c: V(11, 12, 20) };
const LIT = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' };
const W = 16;

// Show `text` in `cells` digit positions (padded on the left with blanks)
export function segments(el, text, cells) {
  if (el.dataset.shown === text) return;
  el.dataset.shown = text;
  const digits = [];
  for (const ch of String(text)) {
    if (ch === '.' && digits.length) digits[digits.length - 1].dp = true;
    else digits.push({ ch: LIT[ch] === undefined ? ' ' : ch, dp: false });
  }
  while (digits.length < cells) digits.unshift({ ch: ' ', dp: false });
  let off = '', on = '';
  digits.forEach((d, i) => {
    const x = i * W;
    Object.keys(SEG).forEach((s) => {
      const path = `<path transform="translate(${x} 0)" d="${SEG[s]}"/>`;
      if (LIT[d.ch].includes(s)) on += path; else off += path;
    });
    const dot = `<rect x="${x + 13}" y="20" width="2" height="2"/>`;
    if (d.dp) on += dot; else off += dot;
  });
  el.innerHTML = `<svg viewBox="-1 0 ${digits.length * W} 22" width="${digits.length * W * 1.18}" height="26" aria-hidden="true"><g transform="skewX(-5)"><g class="seg-off">${off}</g><g class="seg-on">${on}</g></g></svg>` +
    `<span class="sr">${text}</span>`;
}

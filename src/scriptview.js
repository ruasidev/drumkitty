// Beat Script, coloured in the way the code editors of 2003 did it: settings in blue, each drum in its own colour,
// loud steps bold and ghost notes faint, comments green, the line with a mistake underlined in red. While the beat
// plays, the step it's on lights up in every line (now: { bar, s, steps }).
import { KIT_IDS } from './sequencer.js';
import { COMMENT } from './beats.js';

const SETTINGS = new Set(['name', 'bpm', 'meter', 'swing', 'swing8', 'fills', 'crash', 'kit', 'each', 'event']);
const GROUP = { kick: 1, snare: 1, clap: 1, rim: 1, hat: 2, open: 2, shaker: 2, bell: 2, tomHi: 3, tomMid: 3, tomLo: 3, crash: 4, ride: 4, boom: 5, scratch: 5, horn: 5, bass: 3, keys: 5 };
const GRID = { x: 'gx', o: 'go', g: 'gg', r: 'gr', t: 'gr', R: 'gr', f: 'gf', '?': 'gq', '.': 'gdot', '|': 'gbar', ',': 'gsep', '-': 'ghold' };
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const span = (cls, text) => '<span class="' + cls + '">' + esc(text) + '</span>';

// Which grid character in a drum or bass line is playing now: [grid index, position in it], or null
function playing(val, now) {
  const words = val.trim().split(/\s+/), loop = words.includes('loop');
  const grids = words.filter((w) => /^[.|,xogrtRf?1-9a-gA-G-]+$/.test(w)).join(' ').split(',').map((g) => g.replace(/[|\s]/g, '')).filter(Boolean);
  if (!grids.length) return null;
  const k = loop ? 0 : now.bar % grids.length, len = grids[k].length;
  const pos = loop ? (now.bar * now.steps + now.s) % len : len < now.steps && now.steps % len === 0 ? now.s % len : now.s;
  return pos < len ? [k, pos] : null;
}

function line(text, now) {
  const m0 = COMMENT.exec(text), hash = m0 ? m0.index + m0[1].length : -1;
  const code = hash < 0 ? text : text.slice(0, hash), comment = hash < 0 ? '' : text.slice(hash);
  const m = /^(\s*)([A-Za-z]\w*)(\s*:)(.*)$/.exec(code);
  let out;
  if (!m) out = esc(code);
  else {
    const [, lead, key, colon, val] = m;
    const isDrum = KIT_IDS.includes(key) || key === 'bass';
    out = esc(lead) + span(SETTINGS.has(key) ? 'k' : isDrum || key === 'keys' ? 'i c' + GROUP[key] : 'k', key) + esc(colon);
    if (key === 'each') out += code_(val);
    else if (key === 'keys') out += chords(val, now);
    else if (isDrum) out += grid(val, now && playing(val, now));
    else out += val.replace(/(\d+(?:\.\d+)?)|([^\d]+)/g, (t, n, rest) => (n ? span('n', n) : esc(rest)));
  }
  return out + (comment ? span('c', comment) : '');
}
// A drum line: the grid characters, then options (nudge=8 gain=0.9 loop...)
function grid(val, at) {
  let out = '', k = 0, pos = 0, opts = false;
  for (const w of val.split(/(\s+)/)) {
    if (/^\s+$/.test(w) || !w) { out += w; continue; }
    if (opts || !/^[.|,xogrtRf?1-9a-gA-G-]+$/.test(w)) {
      opts = true;
      out += w.includes('(') ? span('fn', w) : span('opt', w);
      continue;
    }
    for (const ch of w) {
      if (ch === ',') { out += span('gsep', ch); k++; pos = 0; continue; }
      const cls = GRID[ch] || (/\d/.test(ch) ? 'gd' : /[a-gA-G]/.test(ch) ? 'gn' : '');
      const isNow = at && ch !== '|' && at[0] === k && at[1] === pos;
      out += span(cls + (isNow ? ' now' : ''), ch);
      if (ch !== '|') pos++;
    }
  }
  return out;
}
// A keys line: chord names and their lengths; the chord sounding now lit up
function chords(val, now) {
  const lines = val.split(',');
  return lines.map((l, k) => {
    const current = now && now.bar % lines.length === k;
    let at = 0;
    return l.split(/(\s+)/).map((w) => {
      if (!w || /^\s+$/.test(w)) return w;
      if (w.includes('=')) return span('opt', w);
      const [name, len] = w.split(':'), size = len === undefined ? 4 : +len;
      const isNow = current && name !== '.' && now.s >= at && now.s < at + size;
      at += size;
      return span((name === '.' ? 'gdot' : 'ch') + (isNow ? ' now' : ''), name) + (len !== undefined ? span('len', ':' + len) : '');
    }).join('');
  }).join(span('gsep', ','));
}
// JavaScript, lightly: strings, numbers, a few keywords
function code_(val) {
  return val.replace(/('[^']*'|"[^"]*")|(\b\d+(?:\.\d+)?\b)|(\b(?:bar|rng|return|const|let|function|if|else|true|false)\b)|([^'"\d\w]+|\w+)/g,
    (t, str, num, kw, rest) => (str ? span('s', str) : num ? span('n', num) : kw ? span('kw', kw) : esc(rest)));
}

// The whole script as coloured HTML, and the line numbers for the gutter (lines with errors marked)
export function highlight(text, errors, now) {
  const lines = text.split('\n');
  return {
    html: lines.map((l, i) => (errors.has(i + 1) ? '<span class="err">' + line(l, now) + '</span>' : line(l, now))).join('\n') + '\n',
    gutter: lines.map((l, i) => (errors.has(i + 1) ? '<b class="err">' + (i + 1) + '</b>' : i + 1)).join('\n') + '\n'
  };
}

// BEATCODE.EXE on screen: a DOS program in the Command Prompt window, blue like the editors of the day. The code on
// the left; on the right the pattern, tracker style (a row per step, a column per drum, each hit's strength in hex,
// the row that's playing lit up); what the program printed underneath; the keys along the bottom; menus on top.
// It runs nothing itself: hooks.run(code, live) does, and says whether it worked.
import { KIT_IDS } from './sequencer.js';
import { readChords } from './beats.js';

const ABBR = { kick: 'BD', snare: 'SD', clap: 'CP', rim: 'RS', hat: 'HH', open: 'OH', shaker: 'SH', bell: 'CB', tomHi: 'HT', tomMid: 'MT',
  tomLo: 'LT', crash: 'CR', ride: 'RD', boom: '8O', scratch: 'SC', horn: 'AH' };
const KEYWORDS = new Set(['if', 'else', 'const', 'let', 'var', 'for', 'of', 'in', 'while', 'return', 'function', 'true', 'false', 'null', 'undefined', 'new', 'break', 'continue', 'switch', 'case', 'default']);
const API = new Set(['bpm', 'swing', 'swing8', 'kit', 'meter', 'fills', 'crashes', 'keys', 'bass', 'hit', 'fill', 'each', 'set', 'print', 'euclid', 'rand',
  'ghost', 'thin', 'rev', 'rotate', 'fast', 'slow', 'layer', 'loop', 'rep', 'chance', 'rnd', 'pick', 'pickOf', 'bar', 'steps', 'mem', 'rng', 'Math']);
const DRUMS = new Set(KIT_IDS);
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const NEW = `// NEW.BC - start here!! F5 runs it. F1 for help, F2 for examples.
bpm(100)

kick ('x...|....|x...|....')
snare('....|x...|....|x...')
hat  ('x.x.')
`;

// The code in DOS colours: keywords white, strings yellow, numbers red, comments green, drums magenta, the rest of
// what BEATCODE gives you cyan; the line with a mistake in red
function colour(code, errLine) {
  const html = code.replace(/(\/\/[^\n]*)|('(?:\\.|[^'\\\n])*'?|"(?:\\.|[^"\\\n])*"?|`(?:\\.|[^`\\])*`?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)|([\s\S])/g,
    (m, com, str, num, word) => {
      if (com) return '<span class="c">' + esc(com) + '</span>';
      if (str) return '<span class="s">' + esc(str) + '</span>';
      if (num) return '<span class="n">' + num + '</span>';
      if (word) return KEYWORDS.has(word) ? '<span class="k">' + word + '</span>' : DRUMS.has(word) ? '<span class="d">' + word + '</span>' : API.has(word) ? '<span class="a">' + word + '</span>' : word;
      return esc(m);
    });
  if (!errLine) return html + '\n';
  return html.split('\n').map((l, i) => (i + 1 === errLine ? '<span class="e">' + l + '</span>' : l)).join('\n') + '\n';
}

export function beatcodeScreen(el, hooks) {
  el.innerHTML = `
    <nav class="bc-menu"><button data-m="file"><u>F</u>ile</button><button data-m="run"><u>R</u>un</button><button data-m="examples"><u>E</u>xamples</button><button data-m="kit"><u>K</u>it</button><button data-m="help"><u>H</u>elp</button><span class="bc-name">BEATCODE.EXE</span></nav>
    <div class="bc-main">
      <section class="bc-box bc-code is-focus"><span class="bc-title">BEAT.BC</span>
        <div class="bc-ed"><pre class="bc-gutter" aria-hidden="true"></pre><div class="bc-area"><pre class="bc-hl" aria-hidden="true"></pre><textarea class="bc-in" spellcheck="false" autocomplete="off" wrap="off" aria-label="Beat program"></textarea></div></div>
      </section>
      <section class="bc-box bc-pat"><span class="bc-title">PATTERN</span><pre class="bc-grid"></pre></section>
    </div>
    <section class="bc-box bc-out"><span class="bc-title">OUTPUT</span><div class="bc-lines" role="log"></div></section>
    <footer class="bc-keys"><span><b>F1</b>=Help <b>F2</b>=Examples <b>F5</b>=Run <b>F8</b>=Stop <b>F9</b>=Kit <b>Alt+X</b>=Exit</span><span class="bc-stat"></span></footer>
    <div class="bc-drop" hidden></div>
    <div class="bc-dlg" hidden><span class="bc-title"></span><pre></pre><div class="bc-dlg-btns"></div></div>`;
  const $ = (s) => el.querySelector(s);
  const input = $('.bc-in'), hl = $('.bc-hl'), gutter = $('.bc-gutter'), grid = $('.bc-grid'), lines = $('.bc-lines');
  let errLine = 0, live = hooks.live !== false, running = false, pat = null, nowRow = -1, liveTimer = 0, saveTimer = 0;

  // ---- The code ----
  function paint() {
    hl.innerHTML = colour(input.value, errLine);
    gutter.textContent = input.value.split('\n').map((l, i) => String(i + 1).padStart(3)).join('\n') + '\n';
    scroll();
  }
  function scroll() { hl.scrollTop = input.scrollTop; hl.scrollLeft = input.scrollLeft; gutter.scrollTop = input.scrollTop; }
  function setCode(code) { input.value = code; errLine = 0; paint(); }
  input.addEventListener('scroll', scroll);
  input.addEventListener('input', () => {
    errLine = 0;
    paint();
    clearTimeout(saveTimer); saveTimer = setTimeout(() => hooks.save(input.value), 500);
    // Live coding: once it's running, changes are picked up after a pause, at the next bar
    if (live && running) { clearTimeout(liveTimer); liveTimer = setTimeout(() => go(true), 700); }
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); document.execCommand('insertText', false, '  '); }
  });

  // ---- Running ----
  function go(isLive) {
    const r = hooks.run(input.value, isLive);
    if (r.error) {
      const m = /^Line (\d+)/.exec(r.error);
      errLine = m ? +m[1] : 0;
      paint();
      print([{ text: r.error + (running ? '   (the last good version keeps playing)' : ''), cls: 'err' }]);
      return;
    }
    errLine = 0;
    paint();
    print([{ text: r.when === 'now' ? 'Running... (F8 to stop)' : 'Got it, from the next bar.', cls: 'dim' }]);
    running = true;
    status();
  }
  function halt() { running = false; hooks.stop(); print([{ text: 'Stopped.', cls: 'dim' }]); status(); }

  // ---- Output ----
  function print(list) {
    list.forEach((l) => {
      const d = document.createElement('div');
      d.textContent = typeof l === 'string' ? l : l.text;
      if (l.cls) d.className = 'o-' + l.cls;
      lines.appendChild(d);
    });
    while (lines.childElementCount > 200) lines.firstChild.remove();
    lines.scrollTop = lines.scrollHeight;
  }

  // ---- The pattern, tracker style ----
  // showBar: what this bar plays (compiled events), with the bar's beat for the chords and the bass
  function renderPattern() {
    if (!pat) { grid.textContent = ''; return; }
    const { compiled, steps, beat, bar } = pat, cells = {};
    compiled.forEach((e) => {
      if (e.kind === 'keys' || e.kind === 'bass' || !ABBR[e.kind]) return;
      const s = Math.max(0, Math.min(steps - 1, Math.floor(e.at))), c = (cells[e.kind] = cells[e.kind] || {});
      c[s] = { v: Math.max((c[s] || {}).v || 0, e.v), n: ((c[s] || {}).n || 0) + 1 };
    });
    const cols = KIT_IDS.filter((id) => cells[id]).slice(0, 10);
    const chords = beat.keys ? readChords(beat.keys.lines[bar % beat.keys.lines.length]) : null;
    const bass = beat.bass ? beat.bass.lines[bar % beat.bass.lines.length] : '';
    const chordAt = {};
    if (chords && typeof chords !== 'string') chords.forEach((c) => { for (let s = Math.floor(c.at); s < Math.min(steps, c.at + c.len); s++) chordAt[s] = s === Math.floor(c.at) ? c.name : '|'; });
    const out = ['<span class="h">   ' + cols.map((id) => ABBR[id]).join(' ') + (beat.keys ? ' CHORD ' : '') + (beat.bass ? ' BS' : '') + '</span>'];
    for (let s = 0; s < steps; s++) {
      let row = '<span class="' + (s % 4 === 0 ? 'r4' : 'r') + '">' + s.toString(16).toUpperCase().padStart(2, '0') + '</span> ';
      row += cols.map((id) => {
        const c = cells[id][s];
        if (!c) return '<span class="pe">..</span>';
        return '<span class="' + (c.v >= 0.8 ? 'p1' : c.v >= 0.5 ? 'p2' : 'p3') + '">' + Math.min(15, Math.round(c.v * 15)).toString(16).toUpperCase() + (c.n > 1 ? '*' : ' ') + '</span>';
      }).join(' ');
      if (beat.keys) row += ' <span class="ch">' + esc((chordAt[s] || '.').slice(0, 6).padEnd(6)) + '</span>';
      if (beat.bass) { const ch = bass[s] || '.'; row += ' <span class="bs">' + (/[a-g]/i.test(ch) ? ch.toUpperCase() + (ch === ch.toUpperCase() ? "'" : ' ') : ch === '-' ? '| ' : '. ') + '</span>'; }
      out.push(s === nowRow ? '<span class="now">' + row + '</span>' : row);
    }
    grid.innerHTML = out.join('\n');
    const now = grid.querySelector('.now');
    if (now) { const top = now.offsetTop - grid.offsetTop; if (top < grid.scrollTop || top > grid.scrollTop + grid.clientHeight - 20) grid.scrollTop = top - grid.clientHeight / 2; }
  }

  // ---- Menus, DOS style ----
  const drop = $('.bc-drop');
  const MENUS = {
    file: () => [['New', () => { setCode(NEW); hooks.save(input.value); }], ['From the Beat', () => { setCode(hooks.fromBeat()); hooks.save(input.value); print([{ text: 'The beat that\'s loaded, as a program. F5 runs it!', cls: 'dim' }]); }],
      ['Save as a Beat', () => print([hooks.saveBeat()])], null, ['Exit to DOS', () => hooks.exit(), 'Alt+X']],
    run: () => [['Run', () => go(false), 'F5'], ['Stop', halt, 'F8'], null, [(live ? '√ ' : '  ') + 'Live Coding', () => { live = !live; hooks.setLive(live); print([{ text: 'Live coding ' + (live ? 'on: changes go in at the next bar as u type :D' : 'off: F5 to put changes in'), cls: 'dim' }]); }]],
    examples: () => Object.keys(hooks.examples).map((name) => [name, () => example(name)]),
    kit: () => Object.entries(hooks.kits).map(([id, name]) => [(hooks.kit() === id ? '√ ' : '  ') + name, () => setKit(id)]),
    help: () => [['Help', help, 'F1'], ['About BEATCODE', about]]
  };
  function openMenu(name) {
    const btn = $('[data-m="' + name + '"]');
    el.querySelectorAll('.bc-menu button').forEach((b) => b.classList.toggle('is-open', b === btn));
    drop.innerHTML = '';
    MENUS[name]().forEach((it) => {
      if (!it) { drop.appendChild(document.createElement('hr')); return; }
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = '<span></span><kbd>' + (it[2] || '') + '</kbd>';
      b.firstChild.textContent = it[0];
      b.addEventListener('click', () => { closeMenu(); it[1](); input.focus(); });
      drop.appendChild(b);
    });
    drop.style.left = (btn.offsetLeft) + 'px';
    drop.hidden = false;
    drop.querySelector('button').focus();
  }
  function closeMenu() { drop.hidden = true; el.querySelectorAll('.bc-menu button').forEach((b) => b.classList.remove('is-open')); }
  el.querySelectorAll('.bc-menu button').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); if (b.classList.contains('is-open')) closeMenu(); else openMenu(b.dataset.m); }));
  el.addEventListener('pointerdown', (e) => { if (!e.target.closest('.bc-drop, .bc-menu')) closeMenu(); });

  // ---- Dialogs ----
  const dlg = $('.bc-dlg');
  function dialog(title, text, buttons = [['OK', null]]) {
    dlg.querySelector('.bc-title').textContent = title;
    dlg.querySelector('pre').textContent = text;
    const row = dlg.querySelector('.bc-dlg-btns');
    row.innerHTML = '';
    buttons.forEach(([label, act]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = '< ' + label + ' >';
      b.addEventListener('click', () => { dlg.hidden = true; if (act) act(); input.focus(); });
      row.appendChild(b);
    });
    dlg.hidden = false;
    row.querySelector('button').focus();
  }
  const help = () => dialog('Help', hooks.help);
  const about = () => dialog('About', 'BEATCODE.EXE  version 1.0\n\nA program for writing beats as programs.\n(c) 2003 Kitty Soft Inc.\n\nMade on a Pentium II with 64 MB of RAM\nand a lot of Mountain Dew.\n\nShouts out 2 everyone in #beatcode on EFnet :3');
  function example(name) {
    const load = () => { setCode(hooks.examples[name]); hooks.save(input.value); $('.bc-code .bc-title').textContent = name; print([{ text: 'Loaded ' + name + '. F5 runs it!', cls: 'dim' }]); };
    if (input.value.trim() && !Object.values(hooks.examples).includes(input.value) && input.value !== NEW) dialog('Examples', 'Load ' + name + '?\n\nIt replaces the program you have now.\n(Save it as a beat first if you want to keep it.)', [['Load it', load], ['Cancel', null]]);
    else load();
  }
  function examples() {
    dialog('Examples', 'Pick one with the buttons below (or from the Examples menu):\n\n' + Object.keys(hooks.examples).map((n) => '  ' + n.padEnd(10) + (hooks.examples[n].split('\n')[0].replace(/^\/\/\s*\S+\s*-\s*/, ''))).join('\n'),
      Object.keys(hooks.examples).map((n) => [n.replace('.BC', ''), () => example(n)]).concat([['Cancel', null]]));
  }
  // The kit: change the kit('...') line (or add one), and run it again if it's running
  function setKit(id) {
    let code = input.value;
    if (/kit\(\s*['"][^'"]*['"]\s*\)/.test(code)) code = code.replace(/kit\(\s*['"][^'"]*['"]\s*\)/, 'kit(\'' + id + '\')');
    else code = /bpm\([^)]*\)/.test(code) ? code.replace(/(bpm\([^)]*\))/, '$1; kit(\'' + id + '\')') : 'kit(\'' + id + '\')\n' + code;
    setCode(code);
    hooks.save(code);
    print([{ text: 'Kit: ' + hooks.kits[id], cls: 'dim' }]);
    if (running) go(true);
  }

  // ---- Keys ----
  el.addEventListener('keydown', (e) => {
    const k = e.key;
    let done = true;
    if (k === 'F1') help();
    else if (k === 'F2') examples();
    else if (k === 'F5' || (k === 'Enter' && (e.ctrlKey || e.metaKey))) go(false);
    else if (k === 'F8' || (k === '.' && (e.ctrlKey || e.metaKey))) halt();
    else if (k === 'F9') { const ids = Object.keys(hooks.kits); setKit(ids[(ids.indexOf(hooks.kit()) + 1) % ids.length]); }
    else if (k === 'Escape') { if (!dlg.hidden) { dlg.hidden = true; input.focus(); } else closeMenu(); }
    else if (e.altKey && /^[xX]$/.test(k) || e.code === 'KeyX' && e.altKey) hooks.exit();
    else if (e.altKey && ['KeyF', 'KeyR', 'KeyE', 'KeyK', 'KeyH'].includes(e.code)) openMenu({ KeyF: 'file', KeyR: 'run', KeyE: 'examples', KeyK: 'kit', KeyH: 'help' }[e.code]);
    else if (!drop.hidden && (k === 'ArrowDown' || k === 'ArrowUp')) {
      const items = [...drop.querySelectorAll('button')], i = items.indexOf(document.activeElement);
      items[(i + (k === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    } else done = false;
    if (done) e.preventDefault();
    // Nothing typed in here should play a drum pad or start the beat
    e.stopPropagation();
  });
  el.addEventListener('keyup', (e) => e.stopPropagation());
  el.addEventListener('pointerdown', (e) => { if (e.target.closest('.bc-code')) setTimeout(() => input.focus()); });

  function status(info) {
    if (info) status.info = info;
    const i = status.info || {};
    $('.bc-stat').textContent = (running ? '► RUN  ' : '■ STOP  ') + 'BAR ' + String((i.bar || 0) + 1).padStart(3, '0') + '  ' + (i.bpm || '') + ' BPM  ' + (i.kit || '').toUpperCase();
  }

  return {
    setCode, print, status,
    code: () => input.value,
    focus: () => input.focus(),
    isRunning: () => running,
    stopped() { if (running) { running = false; status(); } },
    showBar(compiled, steps, bar, beat) { pat = { compiled, steps, bar, beat }; nowRow = -1; renderPattern(); },
    step(s) { if (s === nowRow) return; nowRow = s; renderPattern(); }
  };
}

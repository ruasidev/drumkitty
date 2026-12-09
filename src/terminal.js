// A DOS prompt in a window. It knows nothing about beats: it shows lines, takes a line and hands it to run(), and
// keeps the history (Up and Down, remembered between visits), Tab completion (complete(line) gives the candidates
// for its last word) and the colours (COLOR, with the DOS codes: COLOR 0A is green on black). type() types lines in
// by itself, a key at a time, for DEMO.
const DOS = ['#000000', '#000080', '#008000', '#008080', '#800000', '#800080', '#808000', '#c0c0c0', '#808080', '#0000ff', '#00ff00', '#00ffff', '#ff0000', '#ff00ff', '#ffff00', '#ffffff'];
const KEY = 'dk-term';

export function terminal(el, { run, complete, prompt, banner }) {
  el.innerHTML = '<div class="term-out"></div><label class="term-line"><span class="term-prompt"></span><input class="term-in" spellcheck="false" autocomplete="off" aria-label="Command"></label>';
  const out = el.querySelector('.term-out'), input = el.querySelector('.term-in'), promptEl = el.querySelector('.term-prompt');
  promptEl.textContent = prompt;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (err) { saved = {}; }
  const history = Array.isArray(saved.history) ? saved.history : [];
  let at = history.length, typing = false;
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ history: history.slice(-60), color: saved.color })); } catch (err) { /* storage is optional */ } };

  function print(lines) {
    const frag = document.createDocumentFragment();
    lines.forEach((l) => {
      const div = document.createElement('div');
      if (typeof l === 'string') div.textContent = l || ' ';
      else { div.textContent = l.text || ' '; if (l.cls) div.className = 't-' + l.cls; }
      frag.appendChild(div);
    });
    out.appendChild(frag);
    // Only so much scrollback, like the real thing
    while (out.childElementCount > 400) out.firstChild.remove();
    el.scrollTop = el.scrollHeight;
  }
  function color(code) {
    const m = /^([0-9a-f])?([0-9a-f])$/i.exec(code || '07');
    if (!m) return false;
    const bg = parseInt(m[1] || '0', 16), fg = parseInt(m[2], 16);
    if (bg === fg) return false;
    el.style.setProperty('--term-bg', DOS[bg]);
    el.style.setProperty('--term-fg', DOS[fg]);
    saved.color = code;
    keep();
    return true;
  }
  function enter(line) {
    print([{ text: prompt + line, cls: 'cmd' }]);
    if (line.trim()) { history.push(line); at = history.length; keep(); }
    const word = line.trim().split(/\s+/)[0].toLowerCase();
    if (word === 'cls') { out.textContent = ''; return; }
    if (word === 'color') {
      const code = line.trim().split(/\s+/)[1];
      if (!color(code)) print([{ text: 'COLOR ab: a is the background, b the text, from 0-9 and A-F (they can\'t be the same). COLOR 0A, COLOR 1F, COLOR 07...', cls: 'dim' }]);
      return;
    }
    if (word === 'history') { print(history.slice(-20)); return; }
    print(run(line));
  }

  input.addEventListener('keydown', (e) => {
    if (typing) { e.preventDefault(); return; }
    if (e.key === 'Enter') { const v = input.value; input.value = ''; enter(v); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { if (at > 0) { at--; input.value = history[at]; } e.preventDefault(); }
    else if (e.key === 'ArrowDown') { at = Math.min(history.length, at + 1); input.value = history[at] || ''; e.preventDefault(); }
    else if (e.key === 'Tab') {
      e.preventDefault();
      const opts = complete(input.value);
      if (opts.length === 1) input.value = input.value.replace(/\S*$/, opts[0]) + ' ';
      else if (opts.length > 1) {
        // As far as they all agree, then show them
        let common = opts[0];
        opts.forEach((o) => { while (!o.toLowerCase().startsWith(common.toLowerCase())) common = common.slice(0, -1); });
        input.value = input.value.replace(/\S*$/, common);
        print([{ text: prompt + input.value, cls: 'cmd' }, { text: opts.join('  '), cls: 'dim' }]);
      }
    } else if (e.key === 'l' && e.ctrlKey) { out.textContent = ''; e.preventDefault(); }
    e.stopPropagation();
  });
  input.addEventListener('keyup', (e) => e.stopPropagation());
  el.addEventListener('mouseup', () => { if (!String(getSelection())) input.focus(); });

  color(saved.color || '07');
  print(banner);
  return {
    print,
    focus: () => input.focus(),
    // Type each line in, a key at a time, and run it
    type(lines) {
      typing = true;
      let i = 0;
      const next = () => {
        if (i >= lines.length) { typing = false; return; }
        const line = lines[i++];
        let k = 0;
        const t = setInterval(() => {
          input.value = line.slice(0, ++k);
          if (k >= line.length) { clearInterval(t); setTimeout(() => { input.value = ''; enter(line); setTimeout(next, 650); }, 250); }
        }, 32);
      };
      next();
    }
  };
}

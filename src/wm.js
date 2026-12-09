// The window manager. Every <section class="window" data-win> becomes a window: it gets a title bar (from its
// data-title and data-icon), edges to resize it by, and a button on the taskbar while it's open. Windows move,
// resize, minimize, maximize (double-click the title bar too), close and come to the front, and the layout is
// remembered between visits. On a narrow screen they stack down the page instead and only open and close.
//
// Dragged and resized windows snap to the screen's edges and to each other's, the way Winamp's did, so a layout
// lines up without fiddling.
//
// A window tells the app it changed size with a "wm:resize" event, and was opened with "wm:open". Windows can come
// and go after the start too (add, remove): a second Visualizer, say.
import { ICONS } from './icons.js';

const NARROW = 920, TASKBAR = 30, KEY = 'dk-layout', SNAP = 10;

export function createWM({ taskbarEl, onClose }) {
  const wins = {};
  let z = 10, active = null, saveTimer = 0;
  const narrow = () => innerWidth <= NARROW;
  const area = () => ({ w: innerWidth, h: innerHeight - TASKBAR });

  // ---- Building the chrome ----
  function setup(el) {
    const id = el.id, d = el.dataset;
    const bar = document.createElement('header');
    bar.className = 'titlebar';
    bar.innerHTML = '<span class="tb-icon">' + (ICONS[d.icon] || '') + '</span><h2 class="tb-title"></h2><span class="tb-buttons">' +
      (d.min !== '0' ? '<button type="button" class="tb-btn" data-do="min" aria-label="Minimize"><i class="g-min"></i></button>' : '') +
      (d.resize !== 'none' ? '<button type="button" class="tb-btn" data-do="max" aria-label="Maximize"><i class="g-max"></i></button>' : '') +
      '<button type="button" class="tb-btn tb-close" data-do="close" aria-label="Close"><i class="g-close"></i></button></span>';
    bar.querySelector('.tb-title').textContent = d.title;
    el.prepend(bar);
    if (d.resize !== 'none') ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].forEach((edge) => {
      const h = document.createElement('i');
      h.className = 'rs rs-' + edge;
      h.dataset.edge = edge;
      el.appendChild(h);
    });
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', d.title);
    wins[id] = { el, id, bar, open: false, min: false, max: false, x: 0, y: 0, w: +d.w || 400, h: d.h === 'auto' ? 0 : +d.h || 300,
      minW: +d.minW || 240, minH: +d.minH || 120, auto: d.h === 'auto', task: null, placed: false };
    wins[id].size0 = [wins[id].w, wins[id].h];
    el.hidden = true;
  }
  document.querySelectorAll('[data-win]').forEach(setup);
  // A window made after the start (it's put in the page and set up, closed until opened)
  function add(el) { document.body.appendChild(el); setup(el); return wins[el.id]; }
  function remove(id) { const w = wins[id]; if (!w) return; close(id, true); w.el.remove(); delete wins[id]; save(); }

  // ---- Showing a window where it belongs ----
  function place(w) {
    const el = w.el;
    el.classList.toggle('is-max', w.max);
    if (narrow()) { el.style.left = el.style.top = el.style.width = el.style.height = ''; return; }
    if (w.max) { const a = area(); Object.assign(el.style, { left: '0px', top: '0px', width: a.w + 'px', height: a.h + 'px' }); }
    else Object.assign(el.style, { left: w.x + 'px', top: w.y + 'px', width: w.w + 'px', height: w.auto ? '' : w.h + 'px' });
    el.dispatchEvent(new CustomEvent('wm:resize'));
  }
  function visible(w) { w.el.hidden = !w.open || w.min; }
  function focus(id) {
    const w = wins[id];
    if (!w || !w.open) return;
    if (w.min) { w.min = false; visible(w); place(w); }
    w.el.style.zIndex = ++z;
    active = id;
    Object.values(wins).forEach((o) => {
      o.el.classList.toggle('is-active', o.id === id);
      if (o.task) o.task.setAttribute('aria-pressed', o.id === id && !o.min ? 'true' : 'false');
    });
    save();
  }
  function open(id) {
    const w = wins[id];
    if (!w) return;
    // A window that has never had a place opens near the middle, a step down and right of the last one, the way
    // they used to cascade in
    if (!w.placed && !narrow()) {
      const a = area(), n = Object.values(wins).filter((o) => o.open).length % 5;
      w.w = Math.min(w.w, a.w - 20);
      if (!w.auto) w.h = Math.min(w.h, a.h - 20);
      w.x = Math.round(Math.max(100, (a.w - w.w) / 2 - 48 + n * 24));
      w.y = Math.round(Math.max(10, (a.h - (w.auto ? 320 : w.h)) / 2 - 48 + n * 24));
      w.placed = true;
    }
    if (!w.open) {
      w.open = true; w.min = false;
      w.task = document.createElement('button');
      w.task.type = 'button';
      w.task.className = 'task';
      w.task.innerHTML = '<span class="task-icon">' + (ICONS[w.el.dataset.icon] || '') + '</span><span></span>';
      w.task.lastChild.textContent = w.el.dataset.title;
      w.task.addEventListener('click', () => {
        if (w.min) focus(id);
        else if (active === id) minimize(id);
        else focus(id);
      });
      w.task.addEventListener('contextmenu', (e) => { e.preventDefault(); systemMenu(id, e.clientX, e.clientY - 4, true); });
      taskbarEl.appendChild(w.task);
      w.el.dispatchEvent(new CustomEvent('wm:open'));
    }
    visible(w); place(w); focus(id);
  }
  function close(id, force) {
    const w = wins[id];
    if (!w || !w.open) return;
    if (!force && onClose && onClose(id) === false) return;
    w.open = false;
    visible(w);
    if (w.task) { w.task.remove(); w.task = null; }
    if (active === id) { active = null; topmost(); }
    save();
  }
  function minimize(id) {
    const w = wins[id];
    w.min = true; visible(w);
    if (active === id) { active = null; topmost(); }
    if (w.task) w.task.setAttribute('aria-pressed', 'false');
    save();
  }
  function toggleMax(id) {
    const w = wins[id];
    if (w.el.dataset.resize === 'none' || narrow()) return;
    w.max = !w.max; place(w); focus(id);
  }
  // Give focus to whichever open window is on top
  function topmost() {
    const open = Object.values(wins).filter((w) => w.open && !w.min).sort((a, b) => (+b.el.style.zIndex || 0) - (+a.el.style.zIndex || 0));
    if (open[0]) focus(open[0].id);
    else Object.values(wins).forEach((o) => { o.el.classList.remove('is-active'); if (o.task) o.task.setAttribute('aria-pressed', 'false'); });
  }

  // ---- Snapping ----
  // The edges a window can snap to along one axis: the screen's, and every other open window's (both of its sides,
  // so windows can butt up against each other or line up flush), as long as they overlap on the other axis
  function edges(self, axis) {
    const a = area(), out = axis === 'x' ? [0, a.w] : [0, a.h];
    Object.values(wins).forEach((o) => {
      if (o === self || !o.open || o.min || o.max) return;
      const r = { x: o.x, y: o.y, w: o.w, h: o.auto ? o.el.offsetHeight : o.h };
      const s = { x: self.x, y: self.y, w: self.w, h: self.auto ? self.el.offsetHeight : self.h };
      const overlaps = axis === 'x' ? s.y < r.y + r.h + SNAP && r.y < s.y + s.h + SNAP : s.x < r.x + r.w + SNAP && r.x < s.x + s.w + SNAP;
      if (overlaps) out.push(axis === 'x' ? r.x : r.y, axis === 'x' ? r.x + r.w : r.y + r.h);
    });
    return out;
  }
  // The nearest edge within SNAP of any of `points`, as the distance to move by (0 for none)
  function pull(points, list) {
    let best = 0, d = SNAP + 1;
    points.forEach((p) => list.forEach((e) => { if (Math.abs(e - p) < d) { d = Math.abs(e - p); best = e - p; } }));
    return d <= SNAP ? best : 0;
  }

  // ---- The mouse: bring forward, drag, resize, buttons ----
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest && e.target.closest('[data-win]');
    if (!el) return;
    const w = wins[el.id];
    if (active !== el.id) focus(el.id);
    const edge = e.target.dataset && e.target.dataset.edge;
    const onBar = e.target.closest('.titlebar') && !e.target.closest('button');
    if ((!edge && !onBar) || narrow() || w.max || e.button !== 0) return;
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY, r0 = { x: w.x, y: w.y, w: w.w, h: w.auto ? el.offsetHeight : w.h };
    document.body.classList.add(edge ? 'is-resizing' : 'is-dragging');
    const move = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy, a = area();
      if (!edge) {
        // Keep enough of the title bar on screen to grab it again
        w.x = Math.max(60 - r0.w, Math.min(a.w - 60, r0.x + dx));
        w.y = Math.max(0, Math.min(a.h - 24, r0.y + dy));
        if (!ev.altKey) {
          const h = w.auto ? el.offsetHeight : w.h;
          w.x += pull([w.x, w.x + w.w], edges(w, 'x'));
          w.y += pull([w.y, w.y + h], edges(w, 'y'));
        }
      } else {
        const snapX = (p) => (ev.altKey ? 0 : pull([p], edges(w, 'x'))), snapY = (p) => (ev.altKey ? 0 : pull([p], edges(w, 'y')));
        if (edge.includes('e')) { w.w = Math.max(w.minW, Math.min(a.w - r0.x, r0.w + dx)); w.w += snapX(w.x + w.w); }
        if (edge.includes('s') && !w.auto) { w.h = Math.max(w.minH, Math.min(a.h - r0.y, r0.h + dy)); w.h += snapY(w.y + w.h); }
        if (edge.includes('w')) { let nx = r0.x + Math.min(dx, r0.w - w.minW); nx += snapX(nx); w.w = r0.x + r0.w - nx; w.x = nx; }
        if (edge.includes('n') && !w.auto) { let ny = Math.max(0, r0.y + Math.min(dy, r0.h - w.minH)); ny += snapY(ny); w.h = r0.y + r0.h - ny; w.y = ny; }
      }
      place(w);
    };
    const up = () => {
      w.placed = true;
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      document.body.classList.remove('is-resizing', 'is-dragging');
      save();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-win] .titlebar .tb-btn');
    if (!b) return;
    const id = b.closest('[data-win]').id;
    if (b.dataset.do === 'min') minimize(id);
    else if (b.dataset.do === 'max') toggleMax(id);
    else close(id);
  });
  document.addEventListener('dblclick', (e) => {
    const bar = e.target.closest && e.target.closest('[data-win] .titlebar');
    if (bar && !e.target.closest('button')) toggleMax(bar.parentElement.id);
  });
  document.addEventListener('contextmenu', (e) => {
    const bar = e.target.closest && e.target.closest('[data-win] .titlebar');
    if (!bar) return;
    e.preventDefault();
    systemMenu(bar.parentElement.id, e.clientX, e.clientY);
  });
  function systemMenu(id, x, y, fromTask) {
    const w = wins[id], canMax = w.el.dataset.resize !== 'none';
    menu(x, y, [
      { label: 'Restore', act: () => { if (w.max) toggleMax(id); else focus(id); }, disabled: !w.max && !w.min },
      { label: 'Minimize', act: () => minimize(id), disabled: w.min },
      { label: 'Maximize', act: () => toggleMax(id), disabled: !canMax || w.max },
      { sep: true },
      { label: 'Close', act: () => close(id), bold: true }
    ], fromTask);
  }

  // ---- Arranging ----
  const openWins = () => Object.values(wins).filter((w) => w.open && !w.min);
  function cascade() {
    const a = area();
    openWins().forEach((w, i) => {
      w.max = false; w.placed = true;
      w.x = 110 + i * 26; w.y = 10 + i * 26;
      w.w = Math.min(w.w, a.w - w.x - 10);
      if (!w.auto) w.h = Math.min(w.h, a.h - w.y - 10);
      place(w); focus(w.id);
    });
  }
  function tile() {
    const list = openWins(), a = area(), n = list.length;
    if (!n) return;
    const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), x0 = 100, cw = (a.w - x0) / cols, ch = a.h / rows;
    list.forEach((w, i) => {
      w.max = false; w.placed = true;
      w.x = Math.round(x0 + (i % cols) * cw); w.y = Math.round(Math.floor(i / cols) * ch);
      w.w = Math.max(w.minW, Math.round(cw) - 4);
      if (!w.auto) w.h = Math.max(w.minH, Math.round(ch) - 4);
      place(w);
    });
    save();
  }
  let desktopShown = null;
  function showDesktop() {
    if (desktopShown) { desktopShown.forEach((id) => focus(id)); desktopShown = null; return; }
    desktopShown = openWins().map((w) => w.id);
    desktopShown.forEach((id) => minimize(id));
  }

  // ---- Remembering the layout ----
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const out = {};
      Object.values(wins).forEach((w) => { out[w.id] = { open: w.open, min: w.min, max: w.max, x: w.x, y: w.y, w: w.w, h: w.h, z: +w.el.style.zIndex || 0 }; });
      try { localStorage.setItem(KEY, JSON.stringify(out)); } catch (err) { /* storage is optional */ }
    }, 200);
  }
  // Put windows where they were last time, or where `defaults` says (a function of the screen size).
  // Returns false if there was nothing saved.
  function restore(defaults) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (err) { saved = null; }
    const a = area();
    const plan = saved && typeof saved === 'object' ? saved : defaults(a);
    Object.entries(plan).sort((p, q) => (p[1].z || 0) - (q[1].z || 0)).forEach(([id, s]) => {
      const w = wins[id];
      if (!w || typeof s !== 'object') return;
      ['x', 'y', 'w', 'h'].forEach((k) => { if (typeof s[k] === 'number' && isFinite(s[k])) w[k] = s[k]; });
      // Pulled back on screen if the screen got smaller
      w.w = Math.max(w.minW, Math.min(w.w, a.w)); if (!w.auto) w.h = Math.max(w.minH, Math.min(w.h, a.h));
      w.x = Math.max(0, Math.min(w.x, a.w - 80)); w.y = Math.max(0, Math.min(w.y, a.h - 40));
      w.max = !!s.max;
      if (['x', 'y'].every((k) => typeof s[k] === 'number')) w.placed = true;
      if (s.open) { open(id); if (s.min) minimize(id); }
    });
    return !!saved;
  }
  function reset(defaults) {
    try { localStorage.removeItem(KEY); } catch (err) { /* storage is optional */ }
    Object.keys(wins).forEach((id) => { const w = wins[id]; close(id, true); w.placed = false; w.max = false; [w.w, w.h] = w.size0; });
    restore(defaults);
  }
  window.addEventListener('resize', () => Object.values(wins).forEach((w) => { if (w.open) place(w); }));

  return { wins, add, remove, open, close, focus, minimize, toggleMax, cascade, tile, showDesktop, restore, reset, isOpen: (id) => !!(wins[id] && wins[id].open && !wins[id].min), get active() { return active; } };
}

// ---- Context menus (the desktop, the taskbar, title bars, files) ----
// items: [{ label, act, icon, disabled, bold }, { sep: true }]. above: open upward from the point (for the taskbar).
let current = null;
export function menu(x, y, items, above) {
  closeMenu();
  const m = document.createElement('div');
  m.className = 'ctx';
  m.setAttribute('role', 'menu');
  items.forEach((it) => {
    if (it.sep) { m.appendChild(document.createElement('hr')); return; }
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.innerHTML = '<span class="ctx-icon">' + (it.checked ? '&#10003;' : it.icon ? ICONS[it.icon] || '' : '') + '</span><span></span>';
    b.lastChild.textContent = it.label;
    if (it.bold) b.style.fontWeight = 'bold';
    b.disabled = !!it.disabled;
    b.addEventListener('click', () => { closeMenu(); it.act(); });
    m.appendChild(b);
  });
  document.body.appendChild(m);
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 2) + 'px';
  m.style.top = (above ? Math.max(2, y - r.height) : Math.min(y, innerHeight - r.height - 2)) + 'px';
  current = m;
  const first = m.querySelector('button:not([disabled])');
  if (first) first.focus();
  m.addEventListener('keydown', (e) => {
    const list = [...m.querySelectorAll('button:not([disabled])')], i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
  });
}
export function closeMenu() { if (current) { current.remove(); current = null; } }
document.addEventListener('pointerdown', (e) => { if (current && !current.contains(e.target)) closeMenu(); }, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

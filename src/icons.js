// Pixel-art icons, drawn as little SVGs with crisp edges: 16x16 for toolbars and menus, 32x32 for the desktop.
// Any element with data-icon="name" gets its icon filled in.
const S16 = (body) => '<svg viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges" aria-hidden="true">' + body + '</svg>';
const S32 = (body) => '<svg viewBox="0 0 32 32" width="32" height="32" shape-rendering="crispEdges" aria-hidden="true">' + body + '</svg>';

export const ICONS = {
  // 16 x 16
  new: S16('<path d="M3 1h7l3 3v11H3z" fill="#fff" stroke="#000"/><path d="M10 1v3h3" fill="#c0c0c0" stroke="#000"/>'),
  open: S16('<path d="M1 3h5l1 2h7v9H1z" fill="#ffe06a" stroke="#806000"/><path d="M1 14l2-6h12l-2 6z" fill="#ffd030" stroke="#806000"/>'),
  save: S16('<rect x="1" y="1" width="14" height="14" fill="#2850a8" stroke="#000"/><rect x="4" y="2" width="8" height="5" fill="#fff"/><rect x="9" y="3" width="2" height="3" fill="#2850a8"/><rect x="4" y="10" width="8" height="5" fill="#c0c0c0"/>'),
  play: S16('<path d="M4 2l9 6-9 6z" fill="#18a018" stroke="#004000"/>'),
  stop: S16('<rect x="3" y="3" width="10" height="10" fill="#202020" stroke="#000"/>'),
  rec: S16('<rect x="4" y="3" width="8" height="10" fill="#e01010"/><rect x="3" y="4" width="10" height="8" fill="#e01010"/><rect x="5" y="4" width="2" height="2" fill="#ff9090"/>'),
  burn: S16('<circle cx="8" cy="8" r="7" fill="#d8d8e8" stroke="#606070"/><path d="M8 1a7 7 0 0 1 7 7h-4a3 3 0 0 0-3-3z" fill="#f0c0f0"/><path d="M8 15a7 7 0 0 1-7-7h4a3 3 0 0 0 3 3z" fill="#c0f0f0"/><circle cx="8" cy="8" r="2" fill="#fff" stroke="#606070"/>'),
  send: S16('<rect x="1" y="3" width="14" height="10" fill="#fff" stroke="#000"/><path d="M1 3l7 6 7-6" fill="none" stroke="#000"/>'),
  lucky: S16('<rect x="2" y="2" width="12" height="12" fill="#fff" stroke="#000"/><rect x="4" y="4" width="2" height="2"/><rect x="10" y="4" width="2" height="2"/><rect x="7" y="7" width="2" height="2"/><rect x="4" y="10" width="2" height="2"/><rect x="10" y="10" width="2" height="2"/>'),
  bulb: S32('<path d="M11 4h10l4 4v9l-4 4v4H11v-4l-4-4V8z" fill="#ffff80" stroke="#000"/><path d="M13 8h2v2h-2z" fill="#fff"/><rect x="11" y="25" width="10" height="2" fill="#c0c0c0" stroke="#000"/><rect x="12" y="27" width="8" height="2" fill="#808080" stroke="#000"/>'),
  info: S32('<circle cx="16" cy="16" r="13" fill="#fff" stroke="#000"/><rect x="14" y="7" width="4" height="4" fill="#2050c0"/><rect x="14" y="13" width="4" height="11" fill="#2050c0"/>'),
  warn: S32('<path d="M16 3l14 25H2z" fill="#ffe000" stroke="#000"/><rect x="14" y="11" width="4" height="9"/><rect x="14" y="22" width="4" height="3"/>'),
  // The command prompt: a little black window with C:\> in it
  term16: S16('<rect x="1" y="2" width="14" height="12" fill="#000" stroke="#808080"/><rect x="1" y="2" width="14" height="2" fill="#0a246a"/><rect x="3" y="6" width="1" height="1" fill="#c0c0c0"/><rect x="4" y="7" width="1" height="1" fill="#c0c0c0"/><rect x="3" y="8" width="1" height="1" fill="#c0c0c0"/><rect x="6" y="8" width="3" height="1" fill="#c0c0c0"/>'),
  term: S32('<rect x="2" y="4" width="28" height="23" fill="#000" stroke="#808080"/><rect x="2" y="4" width="28" height="4" fill="#0a246a"/><rect x="26" y="5" width="2" height="2" fill="#d4d0c8"/>' +
    '<path d="M5 12h2v1H5zM5 14h1v1H5zM5 16h2v1H5zM9 16h1v1H9zM11 12l2 2-2 2" fill="none" stroke="#c0c0c0"/><rect x="5" y="12" width="1" height="5" fill="#c0c0c0"/><rect x="14" y="16" width="4" height="1" fill="#c0c0c0"/><rect x="5" y="21" width="5" height="2" fill="#c0c0c0"/>'),
  // The kitty, in both sizes: a white cat with pointy ears and a pink nose, drumsticks at the ready
  kitty16: S16('<path d="M3 1h1l2 3h4l2-3h1v4l1 1v6l-2 2H4l-2-2V6l1-1z" fill="#fff" stroke="#000"/><rect x="5" y="7" width="1" height="2"/><rect x="10" y="7" width="1" height="2"/>' +
    '<rect x="7" y="9" width="2" height="1" fill="#ff4fa6"/><rect x="4" y="10" width="1" height="1" fill="#ffb0d6"/><rect x="11" y="10" width="1" height="1" fill="#ffb0d6"/><path d="M0 15l3-3M16 15l-3-3" stroke="#a0602a" stroke-width="1.5"/>'),
  kitty: S32('<path d="M6 2h2l4 6h8l4-6h2v9l2 2v10l-3 4H7l-3-4V13l2-2z" fill="#fff" stroke="#000"/>' +
    '<path d="M8 5l3 4H8zM24 5l-3 4h3z" fill="#ffb0d6"/>' +
    '<rect x="10" y="14" width="3" height="4"/><rect x="19" y="14" width="3" height="4"/><rect x="11" y="15" width="1" height="1" fill="#fff"/><rect x="20" y="15" width="1" height="1" fill="#fff"/>' +
    '<rect x="15" y="19" width="2" height="1" fill="#ff4fa6"/><path d="M14 21h1v1h2v-1h1" fill="none" stroke="#000"/>' +
    '<rect x="7" y="20" width="3" height="1" fill="#ffb0d6"/><rect x="22" y="20" width="3" height="1" fill="#ffb0d6"/>' +
    '<path d="M1 19h6M1 22h6M25 19h6M25 22h6" stroke="#000"/><path d="M2 31l8-6M30 31l-8-6" stroke="#a0602a" stroke-width="2"/><rect x="1" y="29" width="2" height="2" fill="#e8c090"/><rect x="29" y="29" width="2" height="2" fill="#e8c090"/>'),
  // 32 x 32, for the desktop
  drum: S32('<rect x="4" y="9" width="24" height="15" fill="#c01818" stroke="#400000"/><rect x="4" y="9" width="24" height="3" fill="#e8e8e8" stroke="#404040"/><rect x="4" y="22" width="24" height="3" fill="#e8e8e8" stroke="#404040"/>' +
    '<path d="M7 12l5 10M13 12l5 10M19 12l5 10" stroke="#ffd0d0"/><path d="M6 2l9 8M26 2l-9 8" stroke="#c08040" stroke-width="2"/><rect x="5" y="1" width="2" height="2" fill="#e0b080"/><rect x="25" y="1" width="2" height="2" fill="#e0b080"/>'),
  folder: S32('<path d="M2 7h10l2 3h16v17H2z" fill="#ffe06a" stroke="#806000"/><path d="M2 27l3-12h25l-3 12z" fill="#ffd030" stroke="#806000"/><path d="M5 16h24" stroke="#fff3b0"/>'),
  notepad: S32('<rect x="6" y="3" width="20" height="26" fill="#fff" stroke="#000"/><rect x="6" y="3" width="20" height="4" fill="#3060c0"/><path d="M9 11h14M9 14h14M9 17h14M9 20h10M9 23h12" stroke="#7090c0"/>'),
  trash: S32('<rect x="8" y="9" width="16" height="20" fill="#d0d0d0" stroke="#404040"/><rect x="6" y="6" width="20" height="3" fill="#b0b0b0" stroke="#404040"/><rect x="13" y="3" width="6" height="3" fill="#b0b0b0" stroke="#404040"/><path d="M12 12v14M16 12v14M20 12v14" stroke="#808080"/><path d="M19 7l4-5" stroke="#fff" stroke-width="2"/><rect x="21" y="1" width="6" height="4" fill="#fff" stroke="#808080"/>'),
  speaker: S16('<path d="M2 6h3l4-4v12l-4-4H2z" fill="#e0e0e0" stroke="#000"/><path d="M11 5c1 1 1 5 0 6M13 3c2 2 2 8 0 10" fill="none" stroke="#000"/>'),
  drum16: S16('<rect x="2" y="5" width="12" height="8" fill="#c01818" stroke="#400000"/><rect x="2" y="5" width="12" height="2" fill="#e8e8e8"/><path d="M3 1l5 5M13 1l-5 5" stroke="#c08040"/>')
};
export function fillIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => { if (!el.firstChild) el.innerHTML = ICONS[el.dataset.icon] || ''; });
}

// The interface kit: safe HTML strings, icons, sheets that grow out of what was tapped, menus, short messages.

import { move, fade, where, stopMoving, calm, tick, Speed, journeys, rubber, clamp } from './motion.js';
import { dayOf } from './stock.js';
export { tick } from './motion.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
/** What a tap on [data-act="name"] does. Every part of the app adds its own. */
export const acts = {};
/** Screens and sheets that other parts can open. */
export const go = {};

// ---------------------------------------------------------------- HTML
// html`...` escapes every value put into it, unless the value was itself made by html`` or raw().
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Safe(s);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const show = v => v instanceof Safe ? v.s : Array.isArray(v) ? v.map(show).join('')
  : v == null || v === false || v === true ? '' : String(v).replace(/[&<>"']/g, c => ESC[c]);
export const html = (parts, ...values) => raw(parts.reduce((out, p, i) => out + p + (i < values.length ? show(values[i]) : ''), ''));

/** Update `root` to match the new HTML, keeping elements that stay (and their focus, scroll and motion). */
export function morph(root, markup) {
  const t = document.createElement('template');
  t.innerHTML = String(markup);
  children(root, t.content);
}
const keyOf = n => (n.nodeType === 1 ? n.getAttribute('data-key') : null);
function children(from, to) {
  const keyed = new Map();
  for (const n of from.children) { const k = keyOf(n); if (k) keyed.set(k, n); }
  let cur = from.firstChild;
  for (const want of [...to.childNodes]) {
    const key = keyOf(want);
    const have = key ? keyed.get(key) : cur;
    if (have && have.nodeName === want.nodeName && keyOf(have) === key) {
      if (have === cur) cur = cur.nextSibling; else from.insertBefore(have, cur);
      if (have.nodeType !== 1) { if (have.nodeValue !== want.nodeValue) have.nodeValue = want.nodeValue; }
      else if (!have.hasAttribute('data-keep')) { attributes(have, want); children(have, want); }
    } else from.insertBefore(want, cur);
  }
  while (cur) { const next = cur.nextSibling; cur.remove(); cur = next; }
}
function attributes(have, want) {
  // A field is only refilled when the value it was drawn with changed, and never while someone types in it.
  const refill = 'value' in have && want.hasAttribute('value') && have.getAttribute('value') !== want.getAttribute('value') && have !== document.activeElement;
  for (const a of [...have.attributes]) if (!want.hasAttribute(a.name)) have.removeAttribute(a.name);
  for (const a of want.attributes) if (have.getAttribute(a.name) !== a.value) have.setAttribute(a.name, a.value);
  if (refill) have.value = want.getAttribute('value');
}

// ---------------------------------------------------------------- icons
// Drawn on a 24-point grid with a 1.9-point round line, filled where noted.
const ICONS = {
  addbox: '<rect x="4.500" y="4.500" width="15" height="15" rx="4"/><path d="M12 8.500v7M8.500 12h7"/>',
  grid: '<rect x="4" y="4" width="6.6" height="6.6" rx="2"/><rect x="13.4" y="4" width="6.6" height="6.6" rx="2"/><rect x="4" y="13.4" width="6.6" height="6.6" rx="2"/><rect x="13.4" y="13.4" width="6.6" height="6.6" rx="2"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="M4.6 6.5h.01M4.6 12h.01M4.6 17.5h.01" stroke-width="2.7"/>',
  bag: '<path d="M6.6 8.4h10.8l1.1 10a2 2 0 0 1-2 2.2H7.500a2 2 0 0 1-2-2.200l1.100-10Z"/><path d="M6.600 8.400V4.900c0-.8.6-1.400 1.400-1.400h8c.8 0 1.400.6 1.400 1.400v3.500"/><path d="M12 12.200c1.700 1.300 1.700 3.500 0 4.800-1.700-1.300-1.700-3.500 0-4.800Z"/>',
  book: '<path d="M5.500 5.700c0-1.200 1-2.200 2.200-2.200H18.500v14.200H7.700c-1.200 0-2.200.9-2.200 2.100V5.700Z"/><path d="M5.500 19.600c0 1.100 1 1.900 2.200 1.900H18.500v-3.800"/><path d="M9.300 8h5.400"/>',
  compass: '<circle cx="12" cy="12" r="8.600"/><path d="m15.700 8.300-2.100 5.300-5.300 2.100 2.100-5.300 5.300-2.100Z"/>',
  scan: '<path d="M4 8.600V6.500A2.500 2.500 0 0 1 6.500 4h2.100M15.400 4h2.100A2.500 2.500 0 0 1 20 6.500v2.100M20 15.400v2.100a2.500 2.500 0 0 1-2.500 2.500h-2.100M8.600 20H6.500A2.500 2.500 0 0 1 4 17.500v-2.100"/><ellipse cx="12" cy="12" rx="3.400" ry="4.500" transform="rotate(32 12 12)"/><path d="M13.900 8.700c-2.600 1.500-.9 4.200-3.700 6.600"/>',
  camera: '<path d="M4 9a2.400 2.400 0 0 1 2.400-2.400h1.100c.7 0 1.300-.3 1.700-.9l.4-.6c.4-.6 1-.9 1.700-.9h1.400c.7 0 1.300.3 1.700.9l.4.6c.4.6 1 .9 1.700.9h1.100A2.400 2.400 0 0 1 20 9v7.600a2.400 2.400 0 0 1-2.400 2.400H6.400A2.400 2.400 0 0 1 4 16.600V9Z"/><circle cx="12" cy="12.600" r="3.500"/>',
  photo: '<rect x="3.700" y="5" width="16.600" height="14" rx="2.800"/><circle cx="8.700" cy="9.800" r="1.500"/><path d="m4.200 17 4.100-3.700a1.700 1.700 0 0 1 2.300 0l2.600 2.500 1.400-1.300a1.700 1.700 0 0 1 2.300 0l2.900 2.700"/>',
  search: '<circle cx="10.800" cy="10.800" r="6.300"/><path d="m15.500 15.500 4.500 4.500"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  more: '<g fill="currentColor" stroke="none"><circle cx="5.600" cy="12" r="1.900"/><circle cx="12" cy="12" r="1.900"/><circle cx="18.400" cy="12" r="1.900"/></g>',
  close: '<path d="m6.500 6.500 11 11M17.500 6.500l-11 11"/>',
  check: '<path d="m5 12.800 4.500 4.500L19 7"/>',
  next: '<path d="m9.500 5.500 6.500 6.500-6.500 6.500"/>',
  down: '<path d="m5.500 9.500 6.500 6.500 6.500-6.500"/>',
  out: '<path d="M7.500 16.500 16.800 7.200M9 7h8v8"/>',
  link: '<path d="M10.200 13.800a3.700 3.700 0 0 0 5.300 0l3-3a3.750 3.750 0 0 0-5.300-5.300l-1.100 1.100"/><path d="M13.800 10.200a3.700 3.700 0 0 0-5.300 0l-3 3a3.750 3.750 0 0 0 5.300 5.300l1.100-1.100"/>',
  heart: '<path d="M12 19.700S4 15 4 9.300C4 6.800 5.900 5 8.200 5c1.600 0 3 .8 3.800 2.200C12.800 5.800 14.200 5 15.800 5 18.100 5 20 6.800 20 9.300c0 5.700-8 10.400-8 10.400Z"/>',
  hearted: '<path fill="currentColor" d="M12 19.700S4 15 4 9.300C4 6.800 5.900 5 8.200 5c1.600 0 3 .8 3.800 2.200C12.800 5.800 14.200 5 15.800 5 18.100 5 20 6.800 20 9.300c0 5.700-8 10.400-8 10.400Z"/>',
  star: '<path fill="currentColor" stroke-linejoin="round" d="m12 4 2.450 4.950 5.450.8-3.950 3.850.95 5.450L12 16.500l-4.900 2.550.95-5.450L4.100 9.750l5.450-.8L12 4Z"/>',
  hot: '<path d="M4.800 10.500h11.400v4.700a4.300 4.300 0 0 1-4.300 4.300H9.100a4.300 4.300 0 0 1-4.300-4.300v-4.700Z"/><path d="M16.200 11.900h1a2.500 2.500 0 0 1 0 5h-1.400"/><path d="M8.300 7.500c0-1.100 1-1.300 1-2.500M12.300 7.500c0-1.100 1-1.300 1-2.500"/>',
  iced: '<path d="M12 3.500v17M4.640 7.750l14.720 8.500M19.360 7.750 4.640 16.250"/><path d="M9.700 5.200 12 7.300l2.300-2.100M9.700 18.800l2.300-2.100 2.300 2.100M4.900 10.900l3-.8-.8-3M19.100 13.100l-3 .8.8 3M4.900 13.100l3 .8-.8 3M19.100 10.900l-3-.8.8-3"/>',
  drop: '<path d="M12 3.800c3.400 3.700 5.700 6.700 5.700 9.900a5.700 5.700 0 0 1-11.400 0c0-3.200 2.300-6.200 5.700-9.900Z"/>',
  timer: '<circle cx="12" cy="13.200" r="7"/><path d="M12 9.500v3.700l2.300 1.600M9.700 3.500h4.600"/>',
  edit: '<path d="m5 19 .8-3.700L15.900 5.200a2 2 0 0 1 2.900 2.900L8.700 18.200 5 19Z"/><path d="m14.200 6.900 2.900 2.900"/>',
  trash: '<path d="M5 7h14M9.500 7V5.500c0-.8.6-1.400 1.400-1.400h2.200c.8 0 1.400.6 1.400 1.400V7M6.800 7l.7 11a2 2 0 0 0 2 1.900h5a2 2 0 0 0 2-1.900l.7-11"/>',
  copy: '<rect x="8.500" y="8.500" width="11" height="11.500" rx="2.500"/><path d="M15.500 8.500V6.500A2.500 2.500 0 0 0 13 4H7a2.500 2.500 0 0 0-2.500 2.500V13A2.500 2.500 0 0 0 7 15.500h1.500"/>',
  sort: '<path d="M7.500 5v13.500M4 15l3.500 3.500L11 15M16.500 19V5.500M13 9l3.500-3.500L20 9"/>',
  gear: '<path d="M4 8h8.200M17.800 8H20M4 16h2.200M11.800 16H20"/><circle cx="15" cy="8" r="2.600"/><circle cx="9" cy="16" r="2.600"/>',
  again: '<path d="M19 12a7 7 0 1 1-2.300-5.200"/><path d="M19.300 3.800v3.900h-3.900"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="2.500" fill="currentColor" stroke="none"/>',
  type: '<path d="M5 7.500V5.500h14v2M12 5.500v13M9.500 18.500h5"/>',
  share: '<path d="M12 14.500V4M8.300 7.300 12 3.700l3.700 3.600"/><path d="M8.500 10.500H7a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.500a2 2 0 0 0-2-2h-1.500"/>',
  cup: '<path d="M6 8.500h12l-1.100 9.200a2.500 2.500 0 0 1-2.500 2.300H9.600a2.500 2.500 0 0 1-2.500-2.300L6 8.500Z"/><path d="M5 8.500h14M8 5h8"/>',
  sad: '<path d="M7.500 13.500V5.500H5.800A1.800 1.800 0 0 0 4 7.300v4.400a1.800 1.800 0 0 0 1.800 1.800h1.700Zm0 0 3.200 5.800c.3.500.7.700 1.200.700 1 0 1.800-.9 1.700-1.900l-.4-3.600h4.300c1.200 0 2-1.100 1.700-2.200l-1.300-5.200a2 2 0 0 0-1.900-1.600H7.500"/>',
  freeze: '<path d="M12 3.500v17M4.640 7.750l14.720 8.500M19.360 7.750 4.640 16.250"/>',
  paste: '<path d="M9 5H7.500A2.500 2.500 0 0 0 5 7.500v10A2.500 2.500 0 0 0 7.500 20h9a2.500 2.500 0 0 0 2.500-2.500v-10A2.500 2.500 0 0 0 16.500 5H15"/><rect x="9" y="3.500" width="6" height="3.500" rx="1.500"/><path d="m9 13.500 2.200 2.200 3.800-4.200"/>',
  spark: '<path d="M12 4c.7 4.300 3.700 7.300 8 8-4.300.7-7.300 3.700-8 8-.7-4.300-3.700-7.300-8-8 4.300-.7 7.300-3.700 8-8Z"/>',
  leaf: '<path d="M5 19c0-8 4.500-13 14-14-.5 9-5 14-12 13"/><path d="M5 19c2-4.500 5-7.500 9-9.500"/>',
  cart: '<path d="M4 5h1.700c.7 0 1.200.5 1.400 1.100L8.800 14a2 2 0 0 0 2 1.500h6a2 2 0 0 0 1.900-1.500L20 8H7.500"/><path d="M10.500 19.300h.01M17 19.300h.01" stroke-width="2.700"/>',
  door: '<path d="M13 4.500H7.500a2.500 2.500 0 0 0-2.500 2.500v10a2.500 2.500 0 0 0 2.500 2.500H13M10.500 12H20M16.500 8.300l3.700 3.700-3.700 3.700"/>',
  save: '<path d="M12 4v10.500M8.300 10.900 12 14.500l3.700-3.600"/><path d="M5 16.500v1A2.500 2.500 0 0 0 7.500 20h9a2.500 2.500 0 0 0 2.500-2.500v-1"/>',
  person: '<circle cx="12" cy="8.500" r="3.700"/><path d="M4.800 19.500c.9-3.300 3.700-5 7.200-5s6.300 1.700 7.200 5"/>',
  tune: '<path d="M4 7h9M17.500 7H20M4 12h2.500M11 12h9M4 17h7M15.500 17H20"/><circle cx="15.200" cy="7" r="2.200"/><circle cx="8.700" cy="12" r="2.200"/><circle cx="13.200" cy="17" r="2.200"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>',
  weigh: '<path d="M5 8.500h14l1 9a2 2 0 0 1-2 2.200H6a2 2 0 0 1-2-2.200l1-9Z"/><path d="M8.500 8.500a3.500 3.500 0 0 1 7 0M12 8.500l1.500-2.300"/>',
};
export const icon = (name, cls = '') => raw(`<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`);

// ---------------------------------------------------------------- sheets
const layers = [];
export const topSheet = () => layers.at(-1);
export const sheetOf = id => layers.find(l => l.id === id);
/** Redraw everything that is open, after the data behind it changed. */
export const redrawSheets = () => layers.forEach(l => l.draw());

/**
 * Opens a sheet. `from` is the element it grows out of, `kind` 'tall' (nearly the whole screen) or 'card' (as high as its content).
 * `head`, `body` and `foot` give back html``; call draw() on the sheet to draw them again.
 */
export function sheet({ id, kind = 'tall', label, head, body, foot, from, look = '', style = '', onClose, onDraw }) {
  const opener = document.activeElement, tile = from?.isConnected && kind === 'tall' ? from : null, first = tile?.getBoundingClientRect();
  const root = document.createElement('div');
  root.className = `layer ${kind}`;
  root.innerHTML = String(html`<div class="dim" data-act="close-sheet"></div>
    <section class="sheet ${look}" role="dialog" aria-modal="true" aria-label="${label}" tabindex="-1" style="${raw(style)}">
      <div class="sheet-in"><div class="sheet-body"></div></div><header class="sheet-head"></header><footer class="sheet-foot"></footer><div class="grab" aria-hidden="true"></div>
    </section>`);
  const panel = $('.sheet', root), dim = $('.dim', root), scroller = $('.sheet-in', root), parts = { head: $('.sheet-head', root), body: $('.sheet-body', root), foot: $('.sheet-foot', root) };
  const self = {
    // `still`: it keeps showing what it shows. For the moment between the last tap and closing, when the data behind it changes.
    id, root, panel, scroller, from: tile, opener, onClose, still: false,
    draw() {
      if (self.closed || self.still) return;
      const was = kind === 'card' && root.isConnected ? panel.offsetHeight : 0;
      parts.head.hidden = !head; if (head) morph(parts.head, head());
      morph(parts.body, body());
      const f = foot?.();
      parts.foot.hidden = !f; panel.classList.toggle('footed', Boolean(f));
      if (f) morph(parts.foot, f);
      onDraw?.(self);
      if (was) grow(self, panel.offsetHeight - was);
    },
    /** Sets the colours of the sheet, and leaves alone what a finger is doing to it. */
    style(s) { for (const [k, v] of String(s).split(';').filter(Boolean).map(x => x.split(':'))) if (panel.style.getPropertyValue(k) !== v) panel.style.setProperty(k, v); },
    close(how) { return close(self, how); },
  };
  self.draw();
  if (kind === 'card') toastNow?.lift();
  $('#layers').append(root);
  layers.push(self);
  stack();
  guard(root);
  follow(self, dim);
  const past = () => { panel.classList.toggle('scrolled', scroller.scrollTop > 8); panel.classList.toggle('deep', scroller.scrollTop > 128); };
  scroller.addEventListener('scroll', past, { passive: true });
  fade(dim, 0, 1, 260, { fill: 'backwards' });
  const start = tile && !calm() ? placeOf(tile, panel, first) : null;
  if (start) {
    const ghost = lookalike(tile, panel, start.s);
    tile.style.visibility = 'hidden';
    panel.classList.add('moving');
    clip(panel, start.clip, OPEN, 420);
    // The words of the tile are gone before those of the sheet come in. Both at once would be a jumble.
    fade(ghost, 1, 0, 150).then(() => ghost.remove());
    for (const el of [...$$('.hero > *', panel), parts.head, parts.foot]) fade(el, 0, 1, 220, { delay: 110, fill: 'backwards' });
    self.opening = move(panel, start, {}, 'heavy').then(() => { panel.classList.remove('moving'); self.opening = null; });
  } else {
    self.opening = move(panel, calm() ? { o: 0 } : { y: panel.offsetHeight + 40 }, {}, 'heavy').then(() => { self.opening = null; });
  }
  panel.focus({ preventScroll: true });
  return self;
}

/** A small sheet that gets higher or lower stays where it is on the screen and glides from there, so nothing jumps away from the finger. */
function grow(self, by) {
  const { panel, root } = self;
  if (Math.abs(by) < 2 || self.closed || panel.classList.contains('pulled')) return;
  guard(root);
  if (calm()) return;
  const now = where(panel);
  stopMoving(panel);
  move(panel, { x: now.x, y: now.y + by, sx: now.sx, sy: now.sy, o: now.o }, {}, 'snappy');
}
/** For a moment the buttons at the bottom do not react: what appears under a finger must not be pressed by the tap that brought it. */
function guard(root) {
  root.classList.add('settling');
  clearTimeout(root.settled);
  root.settled = setTimeout(() => root.classList.remove('settling'), 320);
}

const OPEN = 'inset(0px 0px 0px 0px round 38px)';
/** The clip travels in an animation of its own, so that the movement itself stays with the phone's compositor. */
const clip = (panel, from, to, duration, options = {}) => panel.animate([{ clipPath: from }, { clipPath: to }], { duration, easing: 'cubic-bezier(.25,.8,.3,1)', ...options });
/** Where a sheet has to be to lie exactly on a tile: same place, same width, cut to the tile's height. */
function placeOf(tile, panel, t = tile.getBoundingClientRect()) {
  const w = panel.offsetWidth, h = panel.offsetHeight, box = panel.offsetParent?.getBoundingClientRect() || { left: 0, top: 0 };
  if (!t.width || t.bottom < 0 || t.top > innerHeight || !w) return null;
  const s = t.width / w, corner = parseFloat(getComputedStyle(tile).borderTopLeftRadius) || 0;
  return { x: t.left - box.left - panel.offsetLeft, y: t.top - box.top - panel.offsetTop, s, clip: `inset(0px 0px ${Math.max(0, h - t.height / s).toFixed(1)}px 0px round ${(corner / s).toFixed(1)}px)` };
}
/** A picture of the tile on top of the sheet, so that one turns into the other instead of flashing. */
function lookalike(tile, panel, s) {
  const ghost = tile.cloneNode(true);
  ghost.inert = true;
  ghost.classList.add('ghost');
  Object.assign(ghost.style, { visibility: '', width: `${tile.offsetWidth}px`, height: `${tile.offsetHeight}px`, transform: `scale(${1 / s})` });
  panel.append(ghost);
  return ghost;
}
/** Where the tile will be once the screen behind the sheet is back at its full size. */
function restingPlace(tile) {
  const host = tile.closest('.sheet') || $('#app'), had = host.style.cssText;
  host.style.cssText = `${had};transition:none;transform:none`;
  const t = tile.getBoundingClientRect();
  host.style.cssText = `${had};transition:none`;
  host.getBoundingClientRect();
  host.style.cssText = had;
  return t;
}

async function close(self, how, speed = { x: 0, y: 0 }) {
  if (self.closed) return;
  self.closed = true;
  const { panel, root, from: tile } = self, dim = $('.dim', root);
  const now = where(panel), seen = getComputedStyle(dim).opacity;
  layers.splice(layers.indexOf(self), 1);
  stack();
  self.onClose?.();
  root.classList.add('closing');
  const end = how !== 'down' && !calm() && tile?.isConnected ? placeOf(tile, panel, restingPlace(tile)) : null;
  stopMoving(panel);
  panel.style.transform = '';
  fade(dim, seen, 0, 280);
  if (end) {
    const ghost = lookalike(tile, panel, end.s);
    panel.classList.add('moving');
    for (const el of [...$$('.hero > *', panel), $('.sheet-head', panel), $('.sheet-foot', panel)]) fade(el, 1, 0, 100);
    fade(ghost, 0, 1, 170, { delay: 50, easing: 'ease-in' });
    clip(panel, OPEN, end.clip, 260, { fill: 'both' });
    const way = Math.hypot(end.x - now.x, end.y - now.y);
    await move(panel, now, end, 'heavy', { fill: 'both', speed: clamp(journeys(Math.hypot(speed.x, speed.y), way), 0, 10) * (speed.y * (end.y - now.y) >= 0 ? 1 : -0.4) });
  } else {
    const down = panel.offsetHeight + 60;
    await move(panel, calm() ? { o: 1 } : now, calm() ? { o: 0 } : { ...now, y: down }, 'smooth', { fill: 'both', speed: clamp(journeys(speed.y, down - now.y), 0, 14) });
  }
  if (tile) tile.style.visibility = '';
  root.remove();
  if (self.opener?.isConnected && !topSheet()) self.opener.focus?.({ preventScroll: true });
}
export const closeAll = () => Promise.all([...layers].reverse().map(l => l.close('down')));
acts['close-sheet'] = () => topSheet()?.close();

/** Hides something from VoiceOver, or shows it again. */
export const hush = (el, on) => { if (on) el.setAttribute('aria-hidden', 'true'); else el.removeAttribute('aria-hidden'); };
/**
 * Only the top layer can be used, and what is behind it steps back a little, as on iPhone. Fingers reach nothing else, because the layer covers
 * the screen. `inert` would keep the keyboard out as well, but it restyles everything behind, which costs frames just when things move.
 */
function stack() {
  const tall = l => l.root.classList.contains('tall');
  document.documentElement.classList.toggle('behind', layers.some(tall));
  hush($('#app'), layers.length > 0);
  layers.forEach((l, i) => { hush(l.root, i < layers.length - 1); l.panel.classList.toggle('back', layers.slice(i + 1).some(tall)); });
}
addEventListener('focusin', e => {
  const top = topSheet();
  if (top && !top.root.contains(e.target) && e.target.closest('#app, .layer')) top.panel.focus({ preventScroll: true });
});

/**
 * Pulling a sheet down closes it. It starts only where its content is scrolled to the top, and it can catch a sheet that is still opening.
 * Touch events and not pointer events: once the phone scrolls, only these can still be taken over.
 */
function follow(self, dim) {
  const { panel, scroller } = self;
  let x0 = 0, y0 = 0, at = { x: 0, y: 0, sx: 1 }, speed = null, state = 'off';
  panel.addEventListener('touchstart', e => {
    const p = e.touches[0], busy = e.touches.length > 1 || e.target.closest('input, textarea, select, [data-scrub], .hscroll');
    x0 = p.clientX; y0 = p.clientY; speed = new Speed(); speed.add(x0, y0, e.timeStamp);
    state = busy || self.closed || (scroller.contains(e.target) && scroller.scrollTop > 0) ? 'off' : 'armed';
  }, { passive: true });
  panel.addEventListener('touchmove', e => {
    if (state === 'off') return;
    const p = e.touches[0], dx = p.clientX - x0, dy = p.clientY - y0;
    if (state === 'armed') {
      if (dy < 0 || Math.abs(dx) > Math.abs(dy)) { state = 'off'; return; }
      if (dy < 5) return;
      state = 'pulling'; y0 += 5;
      at = where(panel); stopMoving(panel); self.opening = null;
      panel.classList.add('moving', 'pulled');
    }
    if (e.cancelable) e.preventDefault();
    speed.add(p.clientX, p.clientY, e.timeStamp);
    const h = panel.offsetHeight, by = dy < 0 ? rubber(dy, 60) : dy, small = self.from ? at.sx * (1 - clamp(by, 0, h) / h * 0.16) : at.sx;
    // It shrinks towards the finger, not towards its own corner.
    const x = at.x + (self.from ? dx * 0.7 + (x0 - panel.offsetLeft) * (at.sx - small) : 0), y = at.y + by * (self.from ? 0.92 : 1);
    panel.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${small})`;
    dim.style.opacity = String(1 - clamp(by / h, 0, 1) * 0.9);
  }, { passive: false });
  const end = e => {
    if (state !== 'pulling') { state = 'off'; return; }
    state = 'off';
    const v = speed.get(), now = where(panel);
    panel.classList.remove('pulled');
    if (e.type === 'touchend' && (v.y > 0.45 || (now.y > panel.offsetHeight * 0.24 && v.y > -0.2))) return close(self, '', v);
    panel.style.transform = ''; dim.style.opacity = '';
    move(panel, now, {}, 'snappy', { speed: clamp(journeys(v.y, -now.y), -6, 6) }).then(() => panel.classList.remove('moving'));
  };
  panel.addEventListener('touchend', end);
  panel.addEventListener('touchcancel', end);
}

// ---------------------------------------------------------------- menus
let openMenu = null;
/** A menu hanging from a button. Items: { label, icon, run, on, danger, note }, { title } or '-' for a line. */
export function menu(anchor, items) {
  if (openMenu) { const same = openMenu.anchor === anchor; openMenu.close(); if (same) return; }
  const root = document.createElement('div'), real = items.filter(Boolean);
  root.className = 'menu-layer';
  root.innerHTML = String(html`<div class="menu" role="menu">${real.map((m, i) => m === '-' ? raw('<hr>')
    : m.title ? html`<p>${m.title}</p>`
    : html`<button role="${m.on == null ? 'menuitem' : 'menuitemradio'}" ${m.on == null ? '' : raw(`aria-checked="${Boolean(m.on)}"`)}
        class="${m.danger ? 'danger' : ''}" data-i="${i}">${m.on == null ? '' : html`<span class="tickmark">${m.on ? icon('check') : ''}</span>`}<span>${m.label}${m.note ? html`<small>${m.note}</small>` : ''}</span>${m.icon ? icon(m.icon) : ''}</button>`)}</div>`);
  $('#layers').append(root);
  const box = $('.menu', root), a = anchor.getBoundingClientRect(), below = a.bottom + 8 + box.offsetHeight < innerHeight - 20;
  const left = clamp(a.right - box.offsetWidth, 12, innerWidth - box.offsetWidth - 12);
  box.style.left = `${left}px`;
  box.style.top = `${below ? a.bottom + 8 : Math.max(12, a.top - 8 - box.offsetHeight)}px`;
  box.style.transformOrigin = `${clamp(a.left + a.width / 2 - left, 0, box.offsetWidth)}px ${below ? '0' : '100%'}`;
  move(box, { s: 0.4, o: 0 }, {}, 'snappy', { fade: 0.18 });
  anchor.setAttribute('aria-expanded', 'true');
  const buttons = $$('button', box);
  const self = {
    anchor,
    async close(refocus) {
      if (openMenu !== self) return;
      openMenu = null;
      anchor.removeAttribute('aria-expanded');
      root.style.pointerEvents = 'none';
      if (refocus) anchor.focus?.({ preventScroll: true });
      await move(box, { o: 1 }, { s: 0.6, o: 0 }, 'quick', { fill: 'both', fade: 0.5 });
      root.remove();
    },
  };
  openMenu = self;
  root.addEventListener('click', e => {
    e.stopPropagation();
    const b = e.target.closest('button');
    self.close(true);
    if (b) { tick(); real[Number(b.dataset.i)].run(); }
  });
  root.addEventListener('keydown', e => {
    const at = buttons.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.stopPropagation(); self.close(true); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); buttons[(at + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length].focus(); }
    if (e.key === 'Tab') self.close();
  });
  (buttons.find(b => b.getAttribute('aria-checked') === 'true') || buttons[0])?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- short messages
let toastNow = null;
export function toast(message, { action, run, icon: name, time = 3000, high = Boolean(topSheet()?.root.classList.contains('card')) } = {}) {
  toastNow?.hide();
  // It stands just above the buttons at the bottom, where it covers neither them nor the ones at the top. Over a small sheet there is room.
  const el = document.createElement('div');
  let way = high ? -1 : 1;
  el.className = `toast ${high ? 'high' : ''}`;
  el.innerHTML = String(html`${name ? icon(name) : ''}<span>${message}</span>${action ? html`<button>${action}</button>` : ''}`);
  $('#toasts').append(el);
  move(el, { y: 60 * way, s: 0.8, o: 0 }, {}, 'snappy');
  let done = false;
  const hide = () => {
    if (done) return;
    done = true; clearTimeout(timer);
    if (toastNow?.hide === hide) toastNow = null;
    move(el, { o: 1 }, { y: 40 * way, s: 0.85, o: 0 }, 'quick', { fill: 'both', fade: 0.6 }).then(() => el.remove());
  };
  const timer = setTimeout(hide, action ? Math.max(time, 6500) : time);
  $('button', el)?.addEventListener('click', () => { hide(); run(); });
  let y0 = 0;
  el.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchmove', e => { if ((e.touches[0].clientY - y0) * way > 14) hide(); }, { passive: true });
  // A small sheet comes up where it stands: then it glides to the top, out of its way.
  const lift = () => { if (done || way < 0) return; const was = el.getBoundingClientRect().top; way = -1; el.classList.add('high'); move(el, { y: was - el.getBoundingClientRect().top }, {}, 'smooth'); };
  toastNow = { hide, lift };
}

// ---------------------------------------------------------------- small pieces
export const stars = (value, cls = '') => html`<span class="stars ${cls}" role="img" aria-label="${value ? `${Math.round(value * 10) / 10} of 5` : 'Not rated'}">${[1, 2, 3, 4, 5].map(n => html`<i class="${value >= n - 0.25 ? 'on' : ''}">${icon('star')}</i>`)}</span>`;
/** A number whose digits roll when it changes. `unit` stands behind it. */
export function roll(value, unit = '') {
  const s = String(value);
  return html`<span class="roll" role="img" aria-label="${s}${unit ? ` ${unit}` : ''}">${[...s].map((c, i) => (/\d/.test(c)
    ? html`<span class="wheel" data-key="w${s.length - i}"><span style="--d:${c}">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => html`<b>${n}</b>`)}</span></span>` : html`<span data-key="s${s.length - i}">${c}</span>`))}</span>`;
}
/** Buttons of which one is chosen, with a lens that slides to it. `list`: [[value, label, icon], …]. */
export const segments = (act, list, value, label = '') => html`<div class="seg" role="group" aria-label="${label}" style="--n:${list.length};--i:${Math.max(0, list.findIndex(([v]) => v === value))}"><i class="lens"></i>${list.map(([v, text, i]) =>
  html`<button data-act="${act}" data-v="${v}" aria-pressed="${v === value ? 'true' : 'false'}">${i ? icon(i) : ''}${text}</button>`)}</div>`;

export function dayName(ms, now = Date.now()) {
  const days = Math.round((dayOf(now) - dayOf(ms)) / 864e5);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  const d = new Date(ms);
  if (days > 1 && days < 7) return d.toLocaleDateString('en', { weekday: 'long' });
  return shortDate(ms, now);
}
/** "Jan 13". The year stands behind it only where it could be mistaken. */
/** "Jan 13", which never breaks between the month and the day. */
export const shortDate = (ms, now = Date.now()) => new Date(ms).toLocaleDateString('en', { day: 'numeric', month: 'short', ...(Math.abs(ms - now) < 300 * 864e5 ? {} : { year: 'numeric' }) }).replace(/ (?=\d+\b)/, '\u00a0');
export const timeName = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

if (typeof document !== 'undefined') {
  // iPhones only show pressed states once the page listens for touches.
  document.addEventListener('touchstart', () => {}, { passive: true });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !openMenu) topSheet()?.close(); });
}

// Motion: springs that pick up the speed of a finger, elements that glide to their new place, light taps.
// Safari hands an animation to the phone's compositor, which draws up to 120 times a second, only when it moves nothing but
// transform and opacity and its easing is a simple one. So a spring is written out here as keyframes, not as a linear() easing.

const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
/** The person asked their phone for less motion. */
export const calm = () => still.matches;

// ---------------------------------------------------------------- springs
/** How they feel: [seconds of the main movement, how far it swings past the end, 0 to 1]. */
const FEEL = { smooth: [0.46, 0], quick: [0.3, 0.06], snappy: [0.4, 0.17], bouncy: [0.48, 0.36], heavy: [0.56, 0.1] };
const made = new Map();
/** A spring from 0 to 1 as [[time from 0 to 1, place], …] and how many milliseconds it takes. `speed`: whole journeys per second at the start. */
function spring(how = 'smooth', speed = 0) {
  const [time, bounce] = FEEL[how] || FEEL.smooth, v = Math.max(-14, Math.min(24, Math.round(speed * 2) / 2)), key = `${how}/${v}`;
  if (made.has(key)) return made.get(key);
  const w = 2 * Math.PI / time, z = 1 - bounce, wd = w * Math.sqrt(Math.max(1e-6, 1 - z * z));
  const left = bounce ? t => Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w - v) / wd * Math.sin(wd * t)) : t => Math.exp(-w * t) * (1 + (w - v) * t);
  let end = time * 3.4;
  while (end > time * 0.7 && Math.abs(left(end)) < 0.002) end -= 1 / 120;
  const n = 34;   // closer together at the start, where it moves fastest
  const points = Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) ** 1.5; return [t, i === n ? 1 : 1 - left(end * t)]; });
  const out = { points, duration: Math.round(end * 1000) };
  made.set(key, out);
  return out;
}

const REST = { x: 0, y: 0, s: 1, sx: 1, sy: 1, r: 0 };
const mix = (a, b, p) => a + (b - a) * p;
const css = p => `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0)${p.r ? ` rotate(${p.r.toFixed(2)}deg)` : ''} scale(${(p.s * p.sx).toFixed(4)}, ${(p.s * p.sy).toFixed(4)})`;
/** Where an element is right now, in the middle of a movement as well. */
export function where(el) {
  const c = getComputedStyle(el), m = new DOMMatrixReadOnly(c.transform === 'none' ? '' : c.transform);
  return { x: m.e, y: m.f, sx: Math.hypot(m.a, m.b) || 1, sy: Math.hypot(m.c, m.d) || 1, o: Number(c.opacity) };
}
/**
 * Moves an element with a spring from one place to another: { x, y, s, sx, sy, r, o } for sideways, down, scale, turn and opacity.
 * What is left out is at rest. Resolves when it is over or was replaced. With "Reduce Motion" only fading is played.
 */
export function move(el, from, to = {}, how = 'smooth', { speed = 0, delay = 0, fill = 'backwards', fade = 0.32 } = {}) {
  if (!el?.animate) return Promise.resolve();
  const fades = 'o' in from || 'o' in to, a = { ...REST, o: 1, ...from }, b = { ...REST, o: 1, ...to };
  if (calm()) return fades ? el.animate([{ opacity: a.o }, { opacity: b.o }], { duration: 160, fill, easing: 'linear' }).finished.catch(() => {}) : Promise.resolve();
  const { points, duration } = spring(how, speed);
  const frames = points.map(([offset, p]) => ({
    offset, transform: css(Object.fromEntries(Object.keys(REST).map(k => [k, mix(a[k], b[k], p)]))),
    ...(fades ? { opacity: mix(a.o, b.o, Math.min(1, offset / fade)) } : {}),
  }));
  if (fill !== 'both' && fill !== 'forwards' && css({ ...REST, ...to }) === css(REST)) frames[frames.length - 1].transform = 'none';
  return el.animate(frames, { duration, delay, fill, easing: 'linear' }).finished.catch(() => {});
}
/** Plain fading and other small changes that need no spring. */
export const fade = (el, from, to, duration = 200, options = {}) => (el?.animate ? el.animate([{ opacity: from }, { opacity: to }], { duration, easing: 'ease-out', fill: 'both', ...options }).finished.catch(() => {}) : Promise.resolve());
export const stopMoving = el => { for (const a of el.getAnimations()) a.cancel(); };

/** New things on a screen rise a little and fade in, each a moment after the one before. */
export function rise(els, { y = 22, step = 34, how = 'snappy', delay = 0, most = 10 } = {}) {
  let n = 0;
  for (const el of els) { if (n >= most) break; move(el, { y, s: 0.97, o: 0 }, {}, how, { delay: delay + n++ * step }); }
}
export const pop = (el, s = 0.6, how = 'bouncy') => move(el, { s }, {}, how);

/** Runs `change`, then lets everything glide from where it was to where it is now. What is new fades in, what left fades out. */
export function glide(root, selector, change, { how = 'snappy' } = {}) {
  if (calm()) return change();
  const all = () => [...root.querySelectorAll(selector)], nameOf = el => el.dataset.key || el.dataset.id;
  const near = box => box.bottom > -160 && box.top < innerHeight * 1.3 && box.width > 0;
  const before = new Map();
  for (const el of all()) { const box = el.getBoundingClientRect(); if (near(box)) before.set(nameOf(el), { el, box }); }
  change();
  const now = all().map(el => [el, nameOf(el), el.getBoundingClientRect()]);
  let fresh = 0;
  for (const [el, name, box] of now) {
    const was = before.get(name)?.box;
    before.delete(name);
    if (!near(box)) continue;
    if (!was) move(el, { s: 0.92, o: 0 }, {}, how, { delay: Math.min(fresh++, 8) * 22 });
    else if (Math.abs(was.left - box.left) > 0.5 || Math.abs(was.top - box.top) > 0.5) {
      // Same size as before or not: what counts is that its middle travels in a straight line.
      move(el, { x: was.left + was.width / 2 - box.left - box.width / 2, y: was.top + was.height / 2 - box.top - box.height / 2 }, {}, how);
    }
  }
  const host = root.getBoundingClientRect();
  for (const { el, box } of before.values()) {
    if (el.isConnected || getComputedStyle(root).position === 'static') continue;
    el.inert = true; delete el.dataset.key; delete el.dataset.id;
    Object.assign(el.style, { position: 'absolute', margin: 0, left: `${box.left - host.left + root.scrollLeft}px`, top: `${box.top - host.top + root.scrollTop}px`, width: `${box.width}px`, height: `${box.height}px`, pointerEvents: 'none' });
    root.append(el);
    move(el, { o: 1 }, { s: 0.9, o: 0 }, 'quick', { fill: 'both' }).then(() => el.remove());
  }
}

// ---------------------------------------------------------------- light taps
/** A light tap on iPhones that support it: toggling a hidden system switch plays the haptic. */
export function tick() {
  if (calm() || !matchMedia('(pointer: coarse)').matches) return;
  try {
    const label = document.createElement('label');
    label.ariaHidden = 'true'; label.style.display = 'none';
    label.innerHTML = '<input type="checkbox" switch tabindex="-1">';
    document.head.append(label); label.click(); label.remove();
  } catch { /* no haptics here */ }
}

// ---------------------------------------------------------------- following a finger
/** The speed of a finger over its last moves, in pixels per millisecond. */
export class Speed {
  constructor() { this.list = []; }
  add(x, y, t) { this.list.push([x, y, t]); while (this.list.length > 2 && t - this.list[0][2] > 90) this.list.shift(); }
  get() {
    const a = this.list[0], b = this.list.at(-1), dt = a && b ? b[2] - a[2] : 0;
    return dt > 0 ? { x: (b[0] - a[0]) / dt, y: (b[1] - a[1]) / dt } : { x: 0, y: 0 };
  }
}
/** From pixels per millisecond to whole journeys per second, for a spring that has `way` pixels to go. */
export const journeys = (speed, way) => (Math.abs(way) < 1 ? 0 : speed * 1000 / way);
/**
 * Follows one finger (or the mouse) from the moment it moves along `axis`. `ready(e)` says whether it may start, `moving(d, e)` gets the
 * distance so far, `end(d, speed, cancelled)` where it was let go. The element needs touch-action, so that the phone does not scroll instead.
 */
export function drag(el, { axis = 'x', ready = () => true, start, moving, end, slack = 6 }) {
  let id = null, x0 = 0, y0 = 0, on = false, speed = null, swallow = false;
  el.addEventListener('pointerdown', e => {
    if (id !== null || (e.pointerType === 'mouse' && e.button) || !ready(e)) return;
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY; on = false; speed = new Speed(); speed.add(x0, y0, e.timeStamp);
  });
  el.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (!on) {
      if (Math.hypot(dx, dy) < slack) return;
      if (axis !== 'any' && (axis === 'x') !== (Math.abs(dx) > Math.abs(dy))) { id = null; return; }
      on = true;
      try { el.setPointerCapture(id); } catch { /* the finger is already gone */ }
      start?.(e);
    }
    speed.add(e.clientX, e.clientY, e.timeStamp);
    moving({ x: dx, y: dy }, e);
  });
  const up = cancelled => e => {
    if (e.pointerId !== id) return;
    id = null;
    if (!on) return;
    on = false; swallow = true; setTimeout(() => { swallow = false; }, 60);
    end?.({ x: e.clientX - x0, y: e.clientY - y0 }, speed.get(), cancelled);
  };
  el.addEventListener('pointerup', up(false));
  el.addEventListener('pointercancel', up(true));
  // Letting go after a drag is not a tap on whatever lies under the finger.
  el.addEventListener('click', e => { if (swallow) { e.preventDefault(); e.stopPropagation(); swallow = false; } }, true);
}
/** Past the end of its way, something follows the finger less and less. */
export const rubber = (over, size = 300) => (1 - 1 / (Math.abs(over) * 0.55 / size + 1)) * size * Math.sign(over);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Once per frame at most, with the newest values. For scrolling and dragging. */
export function onFrame(run) {
  let asked = 0, args = null;
  return (...now) => { args = now; asked ||= requestAnimationFrame(() => { asked = 0; run(...args); }); };
}

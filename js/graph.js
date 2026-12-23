// The water in the cup while a recipe runs, as a curve. Any curve can flow into any other, because each is made of the same number of points.

import { timeline, clock, tempText } from './recipe.js';
import { calm, tick } from './motion.js';
import { html, raw } from './ui.js';

const N = 90, W = 360, H = 120;
/** The curve as points from 0 to 1. */
function points(r) {
  const steps = timeline(r), T = steps.at(-1)?.rest || 1, V = steps.at(-1)?.total || 1;
  let k = 0;
  return Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N * T;
    while (k < steps.length - 1 && t > steps[k].rest) k++;
    const s = steps[k];
    return !s ? 0 : t >= s.end ? s.total / V : (s.below + (s.total - s.below) * Math.max(0, t - s.from) / ((s.end - s.from) || 1)) / V;
  });
}
const line = list => list.map((v, i) => `${i ? 'L' : 'M'}${(i / N * W).toFixed(1)} ${(H - 4 - v * (H - 10)).toFixed(1)}`).join('');
let count = 0;
/** The curve as a picture. It fills the box that it is put in. */
export function curveOf(r, cls = 'curve') {
  const d = line(points(r)), id = `g${++count % 5000}`;
  return html`<svg class="${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".34"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <path class="area" fill="url(#${id})" d="${raw(d)}L${W} ${H}L0 ${H}Z"/><path class="line" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" d="${raw(d)}"/></svg>`;
}
/** How a bag went down cup by cup, and where it is heading. `past` and `next` are [[x, y], …] from 0 to 1. */
export function levelLine({ past, next }, cls = 'fall') {
  const at = ([x, y]) => `${(x * W).toFixed(1)} ${(6 + (1 - y) * (H - 12)).toFixed(1)}`, d = past.map((p, i) => `${i ? 'L' : 'M'}${at(p)}`).join(''), here = past.at(-1), id = `g${++count % 5000}`;
  return html`<span class="${cls}" aria-hidden="true"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".3"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <path fill="url(#${id})" d="${raw(d)}V${H}H${(past[0][0] * W).toFixed(1)}Z"/><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" d="${raw(d)}"/>${next ? html`<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="1 7" opacity=".8" vector-effect="non-scaling-stroke" d="M${at(here)}L${at(next)}"/>` : ''}</svg>
    <i style="left:${(here[0] * 100).toFixed(1)}%;top:${((6 + (1 - here[1]) * (H - 12)) / H * 100).toFixed(1)}%"></i></span>`;
}
const shown = new WeakMap();
/** Lets the curve in `svg` flow into the one of `r`. */
export function flowTo(svg, r, time = 420) {
  const to = points(r), from = shown.get(svg)?.now || shown.get(svg)?.to || to, [area, top] = svg.querySelectorAll('path');
  cancelAnimationFrame(shown.get(svg)?.frame);
  const put = list => { const d = line(list); top.setAttribute('d', d); area.setAttribute('d', `${d}L${W} ${H}L0 ${H}Z`); };
  const state = { to, now: from, frame: 0 };
  shown.set(svg, state);
  if (calm() || !time || from === to) { state.now = to; return put(to); }
  const start = performance.now();
  const step = t => {
    const p = Math.min(1, (t - start) / time), e = 1 - (1 - p) ** 3;
    state.now = p === 1 ? to : from.map((v, i) => v + (to[i] - v) * e);
    put(state.now);
    if (p < 1) state.frame = requestAnimationFrame(step);
  };
  state.frame = requestAnimationFrame(step);
}
/** Remembers what a freshly drawn curve shows, so that the next flowTo() starts from there. */
export const showing = (svg, r) => shown.set(svg, { to: points(r), now: points(r), frame: 0 });

/** What happens at a place from 0 to 1 on the time axis. */
function momentOf(r, p) {
  const steps = timeline(r), T = steps.at(-1).rest, t = Math.max(0, Math.min(1, p)) * T, s = steps.find(x => t <= x.rest) || steps.at(-1), pour = r.pours[s.i];
  const water = t >= s.end ? s.total : s.below + (s.total - s.below) * (t - s.from) / ((s.end - s.from) || 1);
  return { i: s.i, share: water / (steps.at(-1).total || 1), time: clock(t), water: Math.round(water), resting: t > s.end + 0.01, title: pour.name || (s.i ? `Pour ${s.i + 1}` : 'Bloom'), text: t > s.end + 0.01 ? 'waiting' : `at ${tempText(pour.temp)}` };
}
/** Running a finger along the curve tells what happens when. `box` holds the curve and a .probe; `recipe` gives the one on show. */
export function probe(box, recipe) {
  const mark = box.querySelector('.probe'), label = box.querySelector('.probe-text');
  let last = -1;
  const show = e => {
    const r = recipe(), b = box.getBoundingClientRect(), p = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)), m = momentOf(r, p);
    if (last !== m.i * 2 + m.resting) { last = m.i * 2 + m.resting; tick(); }
    mark.style.transform = `translate3d(${p * b.width}px, 0, 0)`;
    mark.style.setProperty('--y', `${(4 + (1 - m.share) * (H - 10)) / H * 100}%`);
    label.textContent = `${m.time}  ${m.title}, ${m.text}  ${m.water} ml`;
    label.style.transform = `translate3d(${Math.max(0, Math.min(b.width - label.offsetWidth, p * b.width - label.offsetWidth / 2))}px, 0, 0)`;
  };
  const off = () => { box.classList.remove('probing'); last = -1; };
  box.addEventListener('pointerdown', e => { box.classList.add('probing'); try { box.setPointerCapture(e.pointerId); } catch { /* gone */ } show(e); });
  box.addEventListener('pointermove', e => { if (box.classList.contains('probing')) show(e); });
  box.addEventListener('pointerup', off); box.addEventListener('pointercancel', off);
}

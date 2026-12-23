// The frame that both apps share: pages side by side that the phone itself swipes, the dock with its sliding lens, and the panel behind the plus.

import { html, icon, raw, acts, $, $$, tick, hush } from './ui.js';
import { calm, drag, clamp, onFrame, rise, move, rubber } from './motion.js';

/**
 * `pages`: [[id, label, icon], …]. `actions()` gives what the panel offers: [{ act, label, icon, main, href, photos }, …]. With `href` it is a
 * link, with `photos` ('camera' or 'library') it picks pictures. `passing(p)` hears where the pages are while they move, 0 for the first one.
 */
export function frame({ pages, actions, title = 'What’s next?', passing = () => {} }) {
  const last = pages.length - 1, pager = () => $('#pager');
  let now = 0, snapping = 0, open = false;

  /** The lens stretches a little on its way from one tab to the next. */
  const place = (lens, p) => { const part = Math.abs(p - Math.round(p)) * 2; lens.style.transform = `translate3d(${p * 100}%, 0, 0) scale(${1 + part * 0.1}, ${1 - part * 0.08})`; };
  function show(i) {
    const el = pager(), w = el.clientWidth;
    el.style.scrollSnapType = 'none';
    el.scrollTo({ left: i * w, behavior: calm() ? 'auto' : 'smooth' });
    clearTimeout(snapping);
    const again = () => { if (Math.abs(el.scrollLeft - i * w) < 2) el.style.scrollSnapType = ''; else snapping = setTimeout(again, 120); };
    snapping = setTimeout(again, 260);
  }
  const follow = onFrame(() => {
    const p = pager().scrollLeft / (pager().clientWidth || 1), i = clamp(Math.round(p), 0, last);
    place($('#tabs .lens'), p);
    passing(p);
    if (i === now) return;
    now = i; tick();
    $$('#tabs button').forEach((b, k) => b.setAttribute('aria-selected', k === i ? 'true' : 'false'));
  });
  acts.tab = el => {
    const i = Number(el.dataset.i);
    if (i === now) $(`#${pages[i][0]}`).scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); else show(i);
  };

  // ---------------------------------------------------------------- the panel behind the plus
  const action = a => {
    const inside = html`<span>${icon(a.icon)}</span>${a.label}`, look = `act ${a.main ? 'main' : ''}`;
    return a.photos ? html`<label class="${look}">${inside}<input type="file" accept="image/*" ${raw(a.photos === 'camera' ? 'capture="environment"' : 'multiple')} data-photos></label>`
      : a.href != null ? html`<a class="${look}" data-act="${a.act}" href="${a.href || '#'}" target="_blank" rel="noopener">${inside}</a>` : html`<button class="${look}" data-act="${a.act}">${inside}</button>`;
  };
  function panel(on) {
    if (open === on) return;
    open = on; tick();
    const root = $('#dock'), box = $('#panel'), quiet = calm();
    if (on) box.innerHTML = String(html`<h2>${title}</h2>${actions().map(action)}`);
    const bar = $('.bar', root).getBoundingClientRect(), p = box.getBoundingClientRect();
    const small = `inset(${Math.max(0, p.height - bar.height)}px ${p.width - bar.width}px 0px 0px round 32px)`, big = 'inset(0px 0px 0px 0px round 36px)';
    root.classList.toggle('open', on); root.classList.toggle('shutting', !on);
    $('#veil').classList.toggle('on', on);
    box.inert = !on; $('.plus', root).setAttribute('aria-expanded', String(on)); $('.plus', root).setAttribute('aria-label', on ? 'Close' : 'Add');
    hush($('#pager'), on);
    const run = box.animate([{ clipPath: on ? small : big, opacity: on ? 0.4 : 1 }, { clipPath: on ? big : small, opacity: on ? 1 : 0.2 }], { duration: quiet ? 1 : on ? 420 : 260, easing: 'cubic-bezier(.22, .9, .25, 1)', fill: 'both' });
    if (on) rise($$('.act, h2', box), { y: 26, step: 26, how: 'bouncy', delay: 40 });
    run.finished.then(() => { if (open === on) { root.classList.remove('shutting'); run.cancel(); } }).catch(() => {});
  }
  acts.plus = () => panel(!open);
  acts['plus-off'] = () => panel(false);

  /** Draws the dock and starts listening. */
  function start() {
    $('#dock').innerHTML = String(html`<div class="dock-in"><div class="panel-shade"></div><div class="panel" id="panel" inert></div>
      <div class="bar"><div class="glass"></div><div class="tabs" id="tabs" role="tablist" style="--n:${pages.length}"><i class="lens"></i>${pages.map(([id, label, sign], i) => html`<button role="tab" data-act="tab" data-i="${i}" aria-controls="${id}" aria-selected="${i === now ? 'true' : 'false'}">${icon(sign)}${label}</button>`)}</div></div>
      <button class="plus" data-act="plus" aria-expanded="false" aria-label="Add">${icon('plus')}</button></div>`);
    const tabs = $('#tabs'), lens = $('.lens', tabs);
    let from = 0, p = 0;
    // The lens can be pulled along the dock, and the pages follow the finger.
    drag(tabs, {
      axis: 'x',
      start() { clearTimeout(snapping); from = pager().scrollLeft / pager().clientWidth; pager().style.scrollSnapType = 'none'; tabs.classList.add('held'); },
      moving(d) { p = clamp(from + d.x / (tabs.clientWidth / pages.length), 0, last); pager().scrollLeft = p * pager().clientWidth; place(lens, p); },
      end(d, speed) { tabs.classList.remove('held'); show(clamp(Math.round(p + clamp(speed.x * 0.5, -0.6, 0.6)), 0, last)); },
    });
    // The panel goes away downwards, with the finger.
    const box = $('#panel'), at = d => (d.y > 0 ? d.y : rubber(d.y, 40));
    drag(box, {
      axis: 'y', slack: 8, ready: () => open, moving(d) { box.style.transform = `translate3d(0, ${at(d)}px, 0)`; },
      end(d, speed) {
        box.style.transform = '';
        move(box, { y: at(d) }, {}, 'snappy');
        if (d.y > 70 || speed.y > 0.4) panel(false);
      },
    });
    for (const [id] of pages) {
      const el = $(`#${id}`);
      el.addEventListener('scroll', () => el.classList.toggle('past', el.scrollTop > 6), { passive: true });
    }
    pager().addEventListener('scroll', follow, { passive: true });
    // A finger that stops the pages on their way decides anew where they go. Without this they would stay halfway.
    let held = 0;
    pager().addEventListener('touchstart', () => { held = pager().scrollLeft; }, { passive: true });
    pager().addEventListener('touchend', e => {
      const el = pager(), w = el.clientWidth || 1, at = el.scrollLeft / w, by = at - held / w;
      if (el.style.scrollSnapType && !e.touches.length) show(clamp(Math.abs(by) > 0.12 ? (by > 0 ? Math.ceil(at) : Math.floor(at)) : Math.round(at), 0, last));
    }, { passive: true });
    addEventListener('resize', () => { pager().scrollLeft = now * pager().clientWidth; });
    addEventListener('keydown', e => { if (e.key === 'Escape' && open) panel(false); });
    addEventListener('focusin', e => { if (open && e.target.closest('.page')) $('.plus').focus(); });
  }
  // From the very beginning, since the pages that come before the app have buttons too.
  addEventListener('click', e => {
    const el = e.target.closest('[data-act]'), chosen = open && e.target.closest('#panel .act');
    // A picture is picked through the field inside the label, which has to stay usable until the phone has opened its sheet.
    if (chosen) { if (el) panel(false); else setTimeout(() => panel(false), 400); }
    if (el && acts[el.dataset.act] && !el.disabled) acts[el.dataset.act](el, e);
  });
  return { show, start, now: () => now };
}

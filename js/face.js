// How a recipe and a coffee look in both apps, as far as that needs nothing from the rest of the app: colours, pours, reasons, the drawn bag.

import { html, icon, raw } from './ui.js';
import { shades, clock, seconds, timeline, tempText } from './recipe.js';

export const tint = colour => { const [a, b] = shades(colour); return `--a:${a};--b:${b}`; };
/** A small drawn bag for coffees without a photo. */
export const bagArt = (cls = 'bag-art') => raw(`<svg class="${cls}" viewBox="0 0 42 54" aria-hidden="true"><path d="M6 9.500 9.500 3h23L36 9.500V47a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4Z" fill="rgba(255,255,255,.2)"/><path d="M6 9.500h30M9.500 3h23L36 9.500V47a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V9.500Z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M21 21c5.500 4 5.500 13 0 17-5.500-4-5.500-13 0-17Zm0 0c-2.600 5.600 2.600 11.400 0 17" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>`);

/** "93", or "94–90" where the pours differ. Boiling and room temperature do not count. */
export const heatOf = v => { const t = v.pours.map(p => p.temp).filter(x => x > 20 && x < 98); return !t.length ? '–' : Math.max(...t) === Math.min(...t) ? `${t[0]}` : `${Math.max(...t)}–${Math.min(...t)}`; };

const SHAKE = { before: 'shake first', after: 'shake after', both: 'shake before and after' };
export function pourList(v) {
  const steps = timeline(v);
  return html`<section class="sect card" data-key="pours"><h2>Pour by pour</h2><ol class="pours">${v.pours.map((p, i) => html`<li><span class="when">${clock(steps[i].from)}</span><span class="what"><b>${p.name || (i ? `Pour ${i + 1}` : 'Bloom')}</b>
    <small>${[`at ${tempText(p.temp)}`, p.pattern, p.shake && SHAKE[p.shake], p.pause && `then wait ${p.pause} s`].filter(Boolean).join(', ')}</small></span><span class="much">${p.ml}<small>ml</small></span></li>`)}
    ${v.bypass ? html`<li><span class="when">${clock(seconds(v))}</span><span class="what"><b>Extra water</b><small>straight into the cup, at ${tempText(v.bypass.temp)}</small></span><span class="much">${v.bypass.ml}<small>ml</small></span></li>` : ''}</ol></section>`;
}
/** Where a recipe comes from and why it suits these beans. */
export function reasons(r) {
  const lines = [['Why it fits', r.why], ['What to expect', r.expect], ['Best for', r.best], ['Tip', r.tip]].filter(x => x[1]);
  if (!lines.length && !r.based?.length) return '';
  return html`<section class="sect card" data-key="why"><h2>${r.goal || 'Why this recipe'}</h2>${lines.map(([title, words]) => html`<p class="reason"><b>${title}</b>${words}</p>`)}
    ${r.based?.length ? html`<div class="based"><b>Based on</b>${r.based.map(b => html`<p>${b.url ? html`<a href="${b.url}" target="_blank" rel="noopener noreferrer">${b.who || 'Source'} ${icon('out')}</a>` : html`<b>${b.who}</b>`}${b.what ? html`<span>${b.what}</span>` : ''}</p>`)}</div>` : ''}</section>`;
}

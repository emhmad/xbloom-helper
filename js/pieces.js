// Pieces that several screens share: a recipe's row and card, the arrow into xBloom, a coffee's picture, the drawn bag.

import { html, icon, stars } from './ui.js';
import { plain, clock, seconds } from './recipe.js';
import { data, photos, current, cupsOf, average, called, colourOf, titleOf, verdict, coffeeVerdict, iceOf } from './store.js';
import { freshText } from './stock.js';
import { linkOf, busy } from './open.js';
import { curveOf } from './graph.js';
import { tint, bagArt } from './face.js';

export { tint, bagArt };
/** A recipe wears the colour of its coffee, so that everything about one coffee looks alike. */
export const recipeTint = r => { const c = data.coffees[r.coffee]; return tint(c ? colourOf(c) : r.color); };
export const coffeeTint = c => tint(colourOf(c));

/** The arrow. If xBloom has the recipe it is a plain link, else the first tap adds it. */
export function arrow(r, v = current(r), cls = 'go', inside = icon('out')) {
  const label = `Open ${titleOf(r)} in xBloom`, link = linkOf(v);
  if (busy.has(v.id)) return html`<span class="${cls}" role="status" aria-label="Adding to xBloom"><span class="spin"></span></span>`;
  return link ? html`<a class="${cls}" href="${link}" data-act="went" data-r="${r.id}" data-v="${v.id}" aria-label="${label}">${inside}</a>`
    : html`<button class="${cls}" data-act="add-open" data-r="${r.id}" data-v="${v.id}" aria-label="${label}">${inside}</button>`;
}
const verChip = (r, v = current(r)) => (r.versions.length > 1 ? html`<span class="ver">v${v.n}</span>` : '');
/** What helps to choose and to brew a recipe, in few words: its rating or what is new about it, and the ice that belongs into the glass. */
function standing(r, short = false) {
  const v = current(r), now = average(cupsOf.version(v.id)), tried = average(cupsOf.recipe(r.id)), ice = iceOf(r, v), cold = ice.g && `${ice.about ? '~' : ''}${ice.g} g ice`;
  if (now) return html`${stars(now)}${cold && !short ? html`<span>${cold}</span>` : ''}`;
  if (tried) return html`<span>New · ${cold || (!short && v.change) || 'not tried yet'}</span>`;
  // A small card has room for one or two things.
  return html`<span>${(short && cold ? [cold] : [v.dose && `${plain(v.dose)} g`, v.ratio && `1:${plain(v.ratio)}`, cold || (!short && clock(seconds(v)))]).filter(Boolean).join(' · ')}</span>`;
}
export const row = r => html`<div class="row" data-key="r-${r.id}" style="${recipeTint(r)}">
  <button class="row-main" data-act="recipe" data-id="${r.id}"><span class="mark">${icon(r.style === 'iced' ? 'iced' : 'hot')}</span>
    <span><b>${titleOf(r)}</b><small>${verChip(r)}${standing(r)}</small></span></button>${arrow(r)}</div>`;

export function tile(r) {
  const v = current(r), c = data.coffees[r.coffee], like = verdict(r), named = titleOf(r);
  return html`<article class="tile" data-key="t-${r.id}" style="${recipeTint(r)}"><button class="open-card" data-act="recipe" data-id="${r.id}" aria-label="${named}"></button>${curveOf(v)}
    <div class="badges"><span class="mark">${icon(r.style === 'iced' ? 'iced' : 'hot')}</span>${like > 0 ? html`<span class="heart">${icon('hearted')}</span>` : ''}${verChip(r, v)}</div>
    <div class="words"><h3>${named}</h3><p>${c ? called(c) : r.maker || (r.from === 'xbloom' ? 'xBloom' : r.style === 'iced' ? 'Iced' : 'Hot')}</p><p>${standing(r, true)}</p></div>${arrow(r, v)}</article>`;
}

// ---------------------------------------------------------------- coffees
export const thumb = (c, cls = 'thumb') => { const url = c.photo && photos.url(c.id); return html`<span class="${cls}">${url ? html`<img src="${url}" alt="" draggable="false">` : bagArt()}</span>`; };
export const freshPill = (f, extra = '') => { const words = freshText(f); return words ? html`<span class="fresh ${f.state || 'none'} ${extra}">${words}</span>` : ''; };
export const liking = c => { const v = coffeeVerdict(c); return v > 0 ? html`<span class="like up">${icon('hearted')}</span>` : v < 0 ? html`<span class="like down">${icon('sad')}</span>` : ''; };
/** "about 2 weeks", from days. */
export const span = days => (days == null ? '' : days < 1.5 ? 'a day' : days < 13 ? `${Math.round(days)} days` : days < 60 ? `${Math.round(days / 7)} weeks` : `${Math.round(days / 30)} months`);

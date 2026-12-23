// Taste: what the person likes and what they do not, for recipes, for beans and in general. And every cup, day by day.

import { html, icon, morph, acts, $, dayName, stars, tick } from './ui.js';
import { data, coffees, recipes, cups, cupsOf, average, verdict, coffeeVerdict, called, lastUse, current, titleOf, bestOf, iceOf } from './store.js';
import { DAY, dayOf } from './stock.js';
import { row, coffeeTint, recipeTint, thumb, arrow } from './pieces.js';
import { WORDS, isOff } from './tune.js';
import { profile, finderLink } from './claude.js';
import { plain, sum } from './recipe.js';

let shown = 24;
const page = () => $('#taste');

/** The recipe that tasted best, ready to be brewed again. */
function top() {
  const score = r => average(cupsOf.version(current(r).id)), [r] = recipes().filter(r => verdict(r) >= 0 && score(r) >= 4).sort((a, b) => score(b) - score(a) || cupsOf.recipe(b.id).length - cupsOf.recipe(a.id).length || lastUse(b) - lastUse(a));
  if (!r) return '';
  const v = current(r), c = data.coffees[r.coffee], n = cupsOf.recipe(r.id).length, ice = iceOf(r, v);
  return html`<section class="best shine" data-key="best" style="${recipeTint(r)}"><button class="best-in" data-act="recipe" data-id="${r.id}"><small>Your best cup</small><b>${titleOf(r)}</b><span>${[c && called(c), `${n} ${n === 1 ? 'cup' : 'cups'}`, ice.g && `${ice.g} g ice`].filter(Boolean).join(' · ')}</span>${stars(score(r), 'light')}</button>${arrow(r, v)}</section>`;
}
/** The last seven days as bars. Today is the last one. */
function week(all) {
  const today = dayOf(Date.now()), days = Array.from({ length: 7 }, (_, i) => { const d = new Date(today); d.setDate(d.getDate() - 6 + i); const from = d.getTime(); return { from, n: all.filter(c => dayOf(c.at) === from).length }; });
  const most = Math.max(2, ...days.map(d => d.n)), total = sum(days.map(d => d.n));
  return html`<section class="card stat" data-key="week"><p>This week</p><b class="big-num">${total}<small>${total === 1 ? 'cup' : 'cups'}</small></b>
    <div class="bars" role="img" aria-label="${days.map(d => `${dayName(d.from)}: ${d.n}`).join(', ')}">${days.map((d, i) => html`<span class="${i === 6 ? 'now' : ''}"><i style="--h:${(d.n / most).toFixed(2)}"></i><small>${new Date(d.from).toLocaleDateString('en', { weekday: 'narrow' })}</small></span>`)}</div></section>`;
}
function score(all) {
  const rated = all.filter(c => c.stars).slice(0, 12), mean = average(rated), list = rated.slice().reverse();
  return html`<section class="card stat" data-key="score"><p>Your cups lately</p><b class="big-num">${mean ? plain(mean) : '–'}<small>of 5</small></b>
    ${list.length ? html`<div class="dots-line" role="img" aria-label="${list.map(c => c.stars).join(', ')}">${Array.from({ length: 12 }, (_, i) => list[i - (12 - list.length)]).map(c => html`<span class="${c ? '' : 'no'}"><i style="--h:${c ? ((c.stars - 1) / 4).toFixed(2) : 0}"></i></span>`)}</div>` : html`<p class="fine">Rate a cup, and it shows up here.</p>`}</section>`;
}
/** Thirty days as pills: the more cups, the stronger the colour. */
function month(all) {
  const today = dayOf(Date.now()), n = new Map();
  for (const c of all) { const d = dayOf(c.at); n.set(d, (n.get(d) || 0) + 1); }
  const days = Array.from({ length: 30 }, (_, i) => { const d = new Date(today); d.setDate(d.getDate() - 29 + i); return d.getTime(); }), total = sum(days.map(d => n.get(d) || 0)), on = days.filter(d => n.get(d)).length;
  return html`<section class="card month" data-key="month"><div class="month-top"><p>Last 30 days</p><small>${total} ${total === 1 ? 'cup' : 'cups'} on ${on} ${on === 1 ? 'day' : 'days'}</small></div>
    <div class="pills" role="img" aria-label="${total} cups in 30 days">${days.map(d => html`<i data-n="${Math.min(3, n.get(d) || 0)}"></i>`)}</div></section>`;
}
function likes() {
  const { up, down } = profile(), rated = cups().filter(c => c.stars).length;
  if (!up.length && !down.length) return html`<section class="card quiet-card" data-key="likes"><h2>What you like</h2><p class="fine">${rated < 4 ? 'After a few more ratings this shows which origins, processes and flavours are yours.' : 'No clear pattern yet. It takes two coffees with something in common that you liked, or didn’t.'}</p></section>`;
  const line = (g, way) => html`<li data-key="${g.kind}-${g.key}"><span>${g.name}</span><i class="${way}" style="--w:${way === 'up' ? clamp01((g.score - 3) / 2) : clamp01((3.5 - g.score) / 2.5)}"></i><small>${g.coffees} coffees</small></li>`;
  return html`<section class="card" data-key="likes">${up.length ? html`<h2>You like</h2><ul class="likes">${up.slice(0, 6).map(g => line(g, 'up'))}</ul>` : ''}${down.length ? html`<h2>Not so much</h2><ul class="likes">${down.slice(0, 5).map(g => line(g, 'down'))}</ul>` : ''}
    ${finderLink() ? html`<a class="note-line" data-act="to-claude" href="${finderLink()}" target="_blank" rel="noopener">${icon('spark')}<span>The recipe finder in Claude is told about this whenever you go there from here.</span>${icon('next')}</a>` : ''}</section>`;
}
const clamp01 = v => Math.max(0.08, Math.min(1, v)).toFixed(2);

const beanRow = (c, words) => html`<button class="bean-row" data-key="l-${c.id}" data-act="bean" data-id="${c.id}" style="${coffeeTint(c)}">${thumb(c)}<span><b>${called(c)}</b><small>${words}</small></span>${icon('next')}</button>`;
/** Why something was put away: the words that came up most. */
function because(list) {
  const n = {};
  for (const c of list) for (const t of (c.tastes || []).filter(isOff)) n[t] = (n[t] || 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t]) => WORDS[t].toLowerCase()).join(', ');
}
function lists() {
  const byUse = (a, b) => lastUse(b) - lastUse(a), good = recipes().filter(r => verdict(r) > 0).sort(byUse), bad = recipes().filter(r => verdict(r) < 0).sort(byUse);
  const yes = coffees().filter(c => coffeeVerdict(c) > 0), no = coffees().filter(c => coffeeVerdict(c) < 0);
  const about = c => { const all = cupsOf.coffee(c.id), m = bestOf(c); return [m && `${plain(m)} stars`, all.length && `${all.length} ${all.length === 1 ? 'cup' : 'cups'}`, c.memo].filter(Boolean).join(' · ') || c.roaster || ''; };
  return html`${good.length ? html`<div class="head" data-key="good-head"><h2>Recipes you like</h2><small>${good.length}</small></div><div class="rows on-ground" data-key="good">${good.slice(0, 6).map(row)}</div>` : ''}
    ${yes.length ? html`<div class="head" data-key="yes-head"><h2>Beans you like</h2><small>${yes.length}</small></div><section class="card list-card" data-key="yes">${yes.map(c => beanRow(c, about(c)))}</section>` : ''}
    ${bad.length || no.length ? html`<div class="head" data-key="bad-head"><h2>Not for you</h2><small>${bad.length + no.length}</small></div><section class="card list-card" data-key="bad">${no.map(c => beanRow(c, [because(cupsOf.coffee(c.id)), c.memo].filter(Boolean).join(' · ') || about(c)))}
      ${bad.map(r => { const c = data.coffees[r.coffee]; return html`<button class="bean-row" data-key="n-${r.id}" data-act="recipe" data-id="${r.id}" style="${c ? coffeeTint(c) : ''}"><span class="mark">${icon(r.style === 'iced' ? 'iced' : 'hot')}</span><span><b>${titleOf(r)}</b><small>${[c && called(c), because(cupsOf.recipe(r.id))].filter(Boolean).join(' · ')}</small></span>${icon('next')}</button>`; })}</section>` : ''}`;
}
function days(all) {
  if (!all.length) return '';
  const groups = new Map();
  for (const c of all.slice(0, shown)) { const d = dayOf(c.at); groups.set(d, [...(groups.get(d) || []), c]); }
  return html`<div class="head" data-key="cups-head"><h2>Your cups</h2><small>${all.length}</small></div><section class="card" data-key="cups">${[...groups].map(([d, list]) => html`<div class="day" data-key="${d}"><h3>${dayName(d)}</h3>${list.map(cupRow)}</div>`)}
    ${all.length > shown ? html`<button class="btn grow small" data-act="more-cups">Show more</button>` : ''}</section>`;
}
/** What is kept only here deserves a copy now and then. */
function keep(all) {
  if (all.length < 10 || Date.now() - (data.prefs.saved || 0) < 60 * DAY) return '';
  return html`<button class="note-line boxed plain" data-key="keep" data-act="settings">${icon('save')}<span><b>${data.prefs.saved ? 'Time for a new backup' : 'Save a backup'}</b>All of this is kept on this phone only.</span>${icon('next')}</button>`;
}
const cupRow = c => {
  const r = data.recipes[c.recipe], k = data.coffees[c.coffee], v = r?.versions.find(x => x.id === c.version), said = [c.tastes?.map(t => WORDS[t]).join(', '), c.note].filter(Boolean).join(' · ');
  return html`<button class="cup-line" data-act="cup" data-id="${c.id}" data-key="c-${c.id}"><span class="mark small" style="${k ? coffeeTint(k) : ''}">${icon(r ? (r.style === 'iced' ? 'iced' : 'hot') : 'cup')}</span><span><b>${r ? titleOf(r) : 'Another way'}${r?.versions.length > 1 && v ? html` <span class="ver">v${v.n}</span>` : ''}</b><small>${[k && called(k), said].filter(Boolean).join(' · ')}</small></span>${c.stars ? stars(c.stars) : html`<span class="soft small">${r ? 'Rate it' : `${plain(c.dose)} g`}</span>`}</button>`;
};
acts['more-cups'] = () => { tick(); shown += 40; draw(); };

export function draw() {
  const el = page(), all = cups();
  if (!$('.in', el)) el.innerHTML = String(html`<header class="top"><h1>Taste</h1></header><div class="in"></div>`);
  morph($('.in', el), !all.length && !recipes().some(r => r.verdict) && !coffees().some(c => c.verdict)
    ? html`<section class="card empty" data-key="none"><h2>Nothing tasted yet</h2><p>Open a recipe in xBloom from here and brew it. When you come back, the app asks how it was, and this page starts to know your taste.</p><button class="btn solid" data-act="log">Log a cup</button></section>`
    : html`${top()}${lists()}${likes()}<div class="head" data-key="count-head"><h2>Lately</h2></div><div class="two" data-key="two">${week(all)}${score(all)}</div>${month(all)}${days(all)}${keep(all)}`);
}

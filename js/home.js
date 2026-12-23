// Recipes: the coffees at home side by side, each with its recipes. Below them what has no beans here right now. Search shows everything.

import { html, icon, morph, acts, $, $$, tick, dayName, timeName, shortDate } from './ui.js';
import { data, coffees, recipes, recipesOf, stockOf, cupsOf, called, current, titleOf, verdict, average, lastUse, change, colourOf, trouble } from './store.js';
import { freshness, pace, lasts, fall } from './stock.js';
import { levelLine } from './graph.js';
import { row, tile, recipeTint, coffeeTint, thumb, freshPill, liking, span } from './pieces.js';
import { question, account } from './open.js';
import { session } from './account.js';
import { finderLink } from './claude.js';
import { shades, slipped } from './recipe.js';
import { glide, onFrame, clamp, calm } from './motion.js';

let find = '', kind = 'all', searching = false;
const page = () => $('#recipes');

// ---------------------------------------------------------------- the coffees at home
/** Coffees with beans, the ones in use first. */
export function atHome() {
  return coffees().map(coffee => ({ coffee, stock: stockOf(coffee) })).filter(x => x.stock.here).map(x => {
    const used = Math.max(0, ...recipesOf(x.coffee.id).map(lastUse), cupsOf.coffee(x.coffee.id)[0]?.at || 0);
    return { ...x, rank: (x.stock.open ? 2 : x.stock.next ? 1 : 0) * 1e14 + (used || x.coffee.added || 0) };
  }).sort((a, b) => b.rank - a.rank);
}
/** Good ones first, then the untried, then the rest. What was not for them stays out. */
export function rankedRecipes(coffeeId) {
  const score = r => { const a = average(cupsOf.version(current(r).id)) || average(cupsOf.recipe(r.id)); return (a ? a - 3 : 0) + (verdict(r) > 0 ? 1 : 0); };
  return recipesOf(coffeeId).filter(r => verdict(r) >= 0).map(r => [r, score(r)]).sort(([a, x], [b, y]) => y - x || lastUse(b) - lastUse(a) || a.added - b.added).map(([r]) => r);
}
/** "12 cups, about 10 days" */
export function leftText(coffee, stock) {
  if (stock.grams == null) return stock.home.length ? 'Say how big the bag is, and it counts down by itself' : '';
  if (stock.out) return stock.grams < 5 ? 'Is it empty?' : 'Too little for a cup';
  const days = lasts(stock.grams, pace(cupsOf.coffee(coffee.id)));
  return `${stock.cups} ${stock.cups === 1 ? 'cup' : 'cups'}${days ? `, lasts ${span(days)}` : ''}`;
}
function brewCard({ coffee: c, stock: s }, slim) {
  const own = cupsOf.coffee(c.id), down = !slim && fall(s.open, own, pace(own)), bag = s.open || s.next || s.home[0], list = rankedRecipes(c.id), shown = list.slice(0, list.length > 4 ? 3 : 4), to = finderLink(c);
  return html`<article class="brew shine" data-key="b-${c.id}" data-id="${c.id}" style="${coffeeTint(c)}">
    <button class="brew-top" data-act="bean" data-id="${c.id}" aria-label="${called(c)}, details">
      <span class="brew-who"><span><b class="brew-name">${called(c)}</b><span class="brew-by">${c.roaster || c.origin || ''}</span></span>${thumb(c)}</span>
      ${c.notes?.length && !slim ? html`<span class="brew-notes">${c.notes.slice(0, 3).map(n => html`<span>${n}</span>`)}</span>` : ''}
      <span class="brew-fall ${slim ? 'slim' : ''}">${down ? html`${levelLine(down)}${down.next ? html`<small>empty about ${shortDate(down.to)}</small>` : ''}` : ''}</span>
      <span class="amount"><b>${s.grams == null ? '–' : Math.round(s.grams)}<small>g</small></b>${freshPill(freshness(c, bag))}</span>
      <span class="meter"><i style="--full:${s.grams == null ? 0 : s.full.toFixed(3)}"></i></span>
      <span class="brew-left">${leftText(c, s)}</span></button>
    <div class="rows">${shown.map(row)}
      ${list.length > shown.length ? html`<button class="row more" data-key="all" data-act="bean" data-id="${c.id}">All ${list.length} recipes ${icon('next')}</button>` : ''}
      <a class="row more" data-key="more" data-act="to-claude" href="${to || '#'}" target="_blank" rel="noopener">${icon('spark')} ${list.length ? 'Find more' : 'Find recipes'} with Claude</a></div></article>`;
}

// ---------------------------------------------------------------- how was it?
const starRow = html`<div class="rate-row" data-scrub role="group" aria-label="Your rating">${[1, 2, 3, 4, 5].map(n => html`<button data-n="${n}" aria-label="${n} of 5">${icon('star')}</button>`)}</div>`;
function ask() {
  const q = question();
  if (!q) return '';
  const r = data.recipes[(q.cup || q.maybe).recipe], c = data.coffees[r.coffee], at = (q.cup || q.maybe).at;
  const when = `${titleOf(r)}${c ? ` · ${called(c)}` : ''}`, day = dayName(at), hour = timeName(at);
  const head = (title, text) => html`<div class="ask-top"><span class="mark">${icon(r.style === 'iced' ? 'iced' : 'hot')}</span><div><h2>${title}</h2><p>${text}</p></div></div>`;
  return q.cup ? html`<section class="ask" data-key="ask" data-cup="${q.cup.id}" style="${recipeTint(r)}">${head('How was it?', `${titleOf(r)}, ${day === 'Today' ? hour : day.toLowerCase()}`)}${starRow}
      <div class="ask-foot">${q.cup.sure ? '' : html`<button class="link" data-act="cup-no" data-id="${q.cup.id}">I didn’t brew it</button>`}<button class="link" data-act="cup-later" data-id="${q.cup.id}">Not now</button></div></section>`
    : html`<section class="ask" data-key="ask" style="${recipeTint(r)}">${head('Did you brew it?', when)}<div class="ask-two"><button class="btn" data-act="cup-no">No</button><button class="btn solid" data-act="maybe-yes">Yes, rate it</button></div></section>`;
}

// ---------------------------------------------------------------- the first steps
function firstSteps() {
  if (data.prefs.started) return '';
  const some = coffees().length > 0;
  // Pasting comes first: a password from the keychain would take the place of what was copied in the finder.
  const steps = [
    ['Paste from Claude', 'Beans and recipes, all at once', some, 'paste', 'paste', true, 'Your beans are here'],
    ['Say how big your bags are', 'Then each cup counts down', some && coffees().every(c => stockOf(c).grams != null || !stockOf(c).here), 'sizes', 'weigh', some, 'The bags count down'],
    ['Sign in to xBloom', 'Adds the recipes you have there', Boolean(session), 'sign-in', 'person', true, 'Signed in to xBloom'],
  ];
  const open = steps.filter(s => !s[2]), done = steps.filter(s => s[2]);
  if (!open.length) return '';
  return html`<section class="card steps-card" data-key="steps"><h2>${done.length ? `${open.length === 1 ? 'One step' : 'Two steps'} left` : 'Three steps to start'}</h2>
    ${done.length ? html`<p class="steps-done" data-key="done">${done.map(s => html`<span>${icon('check')}${s[6]}</span>`)}</p>` : ''}
    ${open.map(([title, text, , act, sign, ready]) => html`<button class="step" data-key="${act}" data-act="${act}" ${ready ? '' : 'disabled'}><span>${icon(sign)}</span><span><b>${title}</b><small>${text}</small></span>${ready ? icon('next') : ''}</button>`)}
    ${recipes().length ? html`<button class="link" data-act="steps-away">Hide this</button>` : ''}</section>`;
}
acts['steps-away'] = () => change(d => { d.prefs.started = true; });

const full = () => (trouble.full ? html`<div class="notice" data-key="full" role="alert"><span>This phone has no room left, so changes are not kept. Save a backup and free some space.</span><button class="btn small" data-act="settings">Backup</button></div>` : '');
const notice = () => (account.problem ? html`<div class="notice" data-key="notice" role="status"><span>${account.problem.text}</span><button class="btn small" data-act="${account.problem.kind === 'expired' ? 'sign-in' : 'reload'}">${account.problem.kind === 'expired' ? 'Sign in' : 'Try again'}</button></div>` : '');

function front() {
  const home = atHome(), asking = ask(), here = new Set(home.map(x => x.coffee.id)), rest = recipes().filter(r => !here.has(r.coffee) && verdict(r) >= 0).sort((a, b) => lastUse(b) - lastUse(a) || b.added - a.added);
  return html`${full()}${notice()}${asking}${firstSteps()}
    ${home.length ? html`<div class="reel hscroll ${asking ? 'slim' : ''}" data-key="reel" id="reel">${home.map(x => brewCard(x, Boolean(asking)))}</div>${home.length > 1 ? html`<div class="dots" data-key="dots" aria-hidden="true">${home.map(() => html`<i></i>`)}</div>` : ''}` : ''}
    ${!home.length && coffees().length ? html`<section class="card empty" data-key="none"><h2>No beans at home</h2><p>Add the next bag, or let Claude look for recipes for it.</p><button class="btn solid" data-act="add-bean">Add beans</button></section>` : ''}
    ${rest.length ? html`<div class="head" data-key="rest-head"><h2>${home.length ? 'Without beans here' : 'Your recipes'}</h2>${recipes().length > 6 ? html`<button data-act="find">See all ${recipes().length}</button>` : ''}</div>
      <div class="grid" data-key="rest">${rest.slice(0, 12).map(tile)}</div>${rest.length > 12 ? html`<button class="btn grow" data-act="find" data-key="rest-all">See all ${recipes().length}</button>` : ''}` : ''}
    ${account.loading && !recipes().length ? html`<div class="grid" data-key="wait" aria-label="Loading">${[0, 1, 2, 3].map(() => html`<div class="tile wait"></div>`)}</div>` : ''}`;
}

// ---------------------------------------------------------------- search and everything
const fold = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Whether a text has all the typed words in it, and `loose`, whether it nearly has them. */
const fits = (words, text, loose) => words.every(w => text.includes(w) || (loose && slipped(w, text)));
const KINDS = [['all', 'All'], ['iced', 'Iced', 'iced'], ['hot', 'Hot', 'hot'], ['liked', 'Liked', 'hearted'], ['not', 'Not for me', 'sad']];
const inKind = { all: () => true, iced: r => r.style === 'iced', hot: r => r.style !== 'iced', liked: r => verdict(r) > 0, not: r => verdict(r) < 0 };
function library() {
  const words = fold(find).split(/\s+/).filter(Boolean), kinds = KINDS.filter(([k]) => k === 'all' || recipes().some(inKind[k]));
  if (!kinds.some(([k]) => k === kind)) kind = 'all';
  const about = r => { const c = data.coffees[r.coffee] || {}, v = current(r); return fold([titleOf(r), v.name, c.name, c.roaster, c.origin, c.process, (c.notes || []).join(' '), r.style, `grind ${v.grind}`, `1:${v.ratio}`, `${v.dose} g`].join(' ')); };
  const aboutBeans = c => fold([c.name, c.short, c.roaster, c.origin, c.process, (c.notes || []).join(' ')].join(' '));
  const look = loose => [recipes().filter(r => inKind[kind](r) && fits(words, about(r), loose)), words.length ? coffees().filter(c => fits(words, aboutBeans(c), loose)) : []];
  let [shown, beans] = look(false);
  // One wrong letter is no reason to come back with nothing.
  if (!shown.length && !beans.length) [shown, beans] = look(true);
  shown = shown.sort((a, b) => lastUse(b) - lastUse(a) || b.added - a.added);
  return html`<div class="chips hscroll" data-key="kinds" role="group" aria-label="Show">${kinds.map(([k, label, sign]) => html`<button class="chip" data-act="kind" data-kind="${k}" aria-pressed="${k === kind ? 'true' : 'false'}">${sign ? icon(sign) : ''}${label}</button>`)}</div>
    ${beans.length ? html`<div class="rows plain" data-key="found-beans">${beans.map(c => html`<button class="bean-row" data-act="bean" data-id="${c.id}" data-key="f-${c.id}" style="${coffeeTint(c)}">${thumb(c)}<span><b>${called(c)}</b><small>${[c.roaster, c.origin].filter(Boolean).join(' · ')}</small></span>${liking(c)}${icon('next')}</button>`)}</div>` : ''}
    ${shown.length ? html`<div class="grid" data-key="all">${shown.map(tile)}</div>` : beans.length ? '' : html`<div class="empty" data-key="no-match"><h2>${words.length ? 'No match' : 'Nothing here yet'}</h2><p>${words.length ? 'Try a part of the name, a flavour, or a number such as 1:16.' : 'Recipes show up here once you have some.'}</p></div>`}`;
}
acts.find = () => { searching = true; draw(); page().scrollTo(0, 0); const q = $('#q'); q.focus({ preventScroll: true }); };
acts['find-off'] = () => { searching = false; find = ''; kind = 'all'; const q = $('#q'); q.value = ''; q.blur(); draw(); page().scrollTo(0, 0); };
acts.kind = el => { tick(); kind = el.dataset.kind; glide($('#recipes .in'), '.tile', draw); };
addEventListener('input', e => { if (e.target.id === 'q') { find = e.target.value; glide($('#recipes .in'), '.tile', draw); } });
addEventListener('keydown', e => { if (e.target.id === 'q' && (e.key === 'Enter' || e.key === 'Escape')) { e.target.blur(); if (e.key === 'Escape') acts['find-off'](); } });

// ---------------------------------------------------------------- drawing it
export function draw() {
  const el = page();
  if (!$('.in', el)) {
    el.innerHTML = String(html`<header class="top"><h1>Recipes</h1>
      <label class="find">${icon('search')}<input id="q" type="search" placeholder="Search recipes and beans" aria-label="Search recipes and beans" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></label>
      <button class="round finder" data-act="find" aria-label="Search">${icon('search')}</button><button class="round closer" data-act="find-off" aria-label="Close search">${icon('close')}</button>
      <button class="round gear" data-act="settings" aria-label="Settings">${icon('gear')}</button></header><div class="in"></div>`);
  }
  el.classList.toggle('searching', searching);
  morph($('.in', el), searching ? library() : front());
  watchReel();
}

// ---------------------------------------------------------------- the reel: dots, and the glow behind the page
let reel = null, at = -1;
const settle = onFrame(() => {
  if (!reel?.isConnected) return;
  const cards = $$('.brew', reel), step = cards[1] ? cards[1].offsetLeft - cards[0].offsetLeft : 1, n = clamp(Math.round(reel.scrollLeft / step), 0, cards.length - 1);
  if (n === at || !cards.length) return;
  at = n;
  $$('.dots i', page()).forEach((d, i) => d.classList.toggle('on', i === n));
  glow(cards[n].dataset.id);
});
function watchReel() {
  const now = $('#reel');
  if (now !== reel) { reel = now; reel?.addEventListener('scroll', settle, { passive: true }); }
  at = -1; settle();
  if (!reel) glow(null);
}
let glowing = '';
/** The colour of the coffee in front shines behind the page. */
function glow(id) {
  const c = data.coffees[id], [a, b] = c ? shades(colourOf(c)) : ['#c9ccd6', '#c9ccd6'], key = a + b;
  if (key === glowing) return;
  glowing = key;
  const [x, y] = $$('.glow i'), next = x.classList.contains('on') ? y : x;
  next.style.setProperty('--a', a); next.style.setProperty('--b', b);
  next.classList.add('on'); (next === x ? y : x).classList.remove('on');
}
/** Back to the start: no search, and scrolled to the top. */
export function toFront() { if (searching) acts['find-off'](); page().scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); }
/** Brings one coffee to the front of the reel. */
export function showCoffee(id) {
  const card = $$('.brew', page()).find(el => el.dataset.id === id);
  toFront();
  card?.parentElement.scrollTo({ left: card.offsetLeft - (card.parentElement.clientWidth - card.offsetWidth) / 2, behavior: 'smooth' });
}

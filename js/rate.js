// How was it? Stars under the finger, a word on what was off, and what the next version should change. All in one small sheet.

import { html, icon, sheet, sheetOf, toast, acts, go, $, $$, tick, timeName } from './ui.js';
import { data, change, cupsOf, current, addCup, editCup, addVersion, titleOf, called, average, verdict, iceOf } from './store.js';
import { OFF, GOOD, WORDS, STARS, next, isOff } from './tune.js';
import { plain } from './recipe.js';
import { recipeTint } from './pieces.js';
import { age, pouring, windowOf } from './stock.js';
import { helpLink } from './claude.js';
import { viewing, putAway, forget } from './detail.js';
import { move, pop, rise, calm } from './motion.js';

let state = null;
const parts = () => { const r = data.recipes[state.recipe]; return { r, v: r?.versions.find(v => v.id === state.version) || (r && current(r)) }; };

/** A cup of this recipe that was counted when it was opened in xBloom, and that nobody has rated yet. */
export const waiting = c => !c.stars && Boolean(data.recipes[c.recipe]) && Date.now() - c.at < 20 * 36e5;
/** Rates a cup: one that was counted already (`cup`), or one of a recipe. That is the one that waits for it, else a new one. `extra`: a new one in any case. */
go.rate = ({ cup = null, recipe, version, stars = 0, extra = false }, from) => {
  if (sheetOf('rate')) return;
  const id = cup || (extra ? null : cupsOf.recipe(recipe).find(x => waiting(x) && (!version || x.version === version))?.id) || null, c = id && data.cups[id];
  if (cup && !c) return;
  state = { cup: id, recipe: c?.recipe || recipe, version: c?.version || version, stars: stars || c?.stars || 0, tastes: (c?.tastes || []).slice(), note: c?.note || '', pick: 0, away: false, full: 0 };
  const { r, v } = parts();
  if (!r) return;
  state.version = v.id;
  // The recipe may go while this is open, when the account's list arrives.
  const there = draw => () => (data.recipes[state?.recipe] ? draw() : '');
  const s = sheet({ id: 'rate', kind: 'card', label: 'Rate this cup', from, style: recipeTint(r), head: there(head), body: there(body), foot: there(foot), onDraw: self => { if (!data.recipes[state?.recipe]) self.close('down'); }, onClose: () => { state = null; } });
  const row = $('.star-scrub', s.panel), name = $('.rate-word', s.panel);
  // While the finger is on the stars only they change. What follows from them comes in once it is lifted.
  scrub(row, () => state?.stars || 0, n => {
    const was = state.stars;
    state.stars = n; state.pick = 0;
    if ((was === 5) !== (n === 5)) state.tastes = [];
    [...row.children].forEach((star, i) => star.classList.toggle('on', i < n));
    name.textContent = STARS[n];
    move(name, { y: n > was ? 16 : -16, o: 0 }, {}, 'snappy', { fade: 0.4 });
    if (n === 5) burst(s.panel);
  }, () => {
    if (!state) return;
    const first = !$('.rate-more', s.panel);
    s.draw();
    if (first) rise($$('.rate-more > *', s.panel), { y: 18, step: 30 });
  });
};

/** The version that was made from this cup, as long as nobody has brewed it. When the rating is corrected, it is made anew or goes away. */
const answer = () => (state.cup && parts().r.versions.find(x => x.made === state.cup && !cupsOf.version(x.id).length)) || null;
const whole = (r, x) => ({ ...x, style: r.style, ice: iceOf(r, x).g });
/** The versions before this one, with what was said about them. */
function trail(r, v) {
  return r.versions.slice(0, r.versions.indexOf(v)).map(x => { const c = cupsOf.version(x.id).find(y => y.stars); return c && { version: whole(r, x), stars: c.stars, tastes: c.tastes || [] }; }).filter(Boolean);
}
function advice() {
  const { r, v } = parts();
  if (!state.stars || (v !== current(r) && v !== r.versions.at(-1) && !answer())) return null;
  const c = data.coffees[r.coffee], bag = pouring(c);
  return next(whole(r, v), state, trail(r, v), { age: bag ? age(bag) : null, old: c ? windowOf(c).to : null });
}

const head = () => { const { r } = parts(), c = data.coffees[r.coffee], counted = state.cup && data.cups[state.cup]; return html`<span class="title"><small>${[titleOf(r), c && called(c), counted && Date.now() - counted.at < 20 * 36e5 && timeName(counted.at)].filter(Boolean).join(' · ')}</small></span><button class="round plain" data-act="close-sheet" aria-label="Close">${icon('close')}</button>`; };
function body() {
  const { stars, tastes } = state, words = stars === 5 ? GOOD : OFF, ask = stars === 5 ? 'What did you love?' : stars === 4 ? 'Anything that could be better?' : 'What was off?';
  return html`<p class="rate-word" data-key="word">${STARS[stars] || 'How was it?'}</p>
    <div class="star-scrub" data-scrub data-key="stars" role="slider" tabindex="0" aria-label="Rating" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${stars}" aria-valuetext="${STARS[stars] || 'Not rated'}">${[1, 2, 3, 4, 5].map(n => html`<i class="${n <= stars ? 'on' : ''}">${icon('star')}</i>`)}</div>
    ${stars ? html`<div class="rate-more" data-key="more"><h3>${state.full ? 'Two words at most' : ask}</h3>
      <div class="chips wrap" role="group">${Object.entries(words).map(([k, name]) => html`<button class="chip" data-key="${k}" data-act="taste-word" data-k="${k}" aria-pressed="${tastes.includes(k) ? 'true' : 'false'}">${name}</button>`)}</div>
      ${card()}
      ${stars <= 2 ? html`<button class="switch-row" data-act="put-away" role="switch" aria-checked="${state.away ? 'true' : 'false'}"><span><b>Not for me</b><small>Puts this recipe out of the way</small></span><i></i></button>` : ''}
      <label class="note-field" data-key="note"><textarea rows="1" maxlength="300" placeholder="Add a note" aria-label="Note" data-note>${state.note}</textarea></label></div>` : ''}`;
}
/** What the next cup should change. The card is there from the first star on, so that nothing jumps when a word is picked. */
function card() {
  const { r, v } = parts(), { stars } = state, a = advice(), best = a?.list?.[state.pick % (a.list.length || 1)], old = answer(), link = helpLink(r, whole(r, v), state);
  const claude = link ? html`<a class="link" data-act="rate-ask" href="${link}" target="_blank" rel="noopener">${icon('spark')}Ask Claude instead</a>` : '';
  const calm = (title, text, more = '') => html`<div class="advice calm" data-key="advice"><span class="advice-top">${icon('tune')}Next cup</span><b>${title}</b><p>${text}</p>${more}</div>`;
  if (!a) return calm(`v${current(r).n}, which is in use by now`, `This rating still counts for v${v.n}.`);
  if (best) return html`<div class="advice" data-key="advice"><span class="advice-top">${icon('tune')}Next cup${a.list.length > 1 ? html`<button data-act="other-idea">Another idea</button>` : ''}</span><b data-key="a${state.pick}">${best.change}</b><p>${best.why}</p>${a.hint ? html`<p class="hint">${a.hint}</p>` : ''}${claude}</div>`;
  if (a.ask) return calm('Pick a word', 'Then I change one thing, so that the next cup comes out better.', claude);
  if (!a.done) return calm('That was the last idea', a.hint, claude);
  if (stars === 5) return calm('Keep it exactly like this', old ? `v${old.n} goes away again, because there is nothing left to fix.` : 'It goes to the recipes you like.');
  return old ? calm(`Back to v${v.n}`, `v${old.n} goes away again, because there is nothing left to fix.`) : calm('Nothing to change', 'Pick a word if something could be better, and the next version takes care of it.');
}
function foot() {
  if (!state.stars) return null;
  const { r } = parts(), a = advice(), old = answer(), best = a?.list?.[state.pick % (a.list.length || 1)], n = old?.n || Math.max(...r.versions.map(v => v.n)) + 1;
  return best && !state.away && best.change !== old?.change ? html`<button class="btn" data-act="rate-save">Only save</button><button class="btn solid grow" data-act="rate-improve">Save and make v${n}</button>`
    : html`<button class="btn solid grow" data-act="rate-save">Save</button>`;
}
const redraw = () => sheetOf('rate')?.draw();

// ---------------------------------------------------------------- the stars
/** A finger that runs along the stars fills them one by one. A tap does the same. */
function scrub(row, get, set, done = () => {}) {
  const at = e => { const b = row.getBoundingClientRect(); return Math.max(1, Math.min(5, Math.ceil((e.clientX - b.left) / b.width * 5))); };
  let on = false;
  const take = e => { const n = at(e); if (n === get()) return; tick(); set(n); const star = row.children[n - 1]; if (star) pop($('.i', star) || star, 0.55, 'bouncy'); };
  row.addEventListener('pointerdown', e => { on = true; try { row.setPointerCapture(e.pointerId); } catch { /* gone */ } take(e); });
  row.addEventListener('pointermove', e => { if (on) take(e); });
  for (const end of ['pointerup', 'pointercancel']) row.addEventListener(end, () => { if (on) { on = false; setTimeout(done, 40); } });
  row.addEventListener('keydown', e => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (by) { e.preventDefault(); const n = Math.max(1, Math.min(5, get() + by)); if (n !== get()) { set(n); done(); } }
  });
}
/** Five stars deserve a little more. */
function burst(panel) {
  if (calm()) return;
  const last = $$('.star-scrub i', panel).at(-1), host = $('.star-scrub', panel), x = last.offsetLeft + last.offsetWidth / 2, y = last.offsetHeight / 2;
  for (let i = 0; i < 12; i++) {
    const dot = document.createElement('span'), turn = i / 12 * Math.PI * 2, far = 46 + (i % 3) * 16;
    dot.className = 'spark'; dot.style.left = `${x}px`; dot.style.top = `${y}px`;
    host.append(dot);
    dot.animate([{ transform: 'translate3d(0,0,0) scale(.2)', opacity: 1 }, { transform: `translate3d(${Math.cos(turn) * far}px, ${Math.sin(turn) * far}px, 0) scale(1)`, opacity: 1, offset: 0.55 }, { transform: `translate3d(${Math.cos(turn) * far * 1.2}px, ${Math.sin(turn) * far * 1.2 + 14}px, 0) scale(0)`, opacity: 0 }], { duration: 720, easing: 'cubic-bezier(.15,.8,.3,1)', fill: 'both' }).finished.then(() => dot.remove(), () => dot.remove());
  }
}
// On the start page, the row of stars opens this sheet with the stars already given.
addEventListener('pointerdown', e => {
  const row = e.target.closest?.('.ask .rate-row');
  if (!row) return;
  const cup = row.closest('.ask').dataset.cup, stars = $$('button', row);
  let n = 0;
  const take = ev => { const b = row.getBoundingClientRect(), k = Math.max(1, Math.min(5, Math.ceil((ev.clientX - b.left) / b.width * 5))); if (k !== n) { n = k; tick(); stars.forEach((s, i) => s.classList.toggle('on', i < k)); pop($('.i', stars[k - 1]), 0.6); } };
  try { row.setPointerCapture(e.pointerId); } catch { /* gone */ }
  take(e);
  const off = ev => { row.removeEventListener('pointermove', take); row.removeEventListener('pointerup', off); row.removeEventListener('pointercancel', off); if (ev.type === 'pointerup') setTimeout(() => { go.rate({ cup, stars: n }); stars.forEach(s => s.classList.remove('on')); }, 160); else stars.forEach(s => s.classList.remove('on')); };
  row.addEventListener('pointermove', take); row.addEventListener('pointerup', off); row.addEventListener('pointercancel', off);
});
addEventListener('keydown', e => { const b = e.target.closest?.('.ask .rate-row button'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go.rate({ cup: b.closest('.ask').dataset.cup, stars: Number(b.dataset.n) }); } });

// ---------------------------------------------------------------- choosing and saving
acts['taste-word'] = el => {
  const k = el.dataset.k, at = state.tastes.indexOf(k);
  tick();
  if (at < 0 && state.tastes.length > 1) {
    // Two complaints can be answered with one change. More would be guessing.
    clearTimeout(state.full); state.full = setTimeout(() => { if (state) { state.full = 0; redraw(); } }, 1800);
    redraw(); move($('.rate-more h3', sheetOf('rate').panel), { x: 14 }, {}, 'bouncy');
    return;
  }
  if (at >= 0) state.tastes.splice(at, 1); else state.tastes.push(k);
  state.pick = 0; redraw();
};
acts['other-idea'] = () => { state.pick++; tick(); redraw(); const b = $('.advice b', sheetOf('rate').panel); move(b, { x: 24, o: 0 }, {}, 'snappy'); };
acts['put-away'] = () => { state.away = !state.away; tick(); redraw(); };
addEventListener('input', e => { if (state && 'note' in (e.target.dataset || {})) { state.note = e.target.value; e.target.style.height = 'auto'; e.target.style.height = `${e.target.scrollHeight}px`; } });

function save() {
  const { stars, tastes, note } = state, fields = { stars, tastes: tastes.filter(t => (stars === 5 ? !isOff(t) : isOff(t))), note: note.trim(), sure: true, skip: false };
  const id = state.cup || addCup({ recipe: state.recipe, version: state.version, ...fields });
  if (state.cup) editCup(id, fields);
  // A new rating says something new, so the stars decide again whether it is liked.
  const r = data.recipes[state.recipe], c = data.coffees[r?.coffee];
  if (r?.neutral || c?.neutral) change(d => { d.recipes[r.id].neutral = false; if (c) d.coffees[c.id].neutral = false; });
  return id;
}
/** Shows another version of a recipe that is open behind the rating. */
const showVersion = (recipe, version) => { if (viewing.has(recipe)) { viewing.set(recipe, version); sheetOf(`recipe-${recipe}`)?.draw(); } };
const dropAnswer = (recipe, old) => change(d => { const r = d.recipes[recipe]; if (!r.versions.some(x => x.id !== old.id && x.xbId === old.xbId)) forget(d, [old]); r.versions = r.versions.filter(x => x.id !== old.id); if (r.pick === old.id) r.pick = null; });
/** What a rating changed, in a few words. */
function news(r, v, stars, was) {
  const now = current(r), before = r.versions.slice(0, r.versions.indexOf(v)).reverse().find(x => average(cupsOf.version(x.id))), old = before && average(cupsOf.version(before.id));
  if (now !== was) return `Saved. v${now.n} was better, so it is in use again`;
  if (before && average(cupsOf.version(v.id)) > old + 0.01) return `v${v.n} beats v${before.n}: ${plain(stars)} stars, was ${plain(old)}`;
  return stars === 5 ? 'Saved, and it’s one of your favourites' : 'Saved';
}
acts['rate-save'] = () => {
  const { recipe, away, stars, version } = state, { r, v } = parts(), a = advice(), old = answer(), was = current(r), bad = verdict(r) < 0;
  sheetOf('rate').still = true;
  save();
  // The sheet goes first: a message stands above the buttons of whatever is behind it.
  sheetOf('rate').close('down');
  if (away) putAway(recipe);
  else if (old && a?.done) {
    const undo = dropAnswer(recipe, old);
    showVersion(recipe, version);
    toast(`Back to v${v.n}. v${old.n} is removed`, { icon: 'check', action: 'Undo', run: undo });
  } else if (!bad && verdict(r) < 0) toast('Saved. It is under “Not for me” now', { action: 'Keep it', run: () => change(d => { d.recipes[recipe].neutral = true; }) });
  else toast(news(r, v, stars, was), { icon: stars === 5 ? 'hearted' : 'check', time: 4000 });
};
acts['rate-improve'] = () => {
  const a = advice(), best = a.list[state.pick % a.list.length], { recipe, version, stars, tastes } = state, old = answer();
  sheetOf('rate').still = true;
  const cup = save(), back = old && dropAnswer(recipe, old);
  const said = tastes.filter(isOff).map(t => WORDS[t].toLowerCase()).join(' and '), { id, undo } = addVersion(recipe, best.set, { from: version, what: best.change, because: `the last cup was ${stars >= 4 ? 'a little ' : ''}${said}`, same: Boolean(best.same), cup });
  const v = data.recipes[recipe].versions.find(x => x.id === id);
  sheetOf('rate').close('down');
  showVersion(recipe, id);
  toast(`v${v.n} is ready: ${best.change[0].toLowerCase()}${best.change.slice(1)}`, { icon: 'check', action: 'Undo', run: () => { undo(); back?.(); showVersion(recipe, version); } });
};
// Off to Claude with it. The rating itself stays here.
acts['rate-ask'] = el => {
  sheetOf('rate').still = true;
  save();
  acts['ask-claude'](el);
  sheetOf('rate').close('down');
  toast('Your rating is saved', { icon: 'check' });
};
acts['maybe-yes'] = () => { const o = data.opening; if (!o) return; const id = addCup({ at: o.at, recipe: o.recipe, version: o.version, sure: true }); change(d => { d.opening = null; }); go.rate({ cup: id }); };

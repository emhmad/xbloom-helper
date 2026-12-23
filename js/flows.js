// The smaller ways through the app: bringing things over from Claude, adding beans and bags, signing in, settings, backups.

import { html, icon, sheet, sheetOf, toast, acts, go, $, $$, tick, segments, closeAll, shortDate, timeName, dayName } from './ui.js';
import { data, change, setPrefs, coffees, recipes, cups, takeIn, replaceAll, withoutAccount, photos, newId, called, titleOf, stockOf, verdict, colourOf, ownColour } from './store.js';
import { waiting } from './rate.js';
import { unsized } from './shelf.js';
import { session, forgetAccount, canBeAdded, onHomeScreen } from './account.js';
import { signInForm, entered } from './enter.js';
import { refresh, takeBrews, account } from './open.js';
import { read } from './packet.js';
import { newBag, setState, isoDay, DAY, stock } from './stock.js';
import { coffeeTint, recipeTint, thumb } from './pieces.js';
import { text, plain, ROASTS, DOSE, findShareLink } from './recipe.js';
import { finder, finderLink } from './claude.js';
import { atHome, rankedRecipes, showCoffee } from './home.js';
import { steps } from './hop.js';
import { rise } from './motion.js';

const title = words => html`<span class="title">${words}</span><button class="round plain" data-act="close-sheet" aria-label="Close">${icon('close')}</button>`;

// ---------------------------------------------------------------- signing in
go.signIn = ({ why = 'Your recipes show up here, and new ones are added to your account when you open them.', then = null } = {}) => {
  if (sheetOf('sign-in')) return;
  entered.run = async () => {
    entered.run = () => {};
    await sheetOf('sign-in')?.close('down');
    toast('Signed in to xBloom', { icon: 'check' });
    account.problem = null; account.checked = 0;
    const busy = refresh(true);
    then ? then() : await busy;
  };
  sheet({ id: 'sign-in', kind: 'card', label: 'Sign in to xBloom', head: () => title('Sign in to xBloom'), body: () => html`<p class="fine" data-key="why">${why}</p><div data-key="form" data-keep="1">${signInForm()}</div>` });
};
acts['sign-in'] = () => go.signIn();

// ---------------------------------------------------------------- to Claude, and back with a packet
acts['to-claude'] = (el, e) => { if (finder()) return asked(); e.preventDefault(); go.finder(); };
/** Remembers that somebody went to the finder, so that the way back starts with one tap on "Paste". */
const asked = go.asked = () => change(d => { d.asked = Date.now(); }, { quiet: true });
export function returned() {
  const since = Date.now() - (data.asked || 0);
  if (since < 15000 || since > 36e5) return;
  change(d => { d.asked = 0; }, { quiet: true });
  toast('Did Claude find something?', { icon: 'spark', action: 'Paste', run: () => acts['paste-now'](), time: 14000 });
}
/** What to do while the app does not know where the finder is. */
go.finder = () => sheet({ id: 'finder', kind: 'card', label: 'The recipe finder', head: () => title('First, meet the finder'), body: () => html`<p class="fine">Your recipe finder lives in Claude. It reads a photo of the bag, looks up the beans and makes recipes for them. Open it there and tap <b>Send to Recipes</b>, then paste here. From then on this button takes you straight to it.</p>`, foot: () => html`<button class="btn solid grow" data-act="paste">Paste from Claude</button>` });
go.paste = (problem = '', hint = '') => {
  sheetOf('finder')?.close('down');
  if (sheetOf('paste')) return sheetOf('paste').wrong(problem, hint);
  const s = sheet({
    id: 'paste', kind: 'card', label: 'Paste from Claude', head: () => title('Bring it from Claude'),
    body: () => html`<ol class="how"><li><b>1</b><p>In the recipe finder in Claude, tap <b>Send to Recipes</b>.</p></li><li><b>2</b><p>Come back here and paste. Beans, recipes and reasons arrive together.</p></li></ol>
      <textarea class="paste-field" rows="2" placeholder="Or hold here and choose Paste" aria-label="Paste here" data-paste autocomplete="off" autocorrect="off" spellcheck="false"></textarea>${hint ? html`<p class="fine" data-key="hint" role="status">${hint}</p>` : ''}<p class="bad" data-key="bad" role="alert">${problem}</p>`,
    foot: () => html`<button class="btn solid grow" data-act="paste-now">${icon('paste')}Paste</button>`,
  });
  s.wrong = (words, more) => { problem = words; hint = more; s.draw(); };
};
// One tap is enough where the phone allows it. Everything else ends in the sheet that says what to do.
acts.paste = () => acts['paste-now']();
acts['paste-now'] = async () => {
  let words = '';
  try { words = await navigator.clipboard.readText(); } catch { return go.paste('', 'Hold the field above for a moment and choose Paste.'); }
  take(words);
};
addEventListener('paste', e => { if (e.target.dataset && 'paste' in e.target.dataset) { e.preventDefault(); take(e.clipboardData.getData('text')); } });
async function take(words) {
  const packet = await read(words);
  if (!packet) {
    if (findShareLink(words)) return go.paste('That is a link to an xBloom recipe. Open it in xBloom and save it there, then it shows up here by itself.');
    if (/XB1[zp]\./.test(words)) return go.paste('Part of it got lost on the way. Copy it again in the finder and paste once more.');
    return go.paste(words.trim() ? 'This is not from the recipe finder. Tap “Send to Recipes” there and try again.' : 'There is nothing to paste yet. Tap “Send to Recipes” in the finder first.');
  }
  const got = await takeIn(packet), n = got.recipes.length, c = got.coffees.length, b = got.bags;
  await closeAll();
  tick();
  if (!n && !c && !b && !got.cups) return toast(got.had ? 'You have all of this already' : 'There was nothing new in it', { icon: 'check' });
  const what = [c && `${c} ${c === 1 ? 'coffee' : 'coffees'}`, b && (b === 1 ? 'a new bag' : `${b} new bags`), n && `${n} ${n === 1 ? 'recipe' : 'recipes'}`, got.cups && `${got.cups} rated ${got.cups === 1 ? 'cup' : 'cups'}`].filter(Boolean).join(', ').replace(/, ([^,]+)$/, ' and $1');
  const one = n === 1 && !c && !b ? data.recipes[got.recipes[0]] : null;
  toast(one?.versions.length > 1 ? `${titleOf(one)} is now v${one.versions.at(-1).n}` : `${what[0].toUpperCase()}${what.slice(1)} arrived`, { icon: 'check', time: 4200, high: Boolean((c || b) && unsized().length) });
  go.page(0);
  // A single recipe is shown right away, an improved one with its new version in front.
  if (one) setTimeout(() => go.recipe(one.id), 380);
  // Of several new coffees the one that stands in front.
  if (c || got.again) showCoffee(atHome().map(x => x.coffee.id).find(id => got.coffees.includes(id)) || got.coffees[0] || got.again);
  rise($$('#recipes .brew, #recipes .tile'), { y: 40, step: 60 });
  // The one thing that Claude cannot see on most bags is how much is still in them. Asked when new beans arrive, not with every recipe.
  if ((c || b) && unsized().length) setTimeout(() => acts.sizes(), 900);
}

// ---------------------------------------------------------------- a bag
const SIZES = [100, 125, 200, 250, 340, 500, 1000];
let bag = null;
/** Asks what the count needs: how big the bag is, how full, and when it was roasted. `row`: [which one, of how many], then the next bag without a size follows. */
go.bag = (coffeeId, bagId, { row = null } = {}) => {
  const c = data.coffees[coffeeId], b = c?.bags.find(x => x.id === bagId), now = b && stock(c, cups().filter(x => x.coffee === coffeeId)).bags.find(x => x.id === bagId), last = c?.bags.at(-1);
  if (!c) return;
  bag = {
    coffee: coffeeId, id: b?.id || null, row, size: b?.size || (b ? null : last?.size) || null, full: b?.size && now?.left != null && b.state !== 'done' ? Math.min(1, now.left / b.size) : 1, moved: false,
    used: b?.size && now?.left != null && b.state !== 'done' ? Math.max(0, b.size - now.left) : 0,
    roast: b?.roast || '', price: b?.price ?? (b ? null : last?.price) ?? null, cur: b?.cur || last?.cur || coffees().flatMap(x => x.bags || []).findLast(x => x.cur)?.cur || 'AED', state: b?.state || (stockOf(c).here ? 'sealed' : 'open'), own: false,
  };
  sheetOf('bag')?.close('down');
  const s = sheet({ id: 'bag', kind: 'card', label: 'The bag', style: coffeeTint(c), head: () => html`<span class="title"><small>${row?.[1] > 1 ? `Bag ${row[0]} of ${row[1]}` : bag.id ? 'This bag' : 'A new bag'}</small>${called(c)}</span><button class="round plain" data-act="close-sheet" aria-label="Close">${icon('close')}</button>`, body: bagBody, foot: () => html`${bag.id && !row ? html`<button class="btn" data-act="bag-drop" aria-label="Delete this bag">${icon('trash')}</button>` : ''}<button class="btn solid grow" data-act="bag-save" ${bag.size ? '' : 'disabled'}>${bag.size ? 'Save' : 'Choose a size'}</button>`, onClose: () => { bag = null; }, onDraw: fullness });
  s.panel.addEventListener('input', e => {
    const n = Number(String(e.target.value).replace(',', '.'));
    if (e.target.name === 'size') { resize(n >= 10 && n <= 5000 ? Math.round(n) : null); s.draw(); }
    if (e.target.name === 'roast') { bag.roast = e.target.value; s.draw(); }
    if (e.target.name === 'price') bag.price = n > 0 ? n : null;
    if (e.target.name === 'cur') bag.cur = text(e.target.value, 6);
  });
};
function bagBody() {
  const g = bag.size ? Math.round(bag.full * bag.size) : 0, custom = bag.own || (bag.size && !SIZES.includes(bag.size)), today = Date.now();
  return html`<h3 class="ask-line">How big is it?</h3><div class="chips hscroll sizes" data-key="sizes">${SIZES.map(n => html`<button class="chip" data-act="bag-size" data-g="${n}" aria-pressed="${!custom && bag.size === n ? 'true' : 'false'}">${n === 1000 ? '1 kg' : `${n} g`}</button>`)}<button class="chip" data-act="bag-own" aria-pressed="${custom ? 'true' : 'false'}">Other</button></div>
    ${custom ? html`<label class="field" data-key="own"><span>Grams</span><input name="size" inputmode="numeric" type="text" value="${bag.size || ''}" placeholder="180"></label>` : ''}
    ${bag.size && bag.state !== 'done' ? html`<h3 class="ask-line" data-key="full-ask">How much is left?<b data-live="left">${g} g</b></h3><div class="fill-bar" data-scrub data-key="fill" role="slider" tabindex="0" aria-label="Grams left" aria-valuemin="0" aria-valuemax="${bag.size}" aria-valuenow="${g}"><i style="--full:${bag.full.toFixed(3)}"></i><span></span></div>` : ''}
    <h3 class="ask-line" data-key="state-ask">It is</h3><div data-key="state">${segments('bag-kind', [['open', 'Open'], ['sealed', 'Sealed'], ['frozen', 'Frozen']], bag.state, 'The bag is')}</div>
    <div class="two-fields" data-key="more"><label class="field"><span>Roasted on</span><input name="roast" type="date" max="${isoDay(today)}" min="${isoDay(today - 500 * DAY)}" value="${bag.roast}"></label><label class="field"><span>Price</span><span class="joined"><input name="price" inputmode="decimal" type="text" value="${bag.price ?? ''}" placeholder="–"><input name="cur" type="text" value="${bag.cur}" placeholder="AED" maxlength="6" aria-label="Currency"></span></label></div>`;
}
/** The bar that says how full the bag is, under the finger. */
function fullness(self) {
  const bar = $('.fill-bar', self.panel);
  if (!bar || bar.ready) return;
  bar.ready = true;
  let on = false;
  const set = full => { const g = Math.round(full * bag.size / 5) * 5; if (g === Math.round(bag.full * bag.size)) return; bag.full = Math.min(1, g / bag.size); bag.moved = true; tick(); $('i', bar).style.setProperty('--full', String(bag.full)); $('[data-live="left"]', self.panel).textContent = `${Math.round(bag.full * bag.size)} g`; bar.setAttribute('aria-valuenow', Math.round(bag.full * bag.size)); };
  const at = e => { const b = bar.getBoundingClientRect(); set(Math.max(0, Math.min(1, (e.clientX - b.left - 26) / (b.width - 52)))); };
  bar.addEventListener('pointerdown', e => { on = true; bar.classList.add('held'); try { bar.setPointerCapture(e.pointerId); } catch { /* gone */ } at(e); });
  bar.addEventListener('pointermove', e => { if (on) at(e); });
  for (const end of ['pointerup', 'pointercancel']) bar.addEventListener(end, () => { on = false; bar.classList.remove('held'); });
  bar.addEventListener('keydown', e => { const by = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]; if (by) { e.preventDefault(); set(Math.max(0, Math.min(1, bag.full + by / bag.size))); } });
}
const redrawBag = () => sheetOf('bag')?.draw();
/** Another size: what was brewed from the bag stays brewed. */
const resize = g => { bag.size = g; if (g && !bag.moved) bag.full = Math.max(0, (g - bag.used) / g); };
acts['bag-size'] = el => { tick(); resize(Number(el.dataset.g)); bag.own = false; redrawBag(); };
acts['bag-own'] = () => { tick(); bag.own = true; bag.size = null; redrawBag(); $('.layer.card input[name="size"]')?.focus(); };
acts['bag-kind'] = el => { tick(); bag.state = el.dataset.v; redrawBag(); };
acts['bag-save'] = () => {
  const { coffee, id, row, size, moved, roast, price, cur, state } = bag, g = Math.round(bag.full * size);
  change(d => {
    const c = d.coffees[coffee], was = c.bags.find(b => b.id === id), at = Date.now(), full = g >= size * 0.97;
    // A new bag means that it was bought: it leaves the shopping list, and may come back to it once it is nearly empty.
    // Something is missing from it already? Then it was not opened today, and nobody knows when.
    if (!was) { c.bags.push(newBag(newId(), { size, price, cur, roast, state, g, opened: full ? at : null })); c.wish = c.noWish = false; return; }
    let b = { ...was, size, price, cur, roast };
    if (was.state !== state) b = setState(b, state);
    else if (state === 'open' && !was.level && !was.opened && full) b.opened = at;
    if (moved || !was.level || was.size !== size) b.level = { g, at };
    c.bags = c.bags.map(x => (x.id === id ? b : x));
  });
  tick();
  const next = row && unsized().length;
  sheetOf('bag').close('down');
  if (next) setTimeout(() => acts.sizes(null, null, row[0] + 1, row[1]), 420); else toast(id ? 'Saved' : 'Bag added', { icon: 'check' });
};
acts['bag-drop'] = () => { const { coffee, id } = bag, undo = change(d => { const c = d.coffees[coffee]; c.bags = c.bags.filter(b => b.id !== id); }); sheetOf('bag').close('down'); toast('Bag deleted', { action: 'Undo', run: undo }); };

// ---------------------------------------------------------------- beans by hand
let bean = null;
const PROCESSES = ['Washed', 'Natural', 'Honey', 'Anaerobic', 'Decaf'];
go.addBean = () => openBean({ id: null, name: '', roaster: '', origin: '', process: '', roast: '', notes: '', shop: '', photo: null });
go.editBean = id => { const c = data.coffees[id]; openBean({ ...c, notes: (c.notes || []).join(', '), short: c.short || '', photo: null }); };
function openBean(state) {
  bean = state;
  const known = [...new Set(coffees().map(c => c.roaster).filter(Boolean))].slice(0, 6), to = finderLink();
  const s = sheet({
    id: 'add-bean', label: bean.id ? 'Edit' : 'Add beans', look: 'form', head: () => html`<button class="round plain" data-act="close-sheet" aria-label="Close">${icon('close')}</button><span class="title">${bean.id ? 'Edit' : 'Add beans'}</span><span class="round-space"></span>`, onClose: () => { bean = null; },
    body: () => html`<div class="pad form-in">${bean.id ? '' : html`<a class="note-line boxed" data-act="to-claude" href="${to || '#'}" target="_blank" rel="noopener">${icon('spark')}<span><b>Faster with a photo</b>Claude reads the bag, looks the beans up and brings recipes along.</span>${icon('next')}</a>`}
      <button class="photo-pick" data-act="pick-photo" data-key="photo">${bean.photo ? html`<img src="${bean.photo.url}" alt="">` : html`${icon('camera')}<span>${bean.id && data.coffees[bean.id]?.photo ? 'Change the photo' : 'Add a photo'}</span>`}</button>
      <label class="field"><span>Name</span><input name="name" type="text" maxlength="80" value="${bean.name}" placeholder="Yirgacheffe Aricha" autocomplete="off"></label>
      ${bean.id ? html`<label class="field"><span>Short name, for the cards</span><input name="short" type="text" maxlength="28" value="${bean.short}" autocomplete="off"></label>` : ''}
      <label class="field"><span>Roaster</span><input name="roaster" type="text" maxlength="50" value="${bean.roaster}" placeholder="Who roasted it" autocomplete="off"></label>
      ${known.length && !bean.id ? html`<div class="chips hscroll" data-key="known">${known.map(k => html`<button class="chip" data-act="bean-set" data-k="roaster" data-v="${k}" aria-pressed="${bean.roaster === k ? 'true' : 'false'}">${k}</button>`)}</div>` : ''}
      <label class="field"><span>Origin</span><input name="origin" type="text" maxlength="60" value="${bean.origin}" placeholder="Ethiopia" autocomplete="off"></label>
      <p class="field-name">Process</p><div class="chips hscroll" data-key="process">${PROCESSES.map(k => html`<button class="chip" data-act="bean-set" data-k="process" data-v="${k}" aria-pressed="${bean.process.toLowerCase().includes(k.toLowerCase()) ? 'true' : 'false'}">${k}</button>`)}</div>
      <p class="field-name">Roast</p><div class="chips hscroll" data-key="roast">${ROASTS.map(k => html`<button class="chip" data-act="bean-set" data-k="roast" data-v="${k}" aria-pressed="${bean.roast === k ? 'true' : 'false'}">${k[0].toUpperCase()}${k.slice(1).replace('-', ' ')}</button>`)}</div>
      <label class="field"><span>Tastes of</span><input name="notes" type="text" maxlength="160" value="${bean.notes}" placeholder="Peach, blueberry, cacao" autocomplete="off"></label>
      <label class="field"><span>Shop link</span><input name="shop" type="url" inputmode="url" maxlength="400" value="${bean.shop || ''}" placeholder="https://" autocomplete="off" autocapitalize="off"></label></div>`,
    foot: () => html`<button class="btn solid grow" data-act="bean-save" ${bean.name.trim() ? '' : 'disabled'}>${bean.id ? 'Save' : 'Next: the bag'}</button>`,
  });
  s.panel.addEventListener('input', e => { if (e.target.name in bean) { bean[e.target.name] = e.target.value; s.draw(); } });
}
acts['add-bean'] = () => go.addBean();
acts['bean-set'] = el => { const { k, v } = el.dataset; tick(); bean[k] = bean[k] === v ? '' : v; sheetOf('add-bean').draw(); };
acts['pick-photo'] = () => choosePhoto(p => { bean.photo = p; sheetOf('add-bean')?.draw(); });
go.beanPhoto = id => choosePhoto(async p => { await photos.put(id, p.blob); change(d => { d.coffees[id].photo = true; }); toast('Photo saved', { icon: 'check' }); });
/** Lets the phone pick a file. The field has to stand in the page, or iPhones may never say that something was picked. */
function pick(accept, then) {
  $('#picker')?.remove();
  const input = Object.assign(document.createElement('input'), { type: 'file', id: 'picker', accept, hidden: true });
  input.addEventListener('change', () => { const [file] = input.files; input.remove(); if (file) then(file); });
  document.body.append(input);
  input.click();
}
const choosePhoto = then => pick('image/*', async f => { try { const blob = await shrink(f); then({ blob, url: URL.createObjectURL(blob) }); } catch { toast('This picture cannot be read'); } });
async function shrink(file, most = 720) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url; await img.decode();
    const k = Math.min(1, most / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((done, no) => c.toBlob(b => (b ? done(b) : no(new Error('empty'))), 'image/jpeg', 0.82));
  } finally { URL.revokeObjectURL(url); }
}
acts['bean-save'] = async () => {
  const { id, name, short, roaster, origin, process, roast, notes, shop, photo } = bean, list = notes.split(/[,;\n]/).map(n => text(n, 30)).filter(Boolean).slice(0, 6), key = id || newId();
  const facts = { name: text(name, 80), roaster: text(roaster, 50), origin: text(origin, 60), process: text(process, 50), roast, notes: list, shop: /^https:\/\/[^\s"'<>]+$/i.test(shop || '') ? shop.trim() : '' };
  change(d => {
    if (id) Object.assign(d.coffees[id], facts, { short: text(short, 28), color: ownColour(d, list, '', id), fixed: Date.now() });
    else d.coffees[key] = { id: key, ...facts, short: '', from: 'own', color: ownColour(d, list), verdict: 0, memo: '', wish: false, added: Date.now(), bags: [newBag(newId(), { state: 'open', opened: null })] };
  });
  if (photo) { await photos.put(key, photo.blob); change(d => { d.coffees[key].photo = true; }); }
  await sheetOf('add-bean').close('down');
  if (id) toast('Saved', { icon: 'check' }); else go.bag(key, data.coffees[key].bags[0].id);
};

// ---------------------------------------------------------------- choosing: a coffee for a recipe, a recipe for a cup
go.chooseCoffee = (recipeId, then) => {
  sheet({
    id: 'choose', kind: 'card', label: 'Which beans?', head: () => title('Which beans?'),
    body: () => html`<div class="pick-list">${coffees().slice().sort((a, b) => Number(stockOf(b).here) - Number(stockOf(a).here) || (b.added || 0) - (a.added || 0)).map(c => html`<button class="bean-row" data-act="chosen" data-id="${c.id}" style="${coffeeTint(c)}">${thumb(c)}<span><b>${called(c)}</b><small>${c.roaster || ''}</small></span></button>`)}
      <button class="bean-row" data-act="chosen" data-id=""><span class="thumb none">${icon('close')}</span><span><b>No beans</b><small>A recipe for anything</small></span></button></div>`,
  });
  acts.chosen = el => { tick(); const id = el.dataset.id || null; if (then) then(id); else { change(d => { Object.assign(d.recipes[recipeId], { coffee: id, placed: true }); if (id) d.recipes[recipeId].color = colourOf(d.coffees[id]); }); toast('Moved', { icon: 'check' }); } sheetOf('choose').close('down'); };
};
acts.log = () => {
  const home = atHome(), here = new Set(home.map(x => x.coffee.id)), open = cups().filter(waiting).slice(0, 3), other = recipes().filter(r => !here.has(r.coffee) && verdict(r) >= 0).slice(0, 20);
  const line = r => html`<button class="bean-row" data-act="log-this" data-id="${r.id}" style="${recipeTint(r)}"><span class="mark">${icon(r.style === 'iced' ? 'iced' : 'hot')}</span><span><b>${titleOf(r)}</b><small>${data.coffees[r.coffee] ? called(data.coffees[r.coffee]) : ''}</small></span></button>`;
  sheet({ id: 'log', kind: 'card', label: 'What did you brew?', head: () => title('What did you brew?'), body: () => html`<div class="pick-list">${open.length ? html`<p class="pick-head">Counted already, not rated yet</p>${open.map(c => { const r = data.recipes[c.recipe]; return html`<button class="bean-row" data-act="log-cup" data-id="${c.id}" style="${recipeTint(r)}"><span class="mark">${icon('star')}</span><span><b>${titleOf(r)}</b><small>${[dayName(c.at) === 'Today' ? '' : dayName(c.at), timeName(c.at)].filter(Boolean).join(', ')}</small></span>${icon('next')}</button>`; })}<p class="pick-head">Another cup</p>` : ''}${home.map(x => rankedRecipes(x.coffee.id).map(line))}${other.map(line)}${!home.length && !other.length ? html`<p class="fine">There are no recipes yet.</p>` : ''}</div>` });
};
const fromLog = what => { tick(); sheetOf('log').close('down'); setTimeout(() => go.rate(what), 120); };
acts['log-this'] = el => fromLog({ recipe: el.dataset.id, extra: true });
acts['log-cup'] = el => fromLog({ cup: el.dataset.id });
acts['new-recipe'] = el => go.newRecipe(el.dataset.id || null);
go.rename = id => {
  const r = data.recipes[id]; let name = titleOf(r);
  const s = sheet({ id: 'rename', kind: 'card', label: 'Rename', head: () => title('Rename'), body: () => html`<label class="field"><span>Name</span><input name="name" type="text" maxlength="40" value="${name}" autocomplete="off"></label>`, foot: () => html`<button class="btn solid grow" data-act="rename-save">Save</button>` });
  s.panel.addEventListener('input', e => { name = e.target.value; });
  acts['rename-save'] = () => { const words = text(name, 40); if (words) change(d => { d.recipes[id].title = words; }); s.close('down'); };
  $('input', s.panel).focus({ preventScroll: true });
};

// ---------------------------------------------------------------- settings
let pictures = null;
acts.settings = () => {
  if (sheetOf('settings')) return;
  pictures = null; readPhotos();
  sheet({
    id: 'settings', label: 'Settings', look: 'form', head: () => html`<button class="round plain" data-act="close-sheet" aria-label="Close">${icon('close')}</button><span class="title">Settings</span><span class="round-space"></span>`,
    body: () => html`<div class="pad form-in">
      <section class="card set" data-key="account"><h2>xBloom</h2>${session ? html`<p class="set-line"><span><b>${session.name}</b><small>${account.loading ? 'Reading your recipes' : account.checked ? 'Your recipes are up to date' : 'Signed in'}</small></span><button class="btn small" data-act="sign-out">Sign out</button></p>
          <p class="set-line"><span><b>Brews from xBloom</b><small>${data.brews?.ok ? `Read ${data.brews.count} brews. Cups are counted from xBloom’s own list` : data.brews ? 'xBloom does not hand out its list of brews, so a cup is counted when you open a recipe from here' : 'Not tried yet'}</small></span><button class="btn small" data-act="check-brews">Check</button></p>`
        : html`<p class="fine">Sign in, and your recipes show up here.</p><button class="btn solid grow" data-act="sign-in">Sign in</button>`}</section>
      <section class="card set" data-key="dose"><h2>Usual cup</h2><p class="set-line"><span><b>Coffee per cup</b><small>For counting how many cups are left</small></span><span class="stepper"><button data-act="dose" data-by="-0.5" aria-label="Less">${icon('minus')}</button><b>${plain(data.prefs.dose)} g</b><button data-act="dose" data-by="0.5" aria-label="More">${icon('plus')}</button></span></p></section>
      <section class="card set" data-key="finder"><h2>Recipe finder in Claude</h2>${finder() ? html`<p class="fine">Connected. The “Find with Claude” buttons take you there and tell it what you like.</p><a class="btn grow" href="${finderLink()}" target="_blank" rel="noopener">${icon('spark')}Open the finder</a>` : html`<p class="fine">Tap “Send to Recipes” there once and paste here. That connects the two.</p>`}<button class="btn grow" data-act="paste">${icon('paste')}Paste from Claude</button></section>
      <section class="card set" data-key="backup"><h2>Backup</h2><p class="fine">${coffees().length} coffees, ${recipes().length} recipes and ${cups().length} cups are kept on this phone only. Deleting the app from the Home Screen deletes them too.${data.prefs.saved ? ` Last backup: ${shortDate(data.prefs.saved)}.` : ''}</p>
        <div class="ask-two"><button class="btn" data-act="backup">${icon('save')}Save a backup</button><button class="btn" data-act="restore">Bring one back</button></div></section>
      ${canBeAdded ? html`<section class="card set" data-key="home"><h2>Put it on your Home Screen</h2><p class="fine">There it is an app of its own and opens xBloom without Safari. It starts empty: bring a backup along.</p>${steps()}</section>` : ''}
      <p class="made">Not made by xBloom. ${onHomeScreen ? '' : 'You are using it in the browser. '}What you keep here never leaves this phone, except for recipes you add to xBloom.</p></div>`,
  });
};
const redrawSettings = () => sheetOf('settings')?.draw();
acts['sign-out'] = () => { forgetAccount(); account.problem = null; toast('Signed out. Your beans and ratings stay', { icon: 'check' }); withoutAccount(); };
acts['check-brews'] = async () => { tick(); toast('Asking xBloom'); const n = await takeBrews(); toast(n == null ? `No luck: ${data.brews?.why || 'try again later'}` : `xBloom listed ${n} ${n === 1 ? 'brew' : 'brews'}`, { icon: n == null ? null : 'check', time: 5000 }); redrawSettings(); };
acts.dose = el => { const [lo, hi] = DOSE.omni, dose = Math.max(lo, Math.min(hi, data.prefs.dose + Number(el.dataset.by))); if (dose !== data.prefs.dose) { tick(); setPrefs({ dose }); } };

/** The photos are read before the tap, because phones only let a tap share what is ready. Everything else is taken as it is at the tap. */
async function readPhotos() {
  const all = {};
  for (const c of coffees()) if (c.photo) all[c.id] = await photos.blob(c.id).then(blob => blob && new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = () => done(null); r.readAsDataURL(blob); })).catch(() => null);
  pictures = all;
}
acts.backup = async () => {
  if (!pictures) await readPhotos();
  const lost = coffees().filter(c => c.photo && !pictures[c.id]).length, backup = new File([JSON.stringify({ app: 'recipes', v: 1, at: Date.now(), data, photos: pictures })], `recipes-${isoDay(Date.now())}.json`, { type: 'application/json' });
  const done = () => { setPrefs({ saved: Date.now() }); toast(lost ? `Backup saved, but ${lost === 1 ? 'one photo' : `${lost} photos`} could not be read` : 'Backup saved', { icon: 'check' }); };
  try {
    if (navigator.canShare?.({ files: [backup] })) { await navigator.share({ files: [backup] }); return done(); }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(backup); a.download = backup.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000); done();
};
acts.restore = () => pick('.json,application/json', async file => {
  try {
    const b = JSON.parse(await file.text());
    if (b.app !== 'recipes' || b.v !== 1 || !b.data || typeof b.data.recipes !== 'object' || typeof b.data.coffees !== 'object' || typeof b.data.cups !== 'object') throw new Error('other file');
    const before = JSON.parse(JSON.stringify(data));
    replaceAll(b.data);
    for (const [id, url] of Object.entries(b.photos || {})) { if (!/^data:image\/(jpeg|png|webp);base64,/.test(url || '')) continue; await photos.put(id, await fromDataUrl(url)); }
    await closeAll(); go.photos();
    toast('Your backup is back', { icon: 'check', action: 'Undo', run: () => replaceAll(before), time: 9000 });
  } catch { toast('This is not a backup of this app'); }
});
async function fromDataUrl(url) { const [h, b] = url.split(','), bytes = Uint8Array.from(atob(b), c => c.charCodeAt(0)); return new Blob([bytes], { type: /data:([^;]+)/.exec(h)[1] }); }

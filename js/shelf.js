// Beans: what is at home, how long it lasts, what to drink first, what to buy again. And one coffee in full, with a bag whose level can be pulled.

import { html, icon, raw, morph, sheet, sheetOf, menu, toast, acts, go, $, $$, tick, roll, segments, shortDate } from './ui.js';
import { data, change, coffees, stockOf, cupsOf, called, coffeeVerdict, average, editBag, level, addCup, dropCup, photos, recipesOf, verdict, cups, bestOf } from './store.js';
import { setState, pace, lasts, freshness, freshText, useFirst, perCup, age, windowOf, dateOf, daysBetween, DAY } from './stock.js';
import { coffeeTint, thumb, freshPill, row, span, bagArt } from './pieces.js';
import { sum, plain } from './recipe.js';
import { finderLink } from './claude.js';
import { cupLine } from './detail.js';
import { atHome, leftText } from './home.js';
import { drag, clamp, onFrame, pop, rise, move } from './motion.js';

const page = () => $('#beans');
const rows = () => atHome().map(x => ({ ...x, fresh: freshness(x.coffee, x.stock.open || x.stock.next || x.stock.home[0]) }));
const grams = g => (g >= 1000 ? plain(g / 1000) : String(Math.round(g)));
/** So few cups are "nearly gone". */
const LOW = 3;
/** Coffees worth buying again: nearly gone, liked and finished lately, or put on the list by hand. */
function toBuy() {
  return coffees().filter(c => {
    if (c.wish || c.noWish) return Boolean(c.wish);
    const s = stockOf(c), like = coffeeVerdict(c);
    return s.here ? like >= 0 && s.cups != null && s.cups <= LOW && !s.next && !s.frozen.length : like > 0 && Date.now() - lastSeen(c) < 120 * DAY;
  });
}

// ---------------------------------------------------------------- the page
function summary(list) {
  const known = list.filter(x => x.stock.grams != null), total = sum(known.map(x => x.stock.grams)), count = sum(known.map(x => x.stock.cups)), days = lasts(total, pace(cups()));
  if (!list.length) return '';
  const until = days && new Date(Date.now() + days * DAY).toLocaleDateString('en', { day: 'numeric', month: 'long' });
  return html`<section class="card sum" data-key="sum"><p class="sum-label">At home</p><div class="sum-top"><b class="big-num">${known.length ? roll(grams(total)) : '–'}<small>${total >= 1000 ? 'kg' : 'g'}</small></b><span>${count ? html`<b>${count}</b> ${count === 1 ? 'cup' : 'cups'}` : ''}${until ? html`<small>until about ${until}</small>` : count ? html`<small>brew a few and it says until when</small>` : ''}</span></div>
    ${total ? html`<div class="stack" role="img" aria-label="${known.map(x => `${called(x.coffee)} ${Math.round(x.stock.grams)} g`).join(', ')}">${known.filter(x => x.stock.grams > 0).map(x => html`<i data-key="s-${x.coffee.id}" style="${coffeeTint(x.coffee)};flex-grow:${Math.round(x.stock.grams)}"></i>`)}</div>` : ''}
    ${known.length < list.length ? html`<button class="note-line" data-act="sizes">${icon('weigh')}<span>${list.length - known.length === 1 ? 'One bag has no size yet' : `${list.length - known.length} bags have no size yet`}. Set it, and every cup counts down by itself.</span>${icon('next')}</button>` : ''}</section>`;
}
function flag(x, first) {
  const s = x.stock;
  if (s.empty) return html`<span class="flag bad">${s.out ? 'Empty?' : 'Old bag empty?'}</span>`;
  if (first && first.coffee.id === x.coffee.id) return html`<span class="flag good">Drink this first</span>`;
  if (s.cups != null && s.cups <= LOW && !s.next) return html`<span class="flag warn">${s.cups} ${s.cups === 1 ? 'cup' : 'cups'} left</span>`;
  return freshPill(x.fresh, 'flat');
}
/** A little bag that is as full as the real one. */
const mini = (c, full, unknown) => { const url = c.photo && photos.url(c.id); return html`<span class="mini ${url ? 'pic' : ''}">${url ? html`<img src="${url}" alt="" draggable="false">` : bagArt()}<i class="mini-fill"><i style="--full:${unknown ? 0 : full.toFixed(3)}"></i></i></span>`; };
function card(x, first) {
  const { coffee: c, stock: s } = x, bags = s.home.length, sealed = s.home.filter(b => b.state === 'sealed').length;
  return html`<button class="bean-card" data-key="b-${c.id}" data-act="bean" data-id="${c.id}" style="${coffeeTint(c)}">${mini(c, s.full, s.grams == null)}
    <span class="bean-words"><b>${called(c)}</b><small>${c.roaster || c.origin || ''}${bags > 1 ? ` · ${bags} bags` : sealed ? ' · sealed' : ''}</small><span>${flag(x, first)}</span></span>
    <span class="bean-much">${s.grams == null ? html`<small>Set the size</small>` : html`<b>${Math.round(s.grams)}<small>g</small></b><small>${s.cups ? `${s.cups} ${s.cups === 1 ? 'cup' : 'cups'}` : 'too little'}</small>`}</span></button>`;
}
export function draw() {
  const el = page();
  if (!$('.in', el)) el.innerHTML = String(html`<header class="top"><h1>Beans</h1><button class="round" data-act="add-bean" aria-label="Add beans">${icon('plus')}</button></header><div class="in"></div>`);
  const list = rows(), first = useFirst(list), done = coffees().filter(c => !stockOf(c).here).sort((a, b) => lastSeen(b) - lastSeen(a)), buy = toBuy();
  const pool = list.filter(x => x.stock.open || !x.stock.frozen.length), cold = list.filter(x => !pool.includes(x));
  morph($('.in', el), html`${summary(list)}
    ${!coffees().length ? html`<section class="card empty" data-key="none"><span class="empty-bag">${bagArt()}</span><h2>Your shelf is empty</h2><p>Take a photo of a bag in the recipe finder in Claude and send it here, or type it in.</p><button class="btn solid" data-act="paste">Bring them from Claude</button><button class="link" data-act="add-bean">Type them in</button></section>` : ''}
    ${pool.length ? html`<div class="bean-list" data-key="pool">${pool.map(x => card(x, first))}</div>` : ''}
    ${cold.length ? html`<div class="head" data-key="cold-head"><h2>In the freezer</h2></div><div class="bean-list" data-key="cold">${cold.map(x => card(x, null))}</div>` : ''}
    ${buy.length ? html`<div class="head" data-key="buy-head"><h2>Buy again</h2></div><section class="card buy" data-key="buy">${buy.map(buyRow)}</section>` : ''}
    ${done.length ? html`<div class="head" data-key="done-head"><h2>Finished</h2><small>${done.length}</small></div><div class="shelf hscroll" data-key="done">${done.map(c => html`<button class="done-card" data-key="d-${c.id}" data-act="bean" data-id="${c.id}" style="${coffeeTint(c)}">${thumb(c)}<b>${called(c)}</b><small>${coffeeVerdict(c) > 0 ? html`${icon('hearted')} Liked` : coffeeVerdict(c) < 0 ? 'Not for me' : c.roaster || ''}</small></button>`)}</div>` : ''}`);
}
const lastSeen = c => Math.max(c.added || 0, cupsOf.coffee(c.id)[0]?.at || 0, ...(c.bags || []).map(b => b.done || 0));
const buyRow = c => {
  const bag = (c.bags || []).filter(b => b.price && b.size).at(-1), each = perCup(bag, data.prefs.dose);
  const words = [bag && `${plain(bag.price)} ${bag.cur} for ${bag.size} g`, each && `${plain(Math.round(each * 10) / 10)} a cup`].filter(Boolean).join(', ') || c.roaster || '';
  return html`<div class="buy-row" data-key="y-${c.id}" style="${coffeeTint(c)}"><button class="bean-row" data-act="bean" data-id="${c.id}">${thumb(c)}<span><b>${called(c)}</b><small>${words}</small></span></button>
    ${c.shop ? html`<a class="round plain" href="${c.shop}" target="_blank" rel="noopener noreferrer" aria-label="Open the shop">${icon('cart')}</a>` : ''}<button class="round plain" data-act="wish-off" data-id="${c.id}" aria-label="Take off the list">${icon('close')}</button></div>`;
};
acts['wish-off'] = el => { const undo = change(d => { Object.assign(d.coffees[el.dataset.id], { wish: false, noWish: true }); }); toast('Off the list', { action: 'Undo', run: undo }); };

// ---------------------------------------------------------------- one coffee
go.bean = (id, from) => {
  const c = data.coffees[id];
  if (!c || sheetOf(`bean-${id}`)) return;
  const s = sheet({ id: `bean-${id}`, label: called(c), from, look: 'bean', style: coffeeTint(c), head: () => head(id), body: () => body(id), onDraw: self => (data.coffees[id] ? pull(self, id) : self.closed || self.close('down')) });
  if (from) rise($$('.pad > *', s.panel), { y: 26, step: 36, delay: 90, most: 6 });
};
const head = id => { const v = data.coffees[id] ? coffeeVerdict(data.coffees[id]) : 0; return html`<button class="round clear" data-act="close-sheet" aria-label="Close">${icon('close')}</button><span class="title late" aria-hidden="true">${data.coffees[id] ? called(data.coffees[id]) : ''}</span>
  <button class="round clear ${v > 0 ? 'liked' : ''}" data-act="bean-like" data-id="${id}" data-v="1" aria-pressed="${v > 0 ? 'true' : 'false'}" aria-label="I like these beans">${icon(v > 0 ? 'hearted' : 'heart')}</button>
  <button class="round clear" data-act="bean-menu" data-id="${id}" aria-label="More" aria-haspopup="menu">${icon('more')}</button>`; };

/** The way from roasting to past its best, with a mark for today. */
function freshLine(c, bag) {
  const f = freshness(c, bag), w = windowOf(c);
  if (!bag || bag.state === 'done') return '';
  if (f.days == null) return html`<button class="note-line" data-act="bag" data-id="${c.id}" data-bag="${bag.id}">${icon('clock')}<span>${f.opened != null ? `${freshText(f)}. ` : ''}Add the roast date to see when they are at their best.</span>${icon('next')}</button>`;
  const end = Math.max(f.to + 14, f.days + 4), at = x => `${clamp(x / end * 100, 0, 100).toFixed(1)}%`, roast = dateOf(bag.roast), on = d => shortDate(roast + d * DAY + (bag.cold || 0));
  const words = { rest: `${f.turn} more ${f.turn === 1 ? 'day' : 'days'} of rest, then they are ready`, peak: f.turn > 0 ? `At their best until about ${on(f.to)}` : 'At their best, but not much longer', fade: 'Past their best, still good. Drink them soon', old: 'Well past their best', frozen: 'Frozen. They hardly age in there' }[f.state];
  return html`<div class="fresh-line"><p><b>${f.days} ${f.days === 1 ? 'day' : 'days'} old</b> ${words}</p>
    <div class="track" role="img" aria-label="Ready from day ${w.from}, at their best until day ${f.to}, today is day ${f.days}"><i class="zone" style="left:${at(w.from)};width:calc(${at(f.to)} - ${at(w.from)})"></i><i class="today" style="left:${at(f.days)}"></i></div>
    <div class="track-foot"><span>${on(0)}<small>roasted</small></span><span>${f.state === 'rest' ? on(w.from) : on(f.to)}<small>${f.state === 'rest' ? 'ready' : 'best until'}</small></span></div></div>`;
}
/** What stands under the big number while the bag is being pulled as well: how much there is in all, and for how many cups. */
function inAll(s, bagId, g, size) {
  const rest = s.home.filter(b => b.id !== bagId), all = Math.round(g + sum(rest.map(b => b.left || 0)));
  return [all, rest.length ? `${all}\u00a0g in ${rest.length === 1 ? 'both' : rest.length + 1}\u00a0bags` : size ? `of ${size}\u00a0g` : ''];
}
const STATES = [['open', 'Open'], ['sealed', 'Sealed'], ['frozen', 'Frozen'], ['done', 'Empty']];
function body(id) {
  const c = data.coffees[id];
  if (!c) return '';
  const s = stockOf(c), bag = s.open || s.next || s.home[0] || s.bags.at(-1), g = bag && bag.state !== 'done' ? bag.left : 0, size = bag ? Math.max(bag.size || 0, bag.level?.g || 0) : 0, all = cupsOf.coffee(id), like = c.verdict || 0;
  const list = recipesOf(id).sort((a, b) => verdict(b) - verdict(a) || b.added - a.added), more = s.home.filter(b => b !== bag), to = finderLink(c), mean = average(all);
  const facts = [['Origin', [c.origin, c.region].filter(Boolean).join(', ')], ['Farm', c.farm], ['Process', c.process], ['Variety', c.variety], ['Altitude', c.altitude], ['Roast', c.roast], ['Extra', c.extra]].filter(x => x[1]);
  return html`<div class="hero shine bean-hero"><div class="bean-top"><div class="hero-in"><p class="hero-coffee">${c.roaster || c.origin || 'Coffee'}</p><h1>${called(c)}</h1>
        ${bag && bag.state !== 'done' && bag.level ? html`<p class="hero-num"><b data-live="g">${Math.round(g)}</b><small>g</small></p><p class="hero-line" data-live="cups">${[inAll(s, bag.id, g, size)[1], leftText(c, s)].filter(Boolean).join(' · ')}</p>`
          : bag && bag.state !== 'done' ? html`<button class="btn white small" data-act="bag" data-id="${id}" data-bag="${bag.id}">Set the bag’s size</button>` : html`<p class="hero-line">Finished${bestOf(c) ? html`, ${plain(bestOf(c))} stars at its best` : ''}</p><button class="btn white small" data-act="new-bag" data-id="${id}">I have a new bag</button>`}</div>
      ${bag && bag.state !== 'done' && bag.level ? html`<div class="big-bag" data-scrub data-key="bag-${bag.id}" data-bag="${bag.id}" data-size="${size}" role="slider" tabindex="0" aria-label="Grams in the bag" aria-valuemin="0" aria-valuemax="${size}" aria-valuenow="${Math.round(g)}">
          <div class="bag-shape"><i class="bag-fill" style="--full:${size ? clamp(g / size, 0, 1).toFixed(3) : 0}"></i>${raw('<svg viewBox="0 0 120 156" aria-hidden="true"><path d="M10 24 20 3h80l10 21v115a14 14 0 0 1-14 14H24a14 14 0 0 1-14-14Z" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M10 24h100" stroke="#fff" stroke-width="3"/></svg>')}<i class="bag-grip" style="--full:${size ? clamp(g / size, 0, 1).toFixed(3) : 0}"><i></i></i></div></div>`
        : c.photo && photos.url(id) ? html`<div class="hero-photo"><img src="${photos.url(id)}" alt=""></div>` : html`<div class="hero-photo none">${bagArt()}</div>`}</div>
      ${bag && bag.state !== 'done' ? html`<div class="bag-states">${segments('bag-state', STATES, bag.state, 'The bag is')}</div>` : ''}</div>
    <div class="pad" data-coffee="${id}" data-bag="${bag?.id || ''}">
      ${s.empty && bag.state !== 'done' ? html`<div class="changed" data-key="empty"><span>${icon('bag')}</span><p><b>Is this bag empty?</b><small>${g < 5 ? 'By my count it should be.' : `By my count ${Math.round(g)} g are left, too little for a cup.`}${s.next ? ' The next cup opens the new bag.' : ''}</small></p><button class="btn small solid" data-act="bag-empty">Yes</button></div>` : ''}
      ${bag && bag.state !== 'done' ? html`<section class="sect card" data-key="fresh">${freshLine(c, bag)}</section>` : ''}
      ${s.here ? html`<div class="trio" data-key="tools"><button class="tool" data-act="scoop" data-id="${id}">${icon('cup')}Take out ${plain(s.dose)} g</button><button class="tool" data-act="bag" data-id="${id}" data-bag="${bag.id}">${icon('weigh')}This bag</button><button class="tool" data-act="new-bag" data-id="${id}">${icon('plus')}Another bag</button></div>` : ''}
      <section class="sect" data-key="recipes" style="${coffeeTint(c)}"><h2 class="plain-h">Recipes</h2><div class="rows on-ground">${list.map(row)}<a class="row more" data-key="more" data-act="to-claude" href="${to || '#'}" target="_blank" rel="noopener">${icon('spark')} ${list.length ? 'Find more' : 'Find recipes'} with Claude</a>
        <button class="row more" data-key="own" data-act="new-recipe" data-id="${id}">${icon('plus')} Make one yourself</button></div></section>
      <section class="sect card" data-key="again"><h2>Would you buy them again?</h2><div class="ask-two"><button class="btn ${like > 0 ? 'solid' : ''}" data-act="bean-like" data-id="${id}" data-v="1" aria-pressed="${like > 0 ? 'true' : 'false'}">${icon(like > 0 ? 'hearted' : 'heart')}Yes</button><button class="btn ${like < 0 ? 'solid' : ''}" data-act="bean-like" data-id="${id}" data-v="-1" aria-pressed="${like < 0 ? 'true' : 'false'}">${icon('sad')}No</button></div>
        <label class="note-field"><textarea rows="1" maxlength="400" placeholder="Notes about these beans" aria-label="Note" data-memo="${id}">${c.memo || ''}</textarea></label>
        <button class="switch-row" data-act="wish" data-id="${id}" role="switch" aria-checked="${c.wish ? 'true' : 'false'}"><span><b>On my shopping list</b><small>${c.shop ? 'With the link to the shop' : 'Shows up under Beans'}</small></span><i></i></button>
        ${c.shop ? html`<a class="btn grow small" href="${c.shop}" target="_blank" rel="noopener noreferrer">${icon('cart')}Open the shop</a>` : ''}</section>
      ${facts.length || c.notes?.length || c.name !== called(c) ? html`<section class="sect card" data-key="facts"><h2>About these beans</h2>${c.name !== called(c) ? html`<p class="full-name">${c.name}</p>` : ''}${c.notes?.length ? html`<div class="notes">${c.notes.map(n => html`<span>${n}</span>`)}</div>` : ''}<dl>${facts.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>${c.note ? html`<p class="fine">${c.note}</p>` : ''}</section>` : ''}
      ${more.length || s.bags.length > 1 || (s.bags.length && !s.here) ? html`<section class="sect card" data-key="bags"><h2>Bags</h2>${s.bags.slice().reverse().map(b => bagRow(c, b))}</section>` : ''}
      ${all.length ? html`<section class="sect card" data-key="cups"><h2>Cups<small>${mean ? `${plain(mean)} on average` : ''}</small></h2>${all.slice(0, 10).map(cupLine)}</section>` : ''}
      <p class="made" data-key="made">Here since ${shortDate(c.added || Date.now())}</p></div>`;
}
const bagRow = (c, b) => { const days = age(b), each = perCup(b, data.prefs.dose); return html`<button class="cup-line" data-act="bag" data-id="${c.id}" data-bag="${b.id}" data-key="g-${b.id}"><span><b>${b.state === 'done' ? 'Empty' : STATES.find(x => x[0] === b.state)[1]}${b.size ? `, ${b.size} g` : ''}</b><small>${[b.state === 'done' ? b.opened && b.done && `lasted ${span(Math.max(1, daysBetween(b.opened, b.done)))}` : b.left != null && `${Math.round(b.left)} g left`, days != null && b.state !== 'done' && `${days} days old`, each && `${plain(Math.round(each * 10) / 10)} ${b.cur} a cup`].filter(Boolean).join(' · ') || 'Tap to fill in the rest'}</small></span>${icon('next')}</button>`; };

/** The level of the drawn bag follows the finger. Letting go counts from there. */
function pull(self, id) {
  const bagEl = $('.big-bag', self.panel);
  // On the element itself and not as an attribute, which drawing again would take away.
  if (!bagEl || bagEl.ready) return;
  bagEl.ready = true;
  const size = () => Number(bagEl.dataset.size), fill = $('.bag-fill', bagEl), grip = $('.bag-grip', bagEl);
  let from = 0, now = 0;
  const put = onFrame(g => {
    const full = String(clamp(g / size(), 0, 1));
    fill.style.setProperty('--full', full); grip.style.setProperty('--full', full);
    $('[data-live="g"]', self.panel).textContent = Math.round(g);
    const s = stockOf(data.coffees[id]), [all, words] = inAll(s, bagEl.dataset.bag, g, size()), n = Math.floor((all + 0.5) / s.dose);
    $('[data-live="cups"]', self.panel).textContent = `${words} · ${n} ${n === 1 ? 'cup' : 'cups'}`;
  });
  const save = g => { bagEl.classList.remove('held'); level(id, bagEl.dataset.bag, g); };
  drag(bagEl, {
    axis: 'any', slack: 3,
    start() { from = now = Number(bagEl.getAttribute('aria-valuenow')); bagEl.classList.add('held'); },
    moving(d) { const g = clamp(Math.round((from - d.y / bagEl.querySelector('.bag-shape').clientHeight * size() * 1.1) / 5) * 5, 0, size()); if (g !== now) { now = g; tick(); put(g); } },
    end(d, v, cancelled) { if (!cancelled && now !== from) save(now); else { bagEl.classList.remove('held'); put(from); } },
  });
  bagEl.addEventListener('keydown', e => { const by = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key]; if (by) { e.preventDefault(); save(clamp(Number(bagEl.getAttribute('aria-valuenow')) + by, 0, size())); } });
}

// ---------------------------------------------------------------- what can be done
const place = el => el.closest('.sheet').querySelector('[data-coffee]').dataset;
acts['bag-state'] = el => {
  const { coffee, bag } = place(el), to = el.dataset.v, c = data.coffees[coffee], b = c.bags.find(x => x.id === bag);
  if (b.state === to) return;
  tick();
  if (to === 'done') return finish(coffee, bag);
  const undo = editBag(coffee, bag, x => setState(x, to));
  toast({ open: 'Opened', sealed: 'Sealed', frozen: 'In the freezer. Its age stands still there' }[to], { icon: to === 'frozen' ? 'freeze' : 'check', action: 'Undo', run: undo });
};
acts['bag-empty'] = el => { const { coffee, bag } = place(el); finish(coffee, bag); };
/** The bag is empty: then the question that matters for the next purchase. */
function finish(coffeeId, bagId) {
  const undo = editBag(coffeeId, bagId, b => setState(b, 'done')), c = data.coffees[coffeeId], s = stockOf(c);
  if (s.here) return toast('That one is empty. The next bag is up', { icon: 'check', action: 'Undo', run: undo });
  toast(coffeeVerdict(c) > 0 && !c.noWish ? 'Finished. You find it under “Buy again”' : 'Moved to the finished ones', { icon: 'check', action: 'Undo', run: undo });
  if (!c.verdict) setTimeout(() => { const card = $('.sheet [data-key="again"]'); card?.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (card) move(card, { s: 0.96 }, {}, 'bouncy', { delay: 260 }); }, 380);
}
acts['bean-like'] = el => {
  const c = data.coffees[el.dataset.id], v = Number(el.dataset.v), now = c.verdict === v || (el.classList.contains('liked') && v > 0) ? 0 : v, gone = !stockOf(c).here;
  // Yes to beans that are finished puts them on the shopping list at once.
  change(d => { Object.assign(d.coffees[c.id], { verdict: now, neutral: !now, ...(now < 0 ? { wish: false } : now > 0 && gone ? { wish: true, noWish: false } : {}) }); });
  tick(); pop($('.i', el), 0.4);
  if (now > 0 && gone) toast('On your shopping list', { icon: 'cart' });
};
acts.wish = el => { const id = el.dataset.id; tick(); change(d => { const c = d.coffees[id]; c.wish = !c.wish; c.noWish = !c.wish; }); };
addEventListener('change', e => { const id = e.target.dataset?.memo; if (id && data.coffees[id]) change(d => { d.coffees[id].memo = e.target.value.trim(); }); });
acts.scoop = el => {
  const c = data.coffees[el.dataset.id], dose = stockOf(c).dose, id = addCup({ coffee: c.id, dose, sure: true });
  change(d => { d.cups[id].skip = true; }, { quiet: true });
  tick(); toast(`${plain(dose)} g taken out`, { icon: 'check', action: 'Undo', run: () => dropCup(id) });
};
acts['new-bag'] = el => go.bag(el.dataset.id, null);
acts.bag = el => go.bag(el.dataset.id, el.dataset.bag);
acts['bean-menu'] = el => {
  const id = el.dataset.id, c = data.coffees[id];
  menu(el, [
    { label: 'Edit', icon: 'edit', run: () => go.editBean(id) },
    { label: c.photo ? 'Change the photo' : 'Add a photo', icon: 'camera', run: () => go.beanPhoto(id) },
    { label: 'Another bag', icon: 'plus', run: () => go.bag(id, null) }, '-',
    { label: 'Delete', note: 'Its recipes stay', icon: 'trash', danger: true, run: () => {
      sheetOf(`bean-${id}`)?.close('down');
      const undo = change(d => { delete d.coffees[id]; for (const r of Object.values(d.recipes)) if (r.coffee === id) r.coffee = null; });
      toast(`“${called(c)}” is deleted`, { action: 'Undo', run: undo });
    } },
  ]);
};
/** Every bag at home that nobody has weighed yet. */
export const unsized = () => atHome().flatMap(x => x.stock.home.filter(b => b.level == null).map(b => [x.coffee.id, b.id]));
/** Asks for the sizes one after the other. `at` and `of` say which one this is. */
acts.sizes = (el, e, at = 1, of = unsized().length) => { const [next] = unsized(); if (next) go.bag(next[0], next[1], { row: [at, Math.max(at, of)] }); };

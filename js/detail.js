// A recipe in full: its curve, its numbers, how it changed from version to version, why it is the way it is, and every cup.

import { html, icon, sheet, sheetOf, menu, toast, acts, go, $, tick, roll, segments, stars, shortDate, dayName } from './ui.js';
import { data, change, current, cupsOf, average, called, titleOf, verdict, nameFor, newId, coffees, dropCup, iceOf } from './store.js';
import { plain, clock, seconds, waterOf } from './recipe.js';
import { recipeTint, coffeeTint, arrow, thumb, freshPill } from './pieces.js';
import { heatOf, pourList, reasons } from './face.js';
import { curveOf, flowTo, showing, probe } from './graph.js';
import { WORDS, differences, inWords } from './tune.js';
import { helpLink } from './claude.js';
import { freshness, pouring, counts } from './stock.js';
import { pop, rise } from './motion.js';

/** Which version is on show, for every recipe that was opened. */
export const viewing = new Map();
const seen = id => { const r = data.recipes[id]; return r && (r.versions.find(v => v.id === viewing.get(id)) || current(r)); };

go.recipe = (id, from) => {
  const r = data.recipes[id];
  if (!r || sheetOf(`recipe-${id}`)) return;
  viewing.set(id, current(r).id);
  const s = sheet({
    id: `recipe-${id}`, label: titleOf(r), from, look: 'recipe', style: recipeTint(r),
    head: () => head(id), body: () => body(id), foot: () => foot(id), onDraw: self => drawn(self, id),
    onClose: () => viewing.delete(id),
  });
  if (from) rise(s.panel.querySelectorAll('.pad > *'), { y: 26, step: 36, delay: 90, most: 6 });
};
function drawn(self, id) {
  const r = data.recipes[id];
  if (!r) return self.closed || self.close('down');
  self.style(recipeTint(r));
  const svg = $('.plot svg', self.panel), v = seen(id);
  if (!self.shown) { showing(svg, v); probe($('.plot', self.panel), () => seen(id)); } else if (self.shown !== v.id) flowTo(svg, v);
  self.shown = v.id;
}

function head(id) {
  const like = data.recipes[id] ? verdict(data.recipes[id]) : 0;
  return html`<button class="round clear" data-act="close-sheet" aria-label="Close">${icon('close')}</button><span class="title late" aria-hidden="true">${data.recipes[id] ? titleOf(data.recipes[id]) : ''}</span>
    <button class="round clear ${like > 0 ? 'liked' : ''}" data-act="like" data-id="${id}" aria-pressed="${like > 0 ? 'true' : 'false'}" aria-label="Like">${icon(like > 0 ? 'hearted' : 'heart')}</button>
    <button class="round clear" data-act="recipe-menu" data-id="${id}" aria-label="More" aria-haspopup="menu">${icon('more')}</button>`;
}
function foot(id) {
  const r = data.recipes[id], v = seen(id);
  return r ? arrow(r, v, 'btn solid grow', html`Open ${v === current(r) ? '' : `v${v.n} `}in xBloom ${icon('out')}`) : '';
}

/** The numbers as tiles. Where a version changed something, it says by how much. */
function facts(id, r, v, was) {
  const by = (a, b, unit = '') => { const d = Math.round((a - b) * 10) / 10; return was && a != null && b != null && d ? html`<em class="by ${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : '−'}${plain(Math.abs(d))}${unit}</em>` : ''; };
  const top = x => Math.max(...x.pours.map(p => p.temp || 0)), ice = iceOf(r, v), before = was && iceOf(r, was);
  const list = [
    ['grind', 'Grind', roll(v.grind ?? '–'), by(v.grind, was?.grind)],
    ['ratio', 'Ratio', html`<i>1:</i>${roll(plain(v.ratio))}`, by(v.ratio, was?.ratio)],
    ['dose', 'Coffee', html`${roll(plain(v.dose))}<small>g</small>`, by(v.dose, was?.dose)],
    r.style === 'iced' ? ['ice', ice.about ? 'Ice, about' : 'Ice', html`${roll(ice.g ?? '–')}<small>g</small>`, by(ice.g, before?.g)] : ['water', 'Water', html`${roll(waterOf(v))}<small>ml</small>`, by(waterOf(v), was && waterOf(was))],
    ['heat', 'Heat', html`${heatOf(v)}<small>°</small>`, by(top(v), was && top(was), '°')],
    ['rpm', 'Grinder', html`${roll(v.rpm ?? '–')}<small>rpm</small>`, by(v.rpm, was?.rpm)],
  ];
  return html`<div class="facts" data-key="facts">${list.map(([dial, label, value, diff]) => html`<button class="fact" data-act="dial" data-id="${id}" data-dial="${dial}" data-key="${dial}"><b>${value}</b><span>${label}</span>${diff}</button>`)}</div>`;
}
export const cupLine = c => {
  const r = data.recipes[c.recipe], v = r?.versions.find(x => x.id === c.version);
  return html`<button class="cup-line" data-act="cup" data-id="${c.id}" data-key="c-${c.id}"><span><b>${c.stars ? stars(c.stars) : html`<span class="soft">Not rated</span>`}</b>
    <small>${[c.tastes?.map(t => WORDS[t]).join(', '), c.note].filter(Boolean).join(' · ') || (r ? titleOf(r) : '')}</small></span><span class="when">${r?.versions.length > 1 && v ? html`<span class="ver">v${v.n}</span>` : ''}${dayName(c.at)}</span>${icon('next')}</button>`;
};
function versions(r, v) {
  if (r.versions.length < 2) return '';
  const best = current(r);
  return html`<section class="sect card" data-key="versions"><h2>How it got here</h2><ol class="steps-line">${r.versions.slice().reverse().map(x => {
    const own = cupsOf.version(x.id), before = r.versions[r.versions.indexOf(x) - 1], what = x.change || (before ? inWords(differences(before, x), 2) : '');
    return html`<li data-key="${x.id}" class="${x === best ? 'on' : ''}"><button data-act="see-version" data-id="${r.id}" data-v="${x.id}"><span class="knot"></span><span><b>v${x.n}${x === best ? html`<em>in use</em>` : ''}</b><small>${what || (before ? 'Changed by hand' : 'The first version')}${x.because ? `, because ${x.because}` : ''}</small></span>${average(own) ? stars(average(own)) : html`<span class="soft small">${own.length ? `${own.length} brewed` : 'not brewed'}</span>`}</button></li>`;
  })}</ol>${v !== best ? html`<button class="btn grow small" data-act="use-version" data-id="${r.id}" data-v="${v.id}">Use v${v.n} from now on</button>` : ''}</section>`;
}
function body(id) {
  const r = data.recipes[id], v = r && seen(id);
  if (!v) return '';
  const c = data.coffees[r.coffee], at = r.versions.indexOf(v), was = r.versions[at - 1], own = cupsOf.version(v.id), all = cupsOf.recipe(r.id), mean = average(own), few = r.versions.length > 5;
  const help = helpLink(r, { ...v, ice: iceOf(r, v).g }, own.find(x => x.stars));
  return html`<div class="hero shine"><div class="hero-in">
      ${c ? html`<button class="hero-coffee" data-act="bean" data-id="${c.id}">${called(c)}${icon('next')}</button>` : html`<span class="hero-coffee">${r.maker ? `By ${r.maker}` : 'xBloom recipe'}</span>`}
      <h1>${titleOf(r)}</h1><p class="hero-line">${icon(r.style === 'iced' ? 'iced' : 'hot')} ${r.style === 'iced' ? 'Iced' : 'Hot'}${mean ? html` ${stars(mean, 'light')}` : ''}<span>${all.length ? `${all.length} ${all.length === 1 ? 'cup' : 'cups'}` : 'Not brewed yet'}</span></p></div>
      <div class="plot" data-scrub data-keep="1">${curveOf(v, 'big-curve')}<i class="probe"></i><span class="probe-text"></span></div>
      <div class="plot-foot"><span>0:00</span><span>${waterOf(v)} ml${r.style === 'iced' && iceOf(r, v).g ? ` on ${iceOf(r, v).about ? 'about ' : ''}${iceOf(r, v).g} g of ice` : ' of water'}</span><span>${clock(seconds(v))}</span></div></div>
    <div class="pad">
    ${r.versions.length > 1 ? html`<div class="${few ? 'hscroll' : ''} ver-switch" data-key="switch">${segments('see-version', r.versions.map(x => [x.id, `v${x.n}`]), v.id, 'Version')}</div>` : ''}
    ${facts(id, r, v, was)}
    ${was || v.change ? html`<div class="changed" data-key="changed"><span>${icon('tune')}</span><p><b>${v.change || inWords(differences(was, v)) || 'Same settings'}</b>${v.because ? html`<small>Because ${v.because}.</small>` : ''}${v.xbId && was && v.xbId === was.xbId ? html`<small>In xBloom it stays the same recipe.</small>` : ''}</p></div>` : ''}
    <div class="trio" data-key="trio"><button class="tool" data-act="rate-now" data-id="${id}">${icon('star')}Rate a cup</button><button class="tool" data-act="edit" data-id="${id}">${icon('tune')}Adjust</button>
      <a class="tool" data-act="ask-claude" href="${help || '#'}" target="_blank" rel="noopener">${icon('spark')}Ask Claude</a></div>
    ${versions(r, v)}${reasons(r)}${pourList(v)}
    ${c ? html`<section class="sect" data-key="coffee"><button class="bean-row big" data-act="bean" data-id="${c.id}" style="${coffeeTint(c)}">${thumb(c)}<span><b>${called(c)}</b><small>${[c.roaster, c.origin].filter(Boolean).join(' · ')}</small></span>${freshPill(freshness(c, pouring(c)), 'flat')}${icon('next')}</button></section>` : ''}
    ${all.length ? html`<section class="sect card" data-key="cups"><h2>Cups</h2>${all.slice(0, 12).map(cupLine)}</section>` : ''}
    <p class="made" data-key="made">${[r.from === 'claude' ? 'Found by Claude' : r.from === 'xbloom' ? 'From your xBloom account' : 'Made here', shortDate(r.added)].join(', ')}${v.xbId ? '' : '. The first tap on “Open” adds it to xBloom.'}</p></div>`;
}

// ---------------------------------------------------------------- what can be done
acts['see-version'] = el => {
  const id = el.dataset.id || [...viewing.keys()].find(k => data.recipes[k]?.versions.some(v => v.id === el.dataset.v)), v = el.dataset.v;
  if (!id || seen(id).id === v) return;
  tick(); viewing.set(id, v);
  const s = sheetOf(`recipe-${id}`);
  s.draw();
  if (s.scroller.scrollTop > 380) s.scroller.scrollTo({ top: 0, behavior: 'smooth' });
};
acts['use-version'] = el => { const undo = change(d => { d.recipes[el.dataset.id].pick = el.dataset.v; }); tick(); toast(`v${seen(el.dataset.id).n} is the one in use now`, { icon: 'check', action: 'Undo', run: undo }); };
acts.like = el => {
  const id = el.dataset.id, on = verdict(data.recipes[id]) > 0;
  // No heart is a choice as well, and it counts more than the stars.
  change(d => { Object.assign(d.recipes[id], { verdict: on ? 0 : 1, neutral: on }); });
  tick(); pop(sheetOf(`recipe-${id}`) ? $('[data-act="like"] .i', sheetOf(`recipe-${id}`).panel) : el, 0.4);
};
export function putAway(id) {
  const undo = change(d => { Object.assign(d.recipes[id], { verdict: -1, neutral: false }); });
  toast('Put away. You find it under “Not for me”.', { action: 'Undo', run: undo });
}
acts['rate-now'] = el => go.rate({ recipe: el.dataset.id, version: seen(el.dataset.id).id });
acts.edit = el => go.edit(el.dataset.id, seen(el.dataset.id).id);
acts.dial = el => go.edit(el.dataset.id, seen(el.dataset.id).id, el.dataset.dial);
acts['ask-claude'] = (el, e) => {
  if (el.getAttribute('href') === '#') { e.preventDefault(); return go.finder(); }
  go.asked();
  // Where the phone's Claude app drops the end of an address, the same code can be pasted there.
  navigator.clipboard?.writeText(el.href.split('#')[1]).catch(() => {});
};
acts['recipe-menu'] = el => {
  const id = el.dataset.id, r = data.recipes[id], v = seen(id), like = verdict(r), many = r.versions.length > 1, close = () => sheetOf(`recipe-${id}`)?.close('down');
  menu(el, [
    { label: 'Rename', icon: 'edit', run: () => go.rename(id) },
    coffees().length ? { label: r.coffee ? 'Move to other beans' : 'Put it with its beans', icon: 'bag', run: () => go.chooseCoffee(id) } : null,
    { label: 'Make a copy', icon: 'copy', run: () => copy(id) },
    /^https:\/\/share-h5\.xbloom\.com\//.test(v.link || '') ? { label: 'Share it', icon: 'share', run: () => shareIt(v.link, titleOf(r)) } : null,
    '-',
    like < 0 ? { label: 'Give it another chance', icon: 'heart', run: () => change(d => { Object.assign(d.recipes[id], { verdict: 0, neutral: true }); }) } : { label: 'Not for me', note: 'Out of the way, but not forgotten', icon: 'sad', run: () => { putAway(id); close(); } },
    many ? { label: `Delete v${v.n}`, icon: 'trash', danger: true, run: () => dropVersion(id, v.id) } : null,
    { label: many ? 'Delete all versions' : 'Delete', note: r.versions.some(x => x.mine) ? 'It stays in your xBloom account' : '', icon: 'trash', danger: true, run: () => { close(); drop(id); } },
  ]);
};
const shareIt = (link, title) => (navigator.share ? navigator.share({ title, url: link }).catch(() => {}) : navigator.clipboard.writeText(link).then(() => toast('Link copied', { icon: 'check' })));
/** What was removed here must not come back with the next list from xBloom. */
export const forget = (d, list) => { d.gone ||= {}; for (const v of list) if (v.xbId) d.gone[v.xbId] = 1; };
function drop(id) {
  const name = titleOf(data.recipes[id]), undo = change(d => { forget(d, d.recipes[id].versions); delete d.recipes[id]; });
  toast(`“${name}” is deleted`, { action: 'Undo', run: undo });
}
function dropVersion(id, versionId) {
  const undo = change(d => {
    const r = d.recipes[id], v = r.versions.find(x => x.id === versionId);
    if (!r.versions.some(x => x !== v && x.xbId === v.xbId)) forget(d, [v]);
    r.versions = r.versions.filter(x => x !== v);
    if (r.pick === versionId) r.pick = null;
    viewing.set(id, current(r).id);
  });
  toast('Version deleted', { action: 'Undo', run: undo });
}
function copy(id) {
  const r = data.recipes[id], v = seen(id), next = newId();
  change(d => { d.recipes[next] = { ...r, id: next, title: `${titleOf(r)} copy`.slice(0, 40), from: 'own', pick: null, verdict: 0, used: Date.now(), added: Date.now(), versions: [{ ...v, id: `${next}v`, n: 1, name: nameFor({ versions: [{ name: `${v.name.slice(0, 34)} copy` }] }, 1), xbId: null, xbBy: null, link: '', mine: false, change: '', because: '', added: Date.now() }] }; });
  toast('Copied', { icon: 'check', action: 'Open', run: () => go.recipe(next) });
}
/** A cup from the lists: its rating can be changed, or the cup taken out. */
acts.cup = el => {
  const c = data.cups[el.dataset.id], bag = c && data.coffees[c.coffee]?.bags?.find(b => b.id === c.bag);
  if (!c) return;
  menu(el, [
    data.recipes[c.recipe] ? { label: c.stars ? 'Change the rating' : 'Rate it', icon: 'star', run: () => go.rate({ cup: c.id }) } : null,
    data.recipes[c.recipe] && !sheetOf(`recipe-${c.recipe}`) ? { label: 'See the recipe', icon: 'cup', run: () => go.recipe(c.recipe) } : null,
    '-', { label: 'Delete this cup', note: c.dose && counts(bag, c) ? `${plain(c.dose)} g go back into the bag` : '', icon: 'trash', danger: true, run: () => toast('Cup deleted', { action: 'Undo', run: dropCup(c.id) }) },
  ]);
};

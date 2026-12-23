// Everything the app keeps, on this device only: coffees, recipes with their versions, cups. Photos go to IndexedDB.
//
//   coffee   { id, name, short, roaster, origin, …, notes, bags, verdict (1 liked, -1 not for me, 0), memo, wish, shop, photo, color, added }
//   recipe   { id, coffee, title, style, color, verdict, goal, why, best, expect, tip, based, pick, versions: [version], added }
//   version  { id, n, name, cup, dose, ratio, grind, rpm, ice, pours, bypass, xbId, xbBy, link, mine, change, because, made, added }   `made`: the cup it answers
//   cup      { id, at, recipe, version, coffee, bag, dose, stars, tastes, note, sure, brew }
//
// A recipe is one card, however often it was improved: what changed lives in its versions.

import { kept, whole, forgetMade } from './account.js';
import { COLOURS, colourFor, shortName, sum, nameOnCard, iceFor } from './recipe.js';
import { newBag, pouring, setLevel, setState, stock } from './stock.js';
import { hash } from './taste.js';

const KEY = 'xb-app';
const EMPTY = () => ({ v: 1, coffees: {}, recipes: {}, cups: {}, prefs: { dose: 15 }, opening: null, brews: null });
function load() {
  const d = kept.get(KEY, null);
  if (d && typeof d === 'object' && d.v === 1) return { ...EMPTY(), ...d, prefs: { ...EMPTY().prefs, ...d.prefs } };
  kept.aside(KEY);
  return EMPTY();
}
export let data = load();
export const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36).padStart(3, '0');

const listeners = new Set(), tell = () => { for (const l of listeners) l(); };
export const onChange = run => listeners.add(run);
/** Where saving failed, the app says so once: { full: true }. */
export const trouble = { full: false };
let words = '';   // all of it as text, the way it is stored right now
function write() { book = null; words = JSON.stringify(data); trouble.full = !kept.text(KEY, words); }
/** Changes the data, saves it and redraws what shows it. Gives back a function that undoes this change, and nothing that was done since. */
export function change(run, { quiet = false } = {}) {
  const before = words || JSON.stringify(data);
  run(data);
  write();
  const after = words;
  if (!quiet) tell();
  return () => { const was = JSON.parse(before), then = JSON.parse(after); change(d => takeBack(d, was, then)); };
}
const isMap = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
/** Puts back in `now` whatever differs between `was` and `then`, field by field. */
function takeBack(now, was, then) {
  for (const k of new Set([...Object.keys(was), ...Object.keys(then)])) {
    if (JSON.stringify(was[k]) === JSON.stringify(then[k])) continue;
    if (isMap(was[k]) && isMap(then[k]) && isMap(now[k])) takeBack(now[k], was[k], then[k]);
    else if (k in was) now[k] = was[k]; else delete now[k];
  }
}
export function replaceAll(next) { data = { ...EMPTY(), ...next, prefs: { ...EMPTY().prefs, ...next.prefs } }; write(); tell(); }
export const setPrefs = fields => change(d => { Object.assign(d.prefs, fields); });

// ---------------------------------------------------------------- photos
let db = null;
const openDb = () => (db ??= new Promise((done, no) => {
  const r = indexedDB.open('xb-photos', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('photos');
  r.onsuccess = () => { r.result.onclose = () => { db = null; }; done(r.result); }; r.onerror = () => no(r.error);
}).catch(e => { db = null; throw e; }));
const once = async (mode, act) => { const d = await openDb(); return new Promise((done, no) => { const t = d.transaction('photos', mode), r = act(t.objectStore('photos')); t.oncomplete = () => done(r.result); t.onerror = t.onabort = () => no(t.error); }); };
/** Phones close the connection now and then while an app is away. Then it is opened again. */
const run = (mode, act) => once(mode, act).catch(() => { db = null; return once(mode, act); });
const urls = new Map();
export const photos = {
  /** The address of a coffee's photo, once it was loaded. */
  url: id => urls.get(id) || null,
  async load(ids) {
    const missing = ids.filter(id => !urls.has(id));
    if (!missing.length) return false;
    let any = false;
    for (const id of missing) { try { const blob = await run('readonly', s => s.get(id)); if (blob) { urls.set(id, URL.createObjectURL(blob)); any = true; } } catch { return any; } }
    return any;
  },
  async put(id, blob) { if (urls.has(id)) URL.revokeObjectURL(urls.get(id)); urls.set(id, URL.createObjectURL(blob)); tell(); try { await run('readwrite', s => s.put(blob, id)); } catch { /* it stays for this visit */ } },
  async blob(id) { return (await run('readonly', s => s.get(id))) || null; },
  async drop(id) { if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } try { await run('readwrite', s => s.delete(id)); } catch { /* nothing there */ } },
  async clear() { for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); try { await run('readwrite', s => s.clear()); } catch { /* nothing there */ } },
};

// ---------------------------------------------------------------- reading it
const values = o => Object.values(o);
export const coffees = () => values(data.coffees);
export const recipes = () => values(data.recipes);
/** Every cup with the newest first, and the same by what it belongs to. Worked out once after each change, because every card asks for it. */
let book = null;
function pages() {
  if (book) return book;
  const all = values(data.cups).sort((a, b) => b.at - a.at), by = key => { const m = new Map(); for (const c of all) { const k = c[key]; if (k != null) { if (m.has(k)) m.get(k).push(c); else m.set(k, [c]); } } return m; };
  return (book = { all, coffee: by('coffee'), recipe: by('recipe'), version: by('version') });
}
const NONE = Object.freeze([]);
export const cups = () => pages().all;
export const cupsOf = { coffee: id => pages().coffee.get(id) || NONE, recipe: id => pages().recipe.get(id) || NONE, version: id => pages().version.get(id) || NONE };
export const stockOf = coffee => stock(coffee, cupsOf.coffee(coffee.id).slice().reverse(), data.prefs.dose);
export const recipesOf = coffeeId => recipes().filter(r => r.coffee === coffeeId);

export const average = list => { const rated = list.filter(c => c.stars); return rated.length ? sum(rated.map(c => c.stars)) / rated.length : 0; };
/** What people call a coffee: the short name if there is one. */
export const called = c => nameOnCard(c);
/** The colour of a coffee comes from its tasting notes. */
export const colourOf = c => (COLOURS[c.color] ? c.color : colourFor(c.notes || []));
/** A colour that no other coffee here has, so that each is found at a glance. `wish`: the one it has in the finder. It is given once and stays. */
export function ownColour(d, notes, wish = '', id = null) {
  const had = d.coffees[id]?.color;
  if (COLOURS[had] && had !== 'slate') return had;
  const taken = values(d.coffees).filter(c => c.id !== id && c.bags?.some(b => b.state !== 'done')).map(colourOf);
  return COLOURS[wish] && !taken.includes(wish) ? wish : colourFor(notes, taken);
}

/**
 * The version to brew next: the one the person picked, else the newest. Unless an older one was clearly better and the newest has been tried.
 */
export function current(r) {
  const all = r.versions, picked = all.find(v => v.id === r.pick);
  if (picked) return picked;
  const newest = all.at(-1);
  if (all.length < 2) return newest;
  const score = v => average(cupsOf.version(v.id)), now = score(newest);
  if (!now) return newest;
  return all.reduce((best, v) => (score(v) > score(best) + 0.01 ? v : best), newest);
}
const lastCup = r => cupsOf.recipe(r.id)[0]?.at || 0;
/** When a recipe was last brewed or opened. */
export const lastUse = r => Math.max(lastCup(r), r.used || 0);
/** 1 liked, -1 not for me, 0 nothing said. What the person decided counts, then their stars. */
export function verdict(r) {
  if (r.verdict) return r.verdict;
  if (r.neutral) return 0;
  const all = cupsOf.recipe(r.id).filter(c => c.stars), now = average(cupsOf.version(current(r).id));
  // An improved version that nobody has tasted yet gets its chance, whatever came before it.
  return (now || average(all)) >= 4.5 ? 1 : all.length > 1 && now && now <= 2 ? -1 : 0;
}
/** How good a coffee can be: its best version of its best recipe. The tries on the way there say more about the recipe than about the beans. */
export function bestOf(c) {
  const scores = recipesOf(c.id).flatMap(r => r.versions.map(v => average(cupsOf.version(v.id)))), loose = average(cupsOf.coffee(c.id).filter(x => !data.recipes[x.recipe]));
  return Math.max(0, loose, ...scores);
}
export function coffeeVerdict(c) {
  if (c.verdict) return c.verdict;
  if (c.neutral) return 0;
  const n = cupsOf.coffee(c.id).filter(x => x.stars).length, best = n > 1 ? bestOf(c) : 0;
  return best >= 4.5 ? 1 : n > 2 && best <= 2.2 ? -1 : 0;
}
/** What stands on a recipe's card: its own title, else its name in xBloom without what the card shows anyway: the version, and the coffee it is for. */
export function titleOf(r) {
  if (r.title) return r.title;
  const last = r.versions.at(-1).name, name = shortName(r.versions.length > 1 ? last.replace(/\s+v\d+$/i, '') : last), c = data.coffees[r.coffee], [head, ...tail] = name.split(/\s+[-–—]\s+/);
  const start = head.toLowerCase().replace(/…$/, '').trim();
  return c && tail.length && start.length > 2 && [c.short, c.name, called(c)].some(n => n && n.toLowerCase().startsWith(start)) ? tail.join(' - ') : name;
}
/** The ice for an iced version. Recipes from the xBloom account do not say it, so then it is worked out: { g, about: true }. */
export const iceOf = (r, v) => (r.style !== 'iced' ? { g: null, about: false } : v.ice ? { g: v.ice, about: false } : { g: iceFor(v), about: true });

// ---------------------------------------------------------------- versions
/** The name a version has in xBloom: the recipe's own, with "v2" behind it, in the 40 letters that xBloom takes. */
export function nameFor(r, n) {
  const first = r.versions[0].name.replace(/\s+v\d+$/i, ''), end = n > 1 ? ` v${n}` : '';
  return first.length + end.length <= 40 ? first + end : `${first.slice(0, 40 - end.length).trimEnd()}${end}`;
}
/** Improves a recipe: the new numbers become its next version, and that is the one to brew from now on. `same`: xBloom needs no new recipe for it. */
export function addVersion(recipeId, numbers, { from, what = '', because = '', same = false, cup = null } = {}) {
  const id = newId();
  const undo = change(d => {
    const r = d.recipes[recipeId], was = r.versions.find(v => v.id === from) || r.versions.at(-1), n = Math.max(...r.versions.map(v => v.n)) + 1;
    r.versions.push({ ...was, ...numbers, id, n, change: what, because, made: cup, added: Date.now(), ...(same ? {} : { name: nameFor(r, n), xbId: null, xbBy: null, link: '', mine: false }) });
    r.pick = null;
  });
  return { id, undo };
}
/** Whether two versions brew the same in xBloom, whatever ice goes into the glass. */
export const sameBrew = (a, b) => brew(a) === brew(b);

// ---------------------------------------------------------------- the recipes in the xBloom account
const base = name => String(name).replace(/\s+v\d+$/i, '').trim().toLowerCase();
const brew = v => JSON.stringify([v.dose, v.ratio, v.grind, v.rpm, v.cup, v.pours.map(p => [p.ml, p.temp, p.pause || 0, p.pattern, p.flow, p.shake || 'none'])]);
const NUMBERS = ['cup', 'dose', 'ratio', 'grind', 'rpm', 'pours', 'bypass'];
const numbersFrom = a => Object.fromEntries(NUMBERS.map(k => [k, a[k] ?? null]));
const styleOf = name => (/\b(iced?|cold)\b/i.test(name) ? 'iced' : 'hot');

/** Which coffee a name such as "Aricha - Iced Bright Flash" is about, among the ones here. */
function coffeeFor(name) {
  const head = String(name).split(/\s+[-–—]\s+/)[0].toLowerCase().replace(/…$/, '').trim();
  if (head.length < 3) return null;
  return coffees().find(c => [c.short, c.name].some(n => n && (n.toLowerCase() === head || (head.length > 5 && n.toLowerCase().startsWith(head))))) || null;
}

/** Whether somebody did something with a recipe: rated, liked, named, moved or improved it. Then it stays, even when the account loses it. */
const theirs = (d, r) => r.from !== 'xbloom' || Boolean(r.verdict || r.title || r.placed) || r.versions.some(v => !v.mine) || values(d.cups).some(c => c.recipe === r.id);
/** Signed out, or in with another account: what only came from the old one goes. */
export const withoutAccount = () => change(d => { d.brews = null; for (const r of values(d.recipes)) if (!theirs(d, r)) delete d.recipes[r.id]; });
/** Brings the account's list together with what is here. Only adds and corrects: nobody's ratings or notes are lost. */
export function takeAccount(list) {
  const seen = new Set(list.map(a => a.xbId));
  const undo = change(d => {
    const all = values(d.recipes).flatMap(r => r.versions.map(v => [r, v]));
    for (const a of list) {
      const known = all.filter(([, v]) => v.xbId === a.xbId);
      if (!known.length && d.gone?.[a.xbId]) continue;
      if (known.length) {
        for (const [r, v] of known) { Object.assign(v, numbersFrom(a), { mine: true, xbBy: a.xbBy, link: a.link || v.link || '', name: a.name }); if (r.from === 'xbloom' && r.versions.length === 1) r.style = styleOf(a.name); }
        continue;
      }
      const twin = all.find(([, v]) => !v.xbId && v.name.trim().toLowerCase() === a.name.trim().toLowerCase() && brew(v) === brew(a));
      if (twin) { Object.assign(twin[1], { xbId: a.xbId, xbBy: a.xbBy, link: a.link || '', mine: true }); continue; }
      const version = { id: `x${a.xbId}`, n: 1, name: a.name, ...numbersFrom(a), ice: null, xbId: a.xbId, xbBy: a.xbBy, link: a.link || '', mine: true, change: '', because: '', added: a.made || Date.now() };
      // "Aricha - Iced Bright v2" belongs to "Aricha - Iced Bright", also when it was made somewhere else.
      const numbered = Number(/\sv(\d+)$/i.exec(a.name)?.[1]) || 0, family = numbered > 1 && all.find(([, v]) => base(v.name) === base(a.name));
      if (family) { version.n = numbered; family[0].versions.push(version); family[0].versions.sort((x, y) => x.n - y.n); all.push([family[0], version]); continue; }
      const c = coffeeFor(a.name), r = { id: version.id, coffee: c?.id || null, title: '', style: styleOf(a.name), color: a.color || 'slate', verdict: 0, from: 'xbloom', versions: [version], added: version.added };
      d.recipes[r.id] = r; all.push([r, version]);
    }
    if (!list.whole) return;
    // Deleted in xBloom. What only came from there goes as well. What was made or rated here stays, and opening it adds it again.
    for (const [r, v] of all) {
      if (!v.mine || !v.xbId || seen.has(v.xbId)) continue;
      forgetMade(v.id);
      if (theirs(d, r)) { v.xbId = null; v.xbBy = null; v.link = ''; v.mine = false; } else { r.versions = r.versions.filter(x => x !== v); if (!r.versions.length) delete d.recipes[r.id]; }
    }
  });
  return undo;
}
/** A version got its number in xBloom. */
export const numbered = (versionId, xbId, xbBy) => change(d => { for (const r of values(d.recipes)) for (const v of r.versions) if (v.id === versionId) Object.assign(v, { xbId: whole(xbId), xbBy: whole(xbBy), mine: true }); });

// ---------------------------------------------------------------- what comes from the finder
/** Takes in a packet. Running it twice changes nothing: ids stay the same, and what was changed here wins. */
export async function takeIn(p) {
  const got = { coffees: [], recipes: [], cups: 0, had: 0, bags: 0, again: null };
  const pictures = [];
  change(d => {
    if (p.finder) d.prefs.finder = p.finder;
    for (const c of p.coffees) {
      const { photo, size, price, cur, roastDate, own, again, fixed, added, color: hue, ...facts } = c, had = d.coffees[c.id] || values(d.coffees).find(x => own && `h-${hash(x.id)}` === own) || values(d.coffees).find(x => x.name.toLowerCase() === c.name.toLowerCase() && (x.roaster || '').toLowerCase() === c.roaster.toLowerCase());
      if (photo) pictures.push([had?.id || c.id, photo]);
      if (had) {
        // What stands here stays and gaps are filled in, unless somebody corrected it over there later than here.
        const later = fixed > (had.fixed || 0);
        for (const [k, v] of Object.entries(facts)) if (k !== 'id' && v?.length && (later || !had[k]?.length)) had[k] = v;
        if (later) had.fixed = fixed;
        had.color = ownColour(d, had.notes, hue, had.id);
        if (again && had.bags.some(b => b.id === `s${again}`)) { /* that bag is here already */ } else if (again) {
          const was = had.bags.at(-1);
          had.bags = [...had.bags, newBag(`s${again}`, { size: size || was?.size || null, price: price || null, cur, roast: roastDate, state: had.bags.some(b => b.state === 'open') ? 'sealed' : 'open' })];
          had.wish = had.noWish = false; got.bags++; got.again = had.id;
        } else if (roastDate && had.bags[0]) had.bags[0].roast ||= roastDate;   // the bag that was in the picture, and no later one
        if (photo) had.photo = true;
        if (p.finder && had.id !== c.id) had.found = c.id;
        c.as = had.id; got.had++;
        continue;
      }
      const bag = newBag(again ? `s${again}` : newId(), { size, price, cur, roast: roastDate, state: 'open', opened: null });
      d.coffees[c.id] = { ...facts, from: 'claude', photo: Boolean(photo), color: ownColour(d, c.notes, hue), verdict: 0, memo: '', wish: false, added: added || Date.now(), bags: [bag], ...(fixed ? { fixed } : {}) };
      got.coffees.push(c.id);
    }
    const placeOf = id => p.coffees.find(c => c.id === id)?.as || (d.coffees[id] ? id : null);
    // What Claude improved only knows the short number of the version it began with: "h-1234567".
    const home = id => { if (!id) return null; for (const r of values(d.recipes)) { const v = r.versions.find(x => x.id === id || `h-${hash(x.id)}` === id); if (v) return [r, v]; } return null; };
    for (const r of [...p.recipes].sort((a, b) => (a.added || 0) - (b.added || 0))) {
      const { id, coffee, parent, title, style, color, fav, goal, why, best, expect, tip, based, basis, as, maker, name, added, change: what, because, roaster: _r, coffee: _c, ...v } = r;
      if (home(id) || d.recipes[id]) { got.had++; continue; }
      const version = { id, n: 1, name, ...v, xbId: r.xbId, xbBy: r.xbBy, link: r.link, change: what || '', because: because || '', added: added || Date.now() };
      // The account may have shown it before: then its ratings move over to the one with the reasons.
      const twin = values(d.recipes).flatMap(x => x.versions.map(y => [x, y])).find(([, y]) => (r.xbId && y.xbId === r.xbId) || (y.name.trim().toLowerCase() === name.trim().toLowerCase() && brew(y) === brew(version)));
      if (twin) { Object.assign(version, { xbId: twin[1].xbId || version.xbId, xbBy: twin[1].xbBy || version.xbBy, link: twin[1].link || version.link, mine: twin[1].mine }); }
      const family = parent && home(parent)?.[0];
      if (family) {
        version.n = Math.max(...family.versions.map(x => x.n)) + 1;
        if (/^h-/.test(parent)) { version.name = nameFor(family, version.n); version.bypass ??= home(parent)[1].bypass ?? null; }
        // The newest one is the next to brew.
        family.versions.push(version); family.pick = null;
      } else {
        d.recipes[id] = { id, coffee: placeOf(coffee), title, style, color, verdict: fav ? 1 : 0, from: 'claude', goal, why, best, expect, tip, based, basis, as, maker, versions: [version], added: version.added };
      }
      const now = family?.id || id;
      if (twin) {
        for (const c of values(d.cups)) if (c.version === twin[1].id) { c.version = id; c.recipe = now; c.coffee ||= d.recipes[now].coffee; }
        if (twin[0].versions.length > 1) twin[0].versions = twin[0].versions.filter(x => x !== twin[1]); else { d.recipes[now].verdict ||= twin[0].verdict || 0; delete d.recipes[twin[0].id]; }
      }
      if (!got.recipes.includes(now)) got.recipes.push(now);
    }
    for (const c of p.cups) {
      const [r, v] = home(c.recipe) || [], id = `f${c.at}`;
      if (!r || d.cups[id] || values(d.cups).some(x => x.version === v.id && Math.abs(x.at - c.at) < 6e4)) continue;
      // Cups from before the bag was counted here have no bag, so they are not taken off its weight.
      d.cups[id] = { id, at: c.at, recipe: r.id, version: v.id, coffee: r.coffee, bag: null, dose: v.dose, stars: c.stars, tastes: c.tastes.filter(t => t !== 'good'), note: c.note, sure: true };
      got.cups++;
    }
  });
  for (const [id, dataUrl] of pictures) {
    if (photos.url(id)) continue;
    try { const [head, body] = dataUrl.split(','), bytes = Uint8Array.from(atob(body), c => c.charCodeAt(0)); await photos.put(id, new Blob([bytes], { type: /data:([^;]+)/.exec(head)[1] })); } catch { /* the drawn bag stands in */ }
  }
  return got;
}

// ---------------------------------------------------------------- cups
/** Logs a cup and takes it off its bag. Where the open bag has to be empty by now, or there is none, the next one is opened. Gives back its id. */
export function addCup({ at = Date.now(), recipe, version, coffee, dose, stars = null, tastes = [], note = '', sure = true, brew: record = null, id = `c${at}` }) {
  change(d => {
    const r = d.recipes[recipe], v = r?.versions.find(x => x.id === version) || (r && current(r)), c = d.coffees[coffee ?? r?.coffee] || null, much = dose || v?.dose || d.prefs.dose, bag = pouring(c, c && cupsOf.coffee(c.id), much);
    if (bag?.state === 'sealed') c.bags = c.bags.map(b => (b.id === bag.id ? setState(b, 'open', at) : b.state === 'open' ? setState(b, 'done', at) : b));
    d.cups[id] = { id, at, recipe: r?.id || null, version: v?.id || null, coffee: c?.id || null, bag: bag?.id || null, dose: much, stars, tastes, note, sure, ...(record ? { brew: record } : {}) };
  });
  return id;
}
export const editCup = (id, fields) => change(d => { if (d.cups[id]) d.cups[id] = { ...d.cups[id], ...fields }; });
export const dropCup = id => change(d => { delete d.cups[id]; });

/** Changes one bag of a coffee. `make` gets the bag and gives back a new one. */
export const editBag = (coffeeId, bagId, make) => change(d => { const c = d.coffees[coffeeId]; if (c) c.bags = c.bags.map(b => (b.id === bagId ? make(b) : b)); });
export const level = (coffeeId, bagId, grams) => editBag(coffeeId, bagId, b => setLevel(b, grams));

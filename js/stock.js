// What is at home: grams left, how long they last, how fresh they are. Only sums, nothing of the page.
//
// A coffee has bags. A bag is { id, size, price, state, level: { g, at }, roast, opened, frozen, cold, added, done }:
//   state   'sealed' | 'open' | 'frozen' | 'done'
//   level   what was in it when somebody last looked. Every cup brewed from it since then is taken off.
//   roast   YYYY-MM-DD, or ''
//   cold    milliseconds it has spent in the freezer before, `frozen` when it went in this time

import { sum } from './recipe.js';

export const DAY = 864e5;
/** Midnight of a local day, so that "days ago" counts nights and not hours. */
export const dayOf = ms => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
export const daysBetween = (a, b) => Math.round((dayOf(b) - dayOf(a)) / DAY);
/** A stored YYYY-MM-DD as the start of that local day, or null. */
export const dateOf = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]).getTime() : null; };
export const isoDay = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ---------------------------------------------------------------- grams
/** Grams left in one bag, or null while nobody has said how big it is. */
export function left(bag, cups) {
  if (!bag?.level) return null;
  return Math.max(0, bag.level.g - sum(cups.filter(c => c.bag === bag.id && c.at > bag.level.at).map(c => c.dose || 0)));
}
/** Everything about a coffee's bags in one go. `cups` are the cups brewed with this coffee. */
export function stock(coffee, cups, dose = 15) {
  const bags = (coffee.bags || []).map(b => ({ ...b, left: b.state === 'done' ? 0 : left(b, cups) }));
  const home = bags.filter(b => b.state !== 'done'), known = home.filter(b => b.left != null);
  const grams = known.length ? sum(known.map(b => b.left)) : null, size = sum(known.map(b => Math.max(b.size || 0, b.level.g)));
  const usual = cups.length ? sum(cups.slice(-6).map(c => c.dose || dose)) / Math.min(6, cups.length) : dose;
  const open = home.find(b => b.state === 'open') || null, now = open || (home.length === 1 ? home[0] : null), short = g => g != null && g + 0.5 < usual;
  return {
    bags, home, open, next: home.find(b => b.state === 'sealed') || null, frozen: home.filter(b => b.state === 'frozen'),
    here: home.length > 0, grams, size, full: size ? Math.min(1, grams / size) : 0,
    cups: grams == null ? null : Math.floor((grams + 0.5) / usual), dose: usual,
    // `empty`: by the count, the bag in use has too little left for another cup. `out`: so have all of them together.
    empty: Boolean(now) && short(now.left), out: home.length > 0 && known.length === home.length && short(grams),
  };
}
/**
 * The bag that the next cup comes from: the open one, else the first sealed one. With the coffee's `cups` it sees as well when the open bag
 * has to be empty by now, and goes on with the next one.
 */
export function pouring(coffee, cups = null, dose = 15) {
  const home = (coffee?.bags || []).filter(b => b.state !== 'done'), open = home.find(b => b.state === 'open'), next = home.find(b => b.state === 'sealed'), rest = open && cups ? left(open, cups) : null;
  return (next && rest != null && rest < dose * 0.55 ? next : open || next || home[0]) || null;
}
/** Whether a cup still counts in what is left in its bag. Setting the level anew starts the count again. */
export const counts = (bag, cup) => Boolean(bag?.level && bag.state !== 'done' && cup.bag === bag.id && cup.at > bag.level.at);

/** Grams a day over the last four weeks, or null while there is too little to go by. */
export function pace(cups, now = Date.now()) {
  const recent = cups.filter(c => now - c.at < 28 * DAY);
  if (recent.length < 3) return null;
  const span = Math.min(28, Math.max(5, (now - Math.min(...recent.map(c => c.at))) / DAY + 0.5));
  return sum(recent.map(c => c.dose || 15)) / span;
}
/** For how many days something lasts at this pace. */
export const lasts = (grams, perDay) => (grams == null || !perDay ? null : grams / perDay);

/**
 * How an open bag went down, for a small chart: { past: [[x, y], …], next: [x, y] | null, from, to }, all from 0 to 1.
 * x is the time from opening it to when it will be empty at this pace, y how full it was. Null while there is nothing to see.
 */
export function fall(bag, cups, perDay, now = Date.now()) {
  if (!bag?.level || bag.state !== 'open') return null;
  const own = cups.filter(c => c.bag === bag.id).sort((a, b) => a.at - b.at), g = left(bag, cups), size = Math.max(bag.size || 0, bag.level.g), start = Math.min(bag.opened || Infinity, bag.level.at, own[0]?.at ?? Infinity);
  if (!own.length || !size || now - start < DAY) return null;
  const end = perDay && g > 0 ? now + g / perDay * DAY : now, x = t => (t - start) / Math.max(1, end - start), past = [[0, 1]];
  let is = size, looked = false;
  for (const c of [...own, { at: now, dose: 0 }]) {
    if (!looked && c.at > bag.level.at) { looked = true; if (bag.level.at > start) past.push([x(bag.level.at), bag.level.g / size]); is = bag.level.g; }
    is = Math.max(0, is - (c.dose || 0)); past.push([x(c.at), is / size]);
  }
  return { past, next: end > now ? [1, 0] : null, from: start, to: end };
}

// ---------------------------------------------------------------- freshness
// Days after roasting: [ready, best until]. Lighter roasts need longer and keep longer. A bag that does not say is most likely a lighter one.
const DAYS = { light: [11, 42], 'medium-light': [9, 35], medium: [7, 28], 'medium-dark': [5, 21], dark: [4, 15] };
/** From which day after roasting a coffee is at its best, and until which one. When it is ready, the roaster's own word counts first. */
export function windowOf(coffee) {
  const said = Array.isArray(coffee.rest) && coffee.rest[0] > 0 ? coffee.rest : null, [ready, until] = DAYS[coffee.roast] || [8, 35];
  const from = said ? said[0] : ready;
  return { from, to: Math.max(from + 14, until, said?.[1] || 0), old: 84, said: Boolean(said) };
}
/** How old the beans are in days, without the time they spent frozen. Null without a roast date. */
export function age(bag, now = Date.now()) {
  const roast = dateOf(bag?.roast);
  if (roast == null) return null;
  const cold = (bag.cold || 0) + (bag.state === 'frozen' && bag.frozen ? now - bag.frozen : 0);
  return Math.max(0, daysBetween(roast, now) - Math.round(cold / DAY));
}
/**
 * How fresh a bag is: { state, days, at, from, to }. States: 'rest' (too fresh), 'peak', 'fade' (drink soon), 'old', 'frozen', and '' when it cannot be told.
 * `turn` is how many days are left in this state.
 */
export function freshness(coffee, bag, now = Date.now()) {
  if (!bag) return { state: '' };
  const days = age(bag, now), w = windowOf(coffee), opened = bag.opened ? daysBetween(bag.opened, now) : null;
  if (bag.state === 'frozen') return { state: 'frozen', days, ...w };
  if (days == null) return { state: opened != null && opened > 35 ? 'fade' : '', days: null, opened, open: bag.state === 'open', ...w };
  // An open bag loses its best sooner than a sealed one.
  const to = opened != null ? Math.max(w.from + 7, Math.min(w.to, days - opened + 30)) : w.to;
  const state = days < w.from ? 'rest' : days <= to ? 'peak' : days <= w.old ? 'fade' : 'old';
  return { state, days, opened, ...w, to, turn: state === 'rest' ? w.from - days : state === 'peak' ? to - days : null };
}
const FRESH = {
  rest: f => `Rests ${f.turn} more ${f.turn === 1 ? 'day' : 'days'}`, peak: f => (f.turn <= 3 ? 'Best right now' : 'At its best'),
  fade: () => 'Drink soon', old: () => 'Past its best', frozen: () => 'Frozen',
};
export const freshText = f => FRESH[f.state]?.(f) || (f.opened != null ? (f.opened < 1 ? 'Opened today' : `Open for ${f.opened} ${f.opened === 1 ? 'day' : 'days'}`) : f.open ? 'Open' : '');

/** What to drink first: the open bag that loses its best soonest, when there is a choice. */
export function useFirst(list, now = Date.now()) {
  const rows = list.filter(x => x.stock.here && !x.stock.out).map(x => ({ x, f: freshness(x.coffee, x.stock.open || x.stock.next, now) })).filter(({ f }) => ['peak', 'fade', 'old'].includes(f.state));
  if (rows.length < 2) return null;
  const rank = ({ x, f }) => (f.days - f.to) * 1000 + (x.stock.open ? 1 : 0) * 400;
  const best = rows.sort((a, b) => rank(b) - rank(a))[0];
  return best.f.state === 'fade' || best.f.state === 'old' || best.f.turn <= 10 ? best.x : null;
}
/** What a cup costs, or null. */
export const perCup = (bag, dose = 15) => (bag?.price > 0 && bag.size > 0 ? bag.price / bag.size * dose : null);

// ---------------------------------------------------------------- changing a bag. Each gives back a new one.
// `opened`: null for a bag that is open, but nobody knows since when.
export const newBag = (id, { size = null, roast = '', price = null, cur = '', state = 'sealed', g = size, at = Date.now(), opened = at } = {}) => ({
  id, size, price, cur, roast, state, level: g == null ? null : { g, at }, opened: state === 'open' ? opened : null, frozen: state === 'frozen' ? at : null, cold: 0, added: at, done: null,
});
export function setState(bag, state, now = Date.now()) {
  const next = { ...bag, state };
  if (bag.state === 'frozen' && state !== 'frozen') { next.cold = (bag.cold || 0) + (now - (bag.frozen || now)); next.frozen = null; }
  if (state === 'frozen' && bag.state !== 'frozen') next.frozen = now;
  if (state === 'open' && !bag.opened) next.opened = now;
  next.done = state === 'done' ? now : null;
  return next;
}
export const setLevel = (bag, g, now = Date.now()) => ({ ...bag, size: bag.size || g, level: { g: Math.max(0, Math.round(g)), at: now } });

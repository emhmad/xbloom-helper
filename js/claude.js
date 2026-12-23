// The way to the recipe finder in Claude, and what it is told: which beans it is about, and how recent recipes turned out.
// An address there may carry 128 letters at most, so all of it travels as a short code.

import { data, recipes, cups, cupsOf, average, verdict, coffees, current, titleOf, called, lastUse, bestOf } from './store.js';
import { likes, tasteCode, helpCode, hash } from './taste.js';
import { leaning } from './tune.js';
import { toBase64Url } from './recipe.js';

export const finder = () => (/^https:\/\/claude\.ai\/[\w/-]+$/.test(data.prefs.finder || '') ? data.prefs.finder : '');

/** Likes and dislikes. Every coffee counts once, by the best cup it gave: the tries on the way there say nothing against its origin. */
export function profile() {
  const rows = coffees().map(c => ({ stars: bestOf(c), coffee: c })).filter(x => x.stars);
  return likes(rows, coffees().filter(c => c.verdict).map(c => ({ coffee: c, verdict: c.verdict })));
}
/** Recipes that were improved, with their first and their best version. */
const families = () => recipes().filter(r => r.versions.length > 1).map(r => {
  const score = v => average(cupsOf.version(v.id)), best = r.versions.reduce((a, b) => (score(b) >= score(a) ? b : a));
  return { style: r.style, first: r.versions[0], best: score(best) ? best : null, stars: score(best), at: lastUse(r) };
}).sort((a, b) => a.at - b.at);

function code(room) {
  const rated = recipes().filter(r => cupsOf.recipe(r.id).some(c => c.stars) || r.verdict).sort((a, b) => lastUse(b) - lastUse(a)).map(r => {
    const v = current(r), own = cupsOf.version(v.id).filter(c => c.stars), all = own.length ? own : cupsOf.recipe(r.id).filter(c => c.stars);
    return { id: r.id, stars: average(all), verdict: verdict(r), tastes: all[0]?.tastes || [], grind: v.grind, versions: r.versions.length };
  });
  const f = families();
  return tasteCode(profile(), { cups: cups().filter(c => c.stars).length, iced: leaning(f, 'iced'), hot: leaning(f, 'hot'), rated }, room);
}
/** The finder's address. With a coffee it opens right there: one that came from the finder by its number, any other by its name and
 * its short number here, so that what comes back finds it. */
export function finderLink(coffee) {
  const to = finder();
  if (!to) return '';
  if (!coffee) return `${to}#t1.${code(125)}`;
  const id = coffee.found || (coffee.from === 'claude' && coffee.id);
  if (id) return `${to}#b1.${id}.${code(124 - id.length)}`;
  // The roaster goes along whole or not at all: half of its name would be another one.
  const own = hash(coffee.id).toString(36), both = toBase64Url(`${coffee.name}\n${coffee.roaster}`);
  let words = coffee.name, name = coffee.roaster && both.length <= 76 ? both : toBase64Url(words);
  while (name.length > 76) { words = [...words].slice(0, -1).join(''); name = toBase64Url(words); }
  return `${to}#n1.${own}.${name}.${code(123 - own.length - name.length)}`;
}
/** The finder's address for a second opinion on one version. */
export const helpLink = (r, v, cup) => (finder() ? `${finder()}#${helpCode({ ...v, style: r.style }, [data.coffees[r.coffee] && called(data.coffees[r.coffee]), titleOf(r)].filter(Boolean).join(' · '), cup)}` : '');

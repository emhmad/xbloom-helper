// Fine-tuning: from how a cup tasted to the next version of its recipe. One change at a time, so the next cup tells whether it helped.
//
// The rules come from the brewing guides that several open-source xBloom projects agree on (credited in README.md):
// a small step when the cup was nearly right and a larger one when it was not, never more than 4 on the grinder, 2 °C or 1.0 of ratio.
// The same complaint again without getting better: another lever. The opposite complaint: half the way back.

import { RANGE, snap, balance, waterOf, plain } from './recipe.js';

/** What can be off, and what can be right. The words on the buttons. */
export const OFF = { sour: 'Sour', bitter: 'Bitter', dry: 'Dry', weak: 'Weak', strong: 'Too strong', flat: 'Flat', muddy: 'Muddy', boozy: 'Boozy' };
export const GOOD = { sweet: 'Sweet', juicy: 'Juicy', floral: 'Floral', clean: 'Clean', full: 'Full' };
export const WORDS = { ...OFF, ...GOOD };
export const STARS = ['', 'Bad', 'Meh', 'Okay', 'Good', 'Spot on'];
export const isOff = t => t in OFF;

// Which way the grind should go for a complaint: 1 coarser, -1 finer. The others say nothing about it.
const WAY = { bitter: 1, dry: 1, muddy: 1, boozy: 1, sour: -1, flat: -1 };
const LIMIT = { grind: [30, 76], heat: [84, 95], ratio: { hot: [12, 19], iced: [7, 14] } };

// ---------------------------------------------------------------- numbers that hang together
/** Another ratio. The bloom stays as it is: the change goes into the pours after it. */
export function withRatio(r, ratio) {
  const bloom = r.pours[0].ml, target = Math.round(r.dose * ratio), rest = waterOf(r) - bloom;
  return { ratio, pours: balance(rest > 0 && target > bloom + r.pours.length * 5 ? r.pours.map((p, i) => (i ? { ...p, ml: Math.round(p.ml * (target - bloom) / rest) } : p)) : r.pours, r.dose, ratio) };
}
/** More or less coffee at the same strength: every pour changes with it, and so does the ice. */
export const withDose = (r, dose) => ({ dose, pours: balance(r.pours.map(p => ({ ...p, ml: Math.round(p.ml * dose / r.dose) })), dose, r.ratio), ...(r.ice ? { ice: snap(r.ice * dose / r.dose, RANGE.ice) } : {}) });

// ---------------------------------------------------------------- the levers. Each gives back { change, lever, set } or null when it is at its end.
const hottest = r => Math.max(...r.pours.map(p => (p.temp > 20 && p.temp < 98 ? p.temp : 0)));
const levers = {
  grind(r, by) {
    if (r.grind == null) return null;
    // A recipe that lies outside of the usual range already moves on from where it is.
    const to = Math.min(Math.max(LIMIT.grind[1], r.grind), Math.max(Math.min(LIMIT.grind[0], r.grind), r.grind + by));
    return to === r.grind || Math.sign(to - r.grind) !== Math.sign(by) ? null : { lever: 'grind', change: `Grind ${r.grind} → ${to}`, set: { grind: to } };
  },
  /** `which`: 'all', 'first' (the first two pours) or 'last'. */
  heat(r, by, which = 'all') {
    const on = i => which === 'all' || (which === 'first' ? i < 2 : i === r.pours.length - 1);
    let moved = false;
    const pours = r.pours.map((p, i) => {
      if (!on(i) || p.temp == null || p.temp <= 20 || p.temp >= 98) return p;
      const temp = Math.min(LIMIT.heat[1], Math.max(Math.min(LIMIT.heat[0], p.temp), p.temp + by));
      if (temp !== p.temp) moved = true;
      return { ...p, temp };
    });
    if (!moved) return null;
    const words = { all: 'All pours', first: 'First two pours', last: 'Last pour' }[which];
    return { lever: 'heat', change: `${words} ${Math.abs(by)} °C ${by > 0 ? 'hotter' : 'cooler'}`, set: { pours } };
  },
  ratio(r, by) {
    if (!r.ratio || !r.pours?.length) return null;
    const [lo, hi] = LIMIT.ratio[r.style === 'iced' ? 'iced' : 'hot'], to = snap(r.ratio + by, RANGE.ratio);
    if (to === r.ratio || (by < 0 ? to < lo : to > hi)) return null;
    return { lever: 'ratio', change: `1:${plain(r.ratio)} → 1:${plain(to)}`, set: withRatio(r, to) };
  },
  ice(r, by) {
    if (!r.ice) return null;
    const to = snap(r.ice + by, [0, 200, 5]);
    return to === r.ice || to < 40 ? null : { lever: 'ice', change: `${r.ice} g → ${to} g ice`, set: { ice: to }, same: true };
  },
  bloom(r, by) {
    const p = r.pours[0], to = Math.min(50, (p.pause || 0) + by);
    return to <= (p.pause || 0) ? null : { lever: 'bloom', change: `Bloom rest ${p.pause || 0} → ${to} s`, set: { pours: r.pours.map((x, i) => (i ? x : { ...x, pause: to })) } };
  },
  /** Fewer shakes: only the one after the bloom stays. */
  calm(r) {
    const later = r.pours.some((p, i) => i && p.shake && p.shake !== 'none');
    if (later) return { lever: 'shake', change: 'No shaking after the bloom', set: { pours: r.pours.map((p, i) => (i ? { ...p, shake: 'none' } : p)) } };
    return null;
  },
  /** Everything that helps the water find all of the coffee: spiral pours, one shake after the bloom, a longer bloom. */
  even(r) {
    const pours = r.pours.map((p, i) => ({ ...p, pattern: p.pattern === 'centered' ? 'spiral' : p.pattern, ...(i ? {} : { shake: p.shake === 'before' || p.shake === 'both' ? 'both' : 'after', pause: Math.max(40, p.pause || 0) }) }));
    if (JSON.stringify(pours) === JSON.stringify(r.pours)) return null;
    return { lever: 'even', change: 'Spread the water more evenly', set: { pours } };
  },
  rpm(r, by) {
    const to = r.rpm == null ? null : snap(r.rpm + by, RANGE.rpm);
    return to == null || to === r.rpm ? null : { lever: 'rpm', change: `Grinder ${r.rpm} → ${to} rpm`, set: { rpm: to } };
  },
};
/** Two changes that only make sense together. */
const both = (a, b) => (a && b ? { lever: `${a.lever}+${b.lever}`, change: `${a.change}, ${b.change[0].toLowerCase()}${b.change.slice(1)}`, set: { ...a.set, ...b.set } } : a || b);

const WHY = {
  sour: { grind: 'Finer grounds give up more sweetness, which rounds off the sharpness.', heat: 'Hotter water at the start dissolves more sweetness.', bloom: 'A longer bloom lets the water reach all of the coffee.' },
  bitter: { grind: 'Coarser grounds give up less, which takes the harsh end off.', heat: 'Cooler water at the end pulls out less of what tastes harsh.', ratio: 'Less water means less is washed out at the end.' },
  dry: { shake: 'Shaking late stirs up fine particles, and those make a cup dry.', grind: 'Coarser grounds give up less of what dries the mouth.', heat: 'A cooler last pour leaves the drying part behind.' },
  weak: { ratio: 'Less water through the same coffee makes a fuller cup.', ice: 'Less ice means less melted water in the glass.', rpm: 'A slower grinder gives more body.', grind: 'Finer grounds give up more.' },
  strong: { ratio: 'More water through the same coffee opens the cup up.', ice: 'A little more ice thins it out. The settings in xBloom stay the same.', rpm: 'A faster grinder gives a lighter, clearer cup.' },
  muddy: { grind: 'Coarser grounds let the water through and keep the cup clear.', rpm: 'A faster grinder gives a clearer cup.', shake: 'Less shaking keeps the fine particles where they are.' },
  flat: { grind: 'A little finer brings the flavour forward.', heat: 'One degree hotter wakes the flavour up.', bloom: 'A longer bloom gives the flavour a better start.' },
  boozy: { heat: 'Cooler water holds back the fermented side.', grind: 'Coarser grounds hold back the fermented side.', shake: 'Less shaking keeps it gentle.' },
};

/** The levers to try for what was off, the best first. `clear`: more than a little off. */
function plan(r, tastes, clear) {
  const { grind, heat, ratio, ice, bloom, calm, even, rpm } = levers, has = (...t) => t.every(x => tastes.includes(x)), g = clear ? 4 : 2, w = clear ? 1 : 0.5, iced = r.style === 'iced';
  const say = (why, ...list) => list.map(x => x && { ...x, why: typeof why === 'string' ? why : why[x.lever.split('+')[0]] || why.grind || '' });
  if (has('sour', 'bitter')) return say('Sour and bitter together means that the water ran past part of the coffee. That is about how it is poured, not about the grind.', even(r), grind(r, clear ? 3 : 2), bloom(r, 8));
  if (has('bitter', 'weak')) return say('Too much water went through the coffee: a little coarser and less water gives more body without the harshness.', both(grind(r, 2), ratio(r, -1)), grind(r, g), ratio(r, -w));
  if (has('sour', 'strong')) return say('A little more water, through slightly finer grounds, balances a cup that is strong and sharp.', both(grind(r, -2), ratio(r, 0.5)), ratio(r, w), grind(r, -g));
  if (has('sour', 'muddy')) return say('Hotter water for the sharpness, and a faster grinder to clear it up.', both(heat(r, 2, 'first'), rpm(r, 10)), rpm(r, 10), heat(r, 2));
  if (has('weak', 'muddy')) return say('Coarser grounds clear it up. The amount of water stays, so you can taste what it did.', grind(r, 3), rpm(r, -10));
  if (has('sour', 'weak')) return say('Finer grounds give up more, which helps against both.', grind(r, -g), heat(r, clear ? 2 : 1, 'first'), ratio(r, -w));
  if (has('bitter', 'strong')) return say('Coarser grounds give up less, which helps against both.', grind(r, g), ratio(r, w), heat(r, -2, 'last'));
  const one = ['boozy', 'dry', 'bitter', 'sour', 'muddy', 'weak', 'strong', 'flat'].find(t => tastes.includes(t));
  const why = WHY[one];
  return {
    sour: () => say(why, grind(r, -g), heat(r, clear ? 2 : 1, 'first'), bloom(r, 5)),
    bitter: () => say(why, grind(r, g), heat(r, -2, 'last'), heat(r, -2)),
    dry: () => say(why, calm(r), grind(r, g), heat(r, -2, 'last')),
    weak: () => (iced ? say(why, ice(r, clear ? -15 : -10), ratio(r, -w), grind(r, -2)) : say(why, ratio(r, -w), rpm(r, -10), grind(r, -2))),
    strong: () => (iced ? say(why, ice(r, clear ? 20 : 10), ratio(r, w), rpm(r, 10)) : say(why, ratio(r, w), rpm(r, 10))),
    muddy: () => say(why, grind(r, g), rpm(r, 10), calm(r)),
    flat: () => say(why, grind(r, clear ? -2 : -1), heat(r, 1), bloom(r, 5)),
    boozy: () => say(why, heat(r, -2), grind(r, g), calm(r)),
  }[one]?.() || [];
}

/**
 * What to change next. `r` is the version that was brewed, with its style. `cup` is { stars, tastes }. `trail` holds the versions before it with what
 * was said about them, the oldest first: [{ version, stars, tastes }]. `age` is how many days ago the beans were roasted, if that is known.
 * Gives back { done } when nothing should change, { ask } when a word on the taste is missing, or { list, hint } with the best change first.
 */
export function next(r, cup, trail = [], { age = null, old = null } = {}) {
  const tastes = (cup.tastes || []).filter(isOff), stars = cup.stars || 0;
  if (!tastes.length) return stars >= 4 ? { done: true } : { ask: true };
  const clear = stars > 0 && stars <= 3;
  let list = plan(r, tastes, clear).filter(Boolean);

  // Cups before this one say on which side of the right grind they were.
  const way = tastes.map(t => WAY[t]).filter(Boolean), grinds = trail.filter(t => t.version.grind != null).map(t => ({ g: t.version.grind, way: t.tastes.filter(isOff).map(x => WAY[x]).filter(Boolean) }));
  if (way.length && way.every(w => w === way[0]) && r.grind != null) {
    const other = grinds.filter(t => t.way.length && t.way.every(w => w === -way[0]) && (way[0] > 0 ? t.g > r.grind : t.g < r.grind)).map(t => t.g);
    if (other.length) {
      const wall = way[0] > 0 ? Math.min(...other) : Math.max(...other), middle = Math.round((r.grind + wall) / 2);
      list = list.filter(x => x.lever !== 'grind');
      if (middle !== r.grind && middle !== wall) list.unshift({ lever: 'grind', change: `Grind ${r.grind} → ${middle}`, set: { grind: middle }, why: `Grind ${wall} went too far the other way, so the right one lies in between.`, between: true });
    }
  }
  // The same complaint again, and no better than before: this lever does not do it, so another one gets its turn.
  const last = trail.at(-1), same = last && last.tastes.some(t => tastes.includes(t));
  if (same && stars && last.stars && stars <= last.stars && list.length > 1 && !list[0].between) {
    const tried = changedLever(last.version, r);
    if (tried && list[0].lever.split('+')[0] === tried) { const [first, ...rest] = list; list = [...rest.map((x, i) => (i ? x : { ...x, why: `${x.why} The last change did not help, so this tries something else.` })), first]; }
  }
  if (!list.length) return { list: [], hint: 'This recipe is as far as it goes in that direction. Another recipe may suit these beans better.' };
  const tries = trail.length + 1;
  const hint = age != null && age < 7 && tastes.some(t => t === 'sour' || t === 'flat') ? `The beans are only ${age} ${age === 1 ? 'day' : 'days'} old. They may taste rounder by themselves in a few days.`
    : age != null && old != null && age > old && tastes.some(t => t === 'flat' || t === 'weak') ? 'These beans are past their best, so part of the flavour is gone for good.'
    : tries > 3 && stars && stars < 4 ? 'Several tries and still not right. Perhaps another recipe suits these beans better.' : '';
  return { list: list.map(x => ({ ...x, recipe: { ...r, ...x.set } })), hint };
}
/** The setting in which two versions differ most, as the name of its lever. */
function changedLever(a, b) {
  if (!a || !b) return '';
  if (a.grind !== b.grind) return 'grind';
  if (a.ratio !== b.ratio) return 'ratio';
  if (a.ice !== b.ice) return 'ice';
  if (a.rpm !== b.rpm) return 'rpm';
  if (hottest(a) !== hottest(b) || a.pours.some((p, i) => p.temp !== b.pours[i]?.temp)) return 'heat';
  if (a.pours[0]?.pause !== b.pours[0]?.pause) return 'bloom';
  return a.pours.some((p, i) => p.shake !== b.pours[i]?.shake) ? 'shake' : '';
}
/** Everything that differs between two versions, as short lines, what matters most first: "Grind 55 → 57". */
export function differences(a, b) {
  const out = [], put = (name, x, y, unit = '') => { if (x !== y && (x != null || y != null)) out.push(`${name} ${x ?? '–'} → ${y ?? '–'}${unit}`); };
  put('Dose', a.dose, b.dose, ' g'); put('Grind', a.grind, b.grind); if (a.ratio !== b.ratio) out.push(`1:${plain(a.ratio)} → 1:${plain(b.ratio)}`); put('Ice', a.ice, b.ice, ' g'); put('Grinder', a.rpm, b.rpm, ' rpm');
  const pairs = a.pours.length === b.pours.length ? b.pours.map((p, i) => [a.pours[i], p]) : [], heat = pairs.map(([x, y]) => (y.temp ?? 0) - (x.temp ?? 0));
  if (heat.some(Boolean)) {
    const by = heat.find(Boolean), degrees = `${Math.abs(by)} °C ${by > 0 ? 'hotter' : 'cooler'}`;
    out.push(heat.every(h => h === by) ? `All pours ${degrees}` : heat.filter(Boolean).length === 1 && heat.at(-1) ? `Last pour ${degrees}` : heat.every(h => h * by >= 0) ? (by > 0 ? 'Hotter pours' : 'Cooler pours') : 'Other temperatures');
  }
  if (!pairs.length) out.push(`${a.pours.length} → ${b.pours.length} pours`);
  if (a.dose === b.dose) put('Bloom', a.pours[0]?.ml, b.pours[0]?.ml, ' ml');
  put('Bloom rest', a.pours[0]?.pause || 0, b.pours[0]?.pause || 0, ' s');
  // The rest of the pours in a word each. What one of the two does not say is no difference.
  const by = (list, get) => list.map(([x, y]) => (get(x) == null || get(y) == null ? 0 : get(y) - get(x))).filter(Boolean), way = (l, more, less, mixed) => { if (l.length) out.push(l.every(d => d > 0) ? more : l.every(d => d < 0) ? less : mixed); };
  const other = k => pairs.some(([x, y]) => x[k] && y[k] && x[k] !== y[k]), only = k => (new Set(b.pours.map(p => p[k])).size === 1 ? b.pours[0][k] : '');
  way(by(pairs.slice(1), p => p.pause || 0), 'Longer rests', 'Shorter rests', 'Other rests');
  way(by(pairs, p => p.flow), 'Faster pours', 'Slower pours', 'Other pour speeds');
  if (other('pattern')) out.push(only('pattern') ? `${only('pattern')[0].toUpperCase()}${only('pattern').slice(1)} pours` : 'Other pour patterns');
  if (other('shake')) out.push(only('shake') === 'none' ? 'No shaking' : 'Other shakes');
  if (!out.length && pairs.some(([x, y]) => x.ml !== y.ml)) out.push('Water split differently');
  return out;
}
/** Such lines as one: "Grind 52 → 54, last pour 2 °C cooler and 2 more". */
export const inWords = (list, most = 3) => list.slice(0, most).map((d, i) => (i ? d[0].toLowerCase() + d.slice(1) : d)).join(', ') + (list.length > most ? ` and ${list.length - most} more` : '');

/** What the person's own corrections have in common, for new recipes: how much coarser or hotter the good version was than the first. */
export function leaning(families, style) {
  const moved = families.filter(f => f.style === style && f.best && f.first && f.best !== f.first && f.stars >= 4).map(f => ({ grind: (f.best.grind ?? 0) - (f.first.grind ?? 0), heat: hottest(f.best) - hottest(f.first) })).slice(-5);
  if (!moved.length) return null;
  const middle = k => { const l = moved.map(m => m[k]).sort((a, b) => a - b); return l[Math.floor((l.length - 1) / 2)]; };
  // One correction alone could be chance, so it counts for half.
  const part = moved.length === 1 ? 0.5 : 1, grind = Math.max(-6, Math.min(6, Math.round(middle('grind') * part))), heat = Math.max(-2, Math.min(2, Math.round(middle('heat') * part)));
  return grind || heat ? { grind, heat, from: moved.length } : null;
}

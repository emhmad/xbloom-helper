// What the person likes and what they do not, worked out from stars, words and verdicts. And the short code that takes it to the
// recipe finder in Claude: an address there may carry no more than 128 letters. The same file is in both apps.

import { tastesOf, TASTE_NAMES, toBase64Url, sum } from './recipe.js';
import { OFF } from './tune.js';

export const PROCESS = { washed: 'Washed', natural: 'Natural', honey: 'Honey', anaerobic: 'Anaerobic', infused: 'Co-ferment', decaf: 'Decaf' };
const SORTS = { decaf: /decaf/, infused: /co.?ferment|infus/, anaerobic: /anaerobic|carbonic/, honey: /honey|pulped|semi.?wash/, natural: /natural|\bdry\b/, washed: /wash|\bwet\b/ };
export const processesOf = s => Object.keys(SORTS).filter(k => SORTS[k].test(String(s || '').toLowerCase()));
export const PLACES = ['Ethiopia', 'Kenya', 'Colombia', 'Costa Rica', 'Panama', 'Guatemala', 'Honduras', 'El Salvador', 'Nicaragua', 'Brazil', 'Peru', 'Ecuador', 'Rwanda', 'Burundi', 'Indonesia', 'Yemen'];
const placeOf = s => PLACES.find(p => String(s || '').toLowerCase().includes(p.toLowerCase())) || '';

/**
 * Likes and dislikes by origin, process and flavour. `rows` are rated cups as { stars, coffee, style }, `verdicts` coffees as { coffee, verdict }.
 * A single cup proves little, so few cups count for less: the average starts from 3.5. And one coffee alone says nothing about its origin
 * or its process, only about itself: something counts once at least two different coffees have it in common.
 */
export function likes(rows, verdicts = []) {
  const groups = new Map();
  const put = (kind, key, name, stars, coffee, weight = 1) => {
    const id = `${kind}:${key}`, g = groups.get(id) || { kind, key, name, total: 0, n: 0, coffees: new Map() };
    g.total += stars * weight; g.n += weight; g.coffees.set(coffee.id, stars); groups.set(id, g);
  };
  const all = [...rows.filter(r => r.stars && r.coffee).map(r => [r.stars, r.coffee, 1]), ...verdicts.filter(v => v.verdict).map(v => [v.verdict > 0 ? 5 : 1, v.coffee, 1.5])];
  for (const [stars, c, w] of all) {
    for (const p of processesOf(c.process || c.name)) put('process', p, PROCESS[p], stars, c, w);
    const place = placeOf(`${c.origin} ${c.name}`); if (place) put('place', place, place, stars, c, w);
    for (const t of tastesOf(c.notes)) put('taste', t, TASTE_NAMES[t] || t, stars, c, w);
  }
  const share = (g, fits) => [...g.coffees.values()].filter(fits).length / g.coffees.size;
  const list = [...groups.values()].map(g => ({ ...g, coffees: g.coffees.size, average: g.total / g.n, score: (g.total + 3.5 * 1.5) / (g.n + 1.5), good: share(g, s => s >= 4), bad: share(g, s => s <= 2) }));
  // One coffee with it that turned out the other way, among two or three, and nothing can be said yet.
  const sure = list.filter(g => g.coffees > 1);
  return { up: sure.filter(g => g.score >= 3.75 && g.bad < 0.33).sort((a, b) => b.score - a.score || b.n - a.n), down: sure.filter(g => g.score <= 2.9 && g.good < 0.33).sort((a, b) => a.score - b.score), all: list };
}

// ---------------------------------------------------------------- a short code of bits
class Bits {
  constructor(bytes) { this.b = bytes ? [...bytes] : []; this.at = 0; }
  put(v, n) { for (let i = n - 1; i >= 0; i--) { const at = this.at++; if (at % 8 === 0) this.b.push(0); if (Math.floor(v / 2 ** i) % 2) this.b[at >> 3] |= 128 >> (at % 8); } return this; }
  get(n) { let v = 0; for (let i = 0; i < n; i++) { const at = this.at++; v = v * 2 + ((this.b[at >> 3] || 0) & (128 >> (at % 8)) ? 1 : 0); } return v; }
}
const encode = bits => btoa(String.fromCharCode(...bits.b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = s => { try { return new Bits(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))); } catch { return null; } };
/** A recipe's id as a short number, the same in both apps. */
export function hash(id) { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h % 4194303; }
const FAMILIES = Object.keys(TASTE_NAMES), SORT = Object.keys(PROCESS), WORDS = Object.keys(OFF), START = Date.UTC(2026, 0, 1);
const signed = (v, n) => (v < 0 ? v + 2 ** n : v), back = (v, n) => (v >= 2 ** (n - 1) ? v - 2 ** n : v);

/** Taste as a short code for an address. `rated`: [{ id, stars, verdict, tastes, grind, versions }], the latest first. As many go in as `room` letters allow. */
export function tasteCode({ up, down }, { cups = 0, iced = null, hot = null, rated = [] }, room = 125) {
  const b = new Bits(), mark = (kind, key) => (up.some(g => g.kind === kind && g.key === key) ? 1 : down.some(g => g.kind === kind && g.key === key) ? 2 : 0);
  b.put(Math.max(0, Math.min(65535, Math.floor((Date.now() - START) / 864e5))), 16).put(Math.min(255, cups), 8);
  for (const k of FAMILIES) b.put(mark('taste', k), 2);
  for (const k of SORT) b.put(mark('process', k), 2);
  for (const k of PLACES) b.put(mark('place', k), 2);
  for (const l of [iced, hot]) b.put(signed(l?.grind || 0, 4), 4).put(signed(l?.heat || 0, 3), 3);
  for (const r of rated.slice(0, Math.max(0, Math.floor((Math.floor(room * 6 / 8) * 8 - b.at) / 46)))) {
    b.put(hash(r.id), 22).put(Math.round((r.stars || 0) * 2), 4).put(r.verdict > 0 ? 1 : r.verdict < 0 ? 2 : 0, 2);
    for (const w of WORDS) b.put(r.tastes.includes(w) ? 1 : 0, 1);
    b.put(Math.min(127, r.grind || 0), 7).put(Math.min(7, r.versions || 1), 3);
  }
  return encode(b);
}
/** Reads such a code again. Null when it is none. */
export function readTaste(code) {
  const b = /^[\w-]{16,125}$/.test(code) && decode(code);
  if (!b) return null;
  const at = START + b.get(16) * 864e5, cups = b.get(8), up = [], down = [];
  const take = (kind, keys, nameOf) => { for (const key of keys) { const v = b.get(2); if (v === 1 || v === 2) (v === 1 ? up : down).push({ kind, key, name: nameOf(key) }); } };
  take('taste', FAMILIES, k => TASTE_NAMES[k]); take('process', SORT, k => PROCESS[k]); take('place', PLACES, k => k);
  const [iced, hot] = [0, 1].map(() => ({ grind: back(b.get(4), 4), heat: back(b.get(3), 3) })), rated = [];
  while ((b.at + 46) / 8 <= b.b.length + 0.001) rated.push({ hash: b.get(22), stars: b.get(4) / 2, verdict: [0, 1, -1, 0][b.get(2)], tastes: WORDS.filter(() => b.get(1)), grind: b.get(7) || null, versions: b.get(3) });
  return { at, cups, up, down, iced, hot, rated: rated.filter(r => r.hash) };
}

const PATTERNS = ['spiral', 'centered', 'circular'], SHAKES = ['none', 'before', 'after', 'both'], DRIPPERS = ['omni', 'xpod', 'other'];
/** One version of a recipe and what was wrong with the cup, for a second opinion by Claude: "i1.…". The name takes what room is left. */
export function helpCode(r, name, { stars = 0, tastes = [] } = {}) {
  const b = new Bits();
  b.put(hash(r.id), 22).put(Math.max(0, DRIPPERS.indexOf(r.cup)), 2).put(r.style === 'iced' ? 1 : 0, 1).put(Math.round(r.dose * 2), 6).put(Math.round(r.ratio * 2), 6).put(r.grind || 0, 7).put(((r.rpm || 60) - 60) / 10, 3).put(Math.round((r.ice || 0) / 5), 6).put(stars, 3);
  for (const w of WORDS) b.put(tastes.includes(w) ? 1 : 0, 1);
  b.put(Math.min(15, r.pours.length), 4);
  for (const p of r.pours) b.put(Math.min(255, p.ml), 8).put(p.temp == null || p.temp < 40 ? 0 : p.temp - 39, 6).put(p.pause || 0, 6).put(Math.max(0, PATTERNS.indexOf(p.pattern)), 2).put(Math.max(0, Math.min(5, Math.round(((p.flow || 3.2) - 3) * 10))), 3).put(Math.max(0, SHAKES.indexOf(p.shake)), 2);
  let text = name;
  for (;;) {
    const code = `i1.${encode(b)}.${toBase64Url(text)}`;
    if (code.length <= 128 || !text) return code;
    text = [...text].slice(0, -1).join('');
  }
}
export function readHelp(name) {
  const m = /^i1\.([\w-]{8,100})\.([\w-]*)$/.exec(name), b = m && decode(m[1]);
  if (!b) return null;
  const of = `h-${b.get(22)}`, cup = DRIPPERS[b.get(2)] || 'omni', r = { style: b.get(1) ? 'iced' : 'hot', cup, dose: b.get(6) / 2, ratio: b.get(6) / 2, grind: b.get(7) || null, rpm: b.get(3) * 10 + 60, ice: b.get(6) * 5 || null }, stars = b.get(3), tastes = WORDS.filter(() => b.get(1)), n = b.get(4);
  r.pours = Array.from({ length: n }, () => { const ml = b.get(8), t = b.get(6); return { ml, temp: t ? t + 39 : 20, pause: b.get(6), pattern: PATTERNS[b.get(2)] || 'spiral', flow: 3 + b.get(3) / 10, shake: SHAKES[b.get(2)] }; });
  let text = '';
  try { text = new TextDecoder().decode(Uint8Array.from(atob(m[2].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))); } catch { /* the name is only for show */ }
  // Half a millilitre may have gone either way.
  return n && Math.abs(sum(r.pours.map(p => p.ml)) - r.dose * r.ratio) <= 1 ? { of, recipe: r, stars, tastes, name: text } : null;
}

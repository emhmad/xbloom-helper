import test from 'node:test';
import assert from 'node:assert/strict';
import { likes, tasteCode, readTaste, helpCode, readHelp, hash } from '../js/taste.js';
import { write, read } from '../js/packet.js';
import * as S from '../js/stock.js';
const kok = { id: 'k', name: 'Aricha Natural', process: 'Classic Natural', origin: 'Ethiopia', notes: ['peach', 'blueberry'] }, sol = { id: 's', name: 'Las Nubes', process: 'Natural anaerobic', origin: 'Costa Rica', notes: ['chocolate', 'raisins'] };
const guji = { ...kok, id: 'g', name: 'Guji', process: 'Washed' }, tarrazu = { ...sol, id: 't', name: 'Tarrazu', process: 'Anaerobic honey' };
const rows = [[5, kok], [5, kok], [4, guji], [2, sol], [1, sol], [2, tarrazu]].map(([stars, coffee]) => ({ stars, coffee }));
test('likes and dislikes', () => { const l = likes(rows); assert.ok(l.up.some(g => g.name === 'Ethiopia')); assert.ok(l.down.some(g => g.name === 'Costa Rica')); assert.ok(l.down.some(g => g.key === 'anaerobic')); assert.ok(!l.up.some(g => g.key === 'anaerobic')); });
test('one cup proves nothing, and one coffee says nothing about where it comes from', () => {
  assert.equal(likes([{ stars: 5, coffee: kok }]).up.length, 0); const l = likes([5, 5, 5, 5].map(stars => ({ stars, coffee: kok })).concat([1, 1, 1].map(stars => ({ stars, coffee: sol })))); assert.deepEqual([l.up, l.down], [[], []]);
  assert.ok(likes([5, 5, 5].map(stars => ({ stars, coffee: kok })), [{ coffee: guji, verdict: 1 }]).up.some(g => g.name === 'Ethiopia'), 'a verdict about another coffee counts as well');
});
test('taste fits into an address and comes back', () => {
  const rated = Array.from({ length: 20 }, (_, i) => ({ id: `my0${i}abc`, stars: 1 + i % 5, verdict: i % 3 - 1, tastes: i % 2 ? ['bitter', 'dry'] : [], grind: 50 + i, versions: 1 + i % 3 }));
  const code = tasteCode(likes(rows), { cups: 6, iced: { grind: 2, heat: -1 }, hot: { grind: -3, heat: 0 }, rated });
  assert.match(code, /^[A-Za-z0-9._~-]{1,128}$/);
  const t = readTaste(code);
  assert.ok(code.length <= 125); assert.equal(t.rated.length, 14);
  assert.ok(tasteCode(likes(rows), { rated }, 90).length <= 90); assert.equal(readTaste(tasteCode(likes(rows), { rated }, 90)).rated.length, 9); assert.equal(t.rated[0].hash, hash('my00abc')); assert.deepEqual(t.rated[1].tastes, ['bitter', 'dry']); assert.equal(t.rated[1].grind, 51); assert.equal(t.rated[2].verdict, 1);
  assert.deepEqual([t.iced, t.hot], [{ grind: 2, heat: -1 }, { grind: -3, heat: 0 }]); assert.ok(t.up.some(g => g.name === 'Ethiopia')); assert.equal(t.cups, 6);
  assert.equal(readTaste(tasteCode(likes([]), {})).rated.length, 0);
});
test('a recipe for a second opinion', () => {
  const r = { style: 'iced', cup: 'other', dose: 15.5, ratio: 10, grind: 57, rpm: 100, ice: 85, pours: Array.from({ length: 5 }, (_, i) => ({ ml: 31, temp: 95 - i, pause: 10 * i, pattern: ['spiral', 'centered', 'circular'][i % 3], flow: 3 + i / 10, shake: ['none', 'before', 'after', 'both', 'none'][i] })) };
  const code = helpCode({ ...r, id: 'my03xpoq49elhv' }, 'Las Nubes · Balanced Cherry with a very long name that will not fit', { stars: 3, tastes: ['bitter'] });
  assert.match(code, /^[A-Za-z0-9._~-]{1,128}$/); const h = readHelp(code); assert.deepEqual(h.recipe, r); assert.equal(h.stars, 3); assert.equal(h.of, `h-${hash('my03xpoq49elhv')}`); assert.deepEqual(h.tastes, ['bitter']); assert.match(h.name, /^Las Nubes/);
});
test('a packet survives the way, line breaks and all', async () => {
  const p = { finder: 'https://claude.ai/artifact/abc', coffees: [{ ...kok, roaster: 'Harbour', size: '250 g', photo: `data:image/jpeg;base64,${'A'.repeat(4000)}`, shop: 'javascript:alert(1)' }], recipes: [{ id: 'r1', coffee: 'k', name: 'Aricha - Iced Bright', title: 'Bright', style: 'iced', dose: 15, ratio: 10, grind: 55, rpm: 100, ice: 85, pours: [{ ml: 50, temp: 93 }, { ml: 100, temp: 92 }], why: '<b>x</b>' }, { id: 'bad id!', pours: [] }], cups: [{ at: Date.now(), recipe: 'r1', stars: 4, tastes: ['bitter', 'nonsense'] }] };
  const text = await write(p, 'Aricha: 1 recipe.'); const broken = text.replace(/(.{70})/g, '$1\n');
  for (const t of [text, broken, `Hello\n${text}`]) { const q = await read(t); assert.equal(q.coffees[0].size, 250); assert.equal(q.coffees[0].shop, ''); assert.equal(q.recipes.length, 1); assert.deepEqual(q.cups[0].tastes, ['bitter']); assert.ok(q.coffees[0].photo.length > 4000); }
  assert.equal(await read('nothing here'), null); assert.equal(await read('XB1z.' + 'a'.repeat(80)), null);
});
test('grams, cups and freshness', () => {
  const now = new Date(2026, 11, 23, 12).getTime(), day = 864e5, bag = { ...S.newBag('b', { size: 250, roast: '2026-12-10', state: 'open', at: now - 5 * day }) }, coffee = { bags: [bag], roast: 'light', process: 'natural' };
  const cups = [1, 2, 3, 4].map(n => ({ at: now - n * day, bag: 'b', dose: 15 }));
  const s = S.stock(coffee, cups.slice().reverse()); assert.equal(s.grams, 190); assert.equal(s.cups, 12); assert.equal(s.full, .76);
  assert.equal(S.age(bag, now), 13); assert.equal(S.freshness(coffee, bag, now).state, 'peak'); assert.equal(S.freshness({ roast: 'light' }, { ...bag, roast: '2026-12-18' }, now).state, 'rest');
  assert.ok(Math.abs(S.pace(cups, now) - 12) < 0.01);   // 60 g over at least 5 days
  const level = S.setLevel(bag, 100, now - 2.5 * day); assert.equal(S.left(level, cups), 70);
  const cold = S.setState(S.setState(bag, 'frozen', now - 10 * day), 'open', now); assert.equal(S.age(cold, now), 3); assert.equal(S.setState(bag, 'done', now).done, now);
  assert.equal(S.stock({ bags: [{ ...bag, level: null, size: null }] }, cups).grams, null);
});
test('every coffee gets a colour that can be told apart', async () => {
  const { colourFor, COLOURS } = await import('../js/recipe.js');
  const lin = v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), rgb = h => [1, 3, 5].map(i => lin(parseInt(h.slice(i, i + 2), 16)));
  const lab = ([r, g, b]) => { const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
  const apart = (a, b) => Math.hypot(...lab(rgb(COLOURS[a][0])).map((x, i) => x - lab(rgb(COLOURS[b][0]))[i])) * 100;
  // the same words again and again: the first ones differ clearly, and nothing comes twice while something is free
  for (const notes of [['peach'], ['strawberry'], ['orange'], ['mango'], ['honey'], ['cocoa'], ['jasmine'], ['rum'], ['matcha'], []]) {
    const taken = []; for (let i = 0; i < 12; i++) taken.push(colourFor(notes, taken));
    assert.equal(new Set(taken).size, 12, `${notes}: ${taken}`); assert.equal(taken[0], colourFor(notes));
    for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) assert.ok(apart(taken[i], taken[j]) > 8, `${notes}: ${taken[i]} and ${taken[j]}`);
  }
  // what the words name comes before what is only near
  assert.equal(colourFor(['peach', 'honey'], ['cherry']), 'honey'); assert.equal(colourFor(['coconut', 'cocoa'], ['honey']), 'cocoa'); assert.equal(colourFor(['constructor']), 'slate');
});

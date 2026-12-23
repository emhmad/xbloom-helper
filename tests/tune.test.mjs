import test from 'node:test';
import assert from 'node:assert/strict';
import { next, leaning, differences } from '../js/tune.js';
import { waterOf } from '../js/recipe.js';
const iced = { style: 'iced', cup: 'omni', dose: 15, ratio: 10, grind: 55, rpm: 100, ice: 85, pours: [{ ml: 45, temp: 92, pause: 30, pattern: 'spiral', flow: 3, shake: 'after' }, { ml: 55, temp: 91, pause: 10, pattern: 'spiral', flow: 3.2, shake: 'none' }, { ml: 50, temp: 90, pause: 0, pattern: 'circular', flow: 3.2, shake: 'none' }] };
const hot = { ...iced, style: 'hot', ratio: 16, ice: null, pours: [{ ml: 45, temp: 93, pause: 30, pattern: 'spiral', flow: 3, shake: 'after' }, { ml: 65, temp: 92, pause: 15, pattern: 'spiral', flow: 3.2, shake: 'none' }, { ml: 65, temp: 92, pause: 15, pattern: 'spiral', flow: 3.2, shake: 'after' }, { ml: 65, temp: 90, pause: 0, pattern: 'centered', flow: 3.2, shake: 'none' }] };
test('a nearly good cup gets a small step, a bad one a larger', () => {
  assert.equal(next(iced, { stars: 4, tastes: ['bitter'] }).list[0].recipe.grind, 57);
  assert.equal(next(iced, { stars: 2, tastes: ['bitter'] }).list[0].recipe.grind, 59);
  assert.equal(next(iced, { stars: 4, tastes: ['sour'] }).list[0].recipe.grind, 53);
});
test('nothing changes when it was right, and a word is asked for when it was not', () => {
  assert.deepEqual(next(iced, { stars: 5, tastes: [] }), { done: true });
  assert.deepEqual(next(iced, { stars: 4, tastes: ['sweet'] }), { done: true });
  assert.deepEqual(next(iced, { stars: 2, tastes: [] }), { ask: true });
});
test('after overshooting it goes half the way back', () => {
  const v1 = iced, v2 = { ...iced, grind: 59 };
  const n = next(v2, { stars: 3, tastes: ['sour'] }, [{ version: v1, stars: 4, tastes: ['bitter'] }]);
  assert.equal(n.list[0].recipe.grind, 57); assert.match(n.list[0].why, /55 went too far/);
  // one step apart: nothing lies in between, so another lever
  const m = next({ ...iced, grind: 56 }, { stars: 3, tastes: ['sour'] }, [{ version: v1, stars: 4, tastes: ['bitter'] }]);
  assert.notEqual(m.list[0].lever, 'grind');
});
test('the same complaint without getting better tries another lever, with getting better goes on', () => {
  const v2 = { ...iced, grind: 59 }, before = [{ version: iced, stars: 3, tastes: ['bitter'] }];
  assert.equal(next(v2, { stars: 3, tastes: ['bitter'] }, before).list[0].lever, 'heat');
  assert.equal(next(v2, { stars: 4, tastes: ['bitter'] }, before).list[0].recipe.grind, 61);
});
test('pours always add up to dose times ratio', () => {
  for (const r of [iced, hot]) for (const stars of [1, 2, 3, 4]) for (const a of ['sour', 'bitter', 'dry', 'weak', 'strong', 'flat', 'muddy', 'boozy']) for (const b of ['', 'sour', 'bitter', 'weak', 'strong', 'muddy']) {
    const out = next(r, { stars, tastes: [a, b].filter(Boolean) });
    assert.ok(out.list.length, `${a} ${b}`);
    for (const x of out.list) {
      assert.equal(waterOf(x.recipe), Math.round(x.recipe.dose * x.recipe.ratio), `${a} ${b} ${x.change}`);
      assert.ok(x.why && x.change, `${a} ${b} ${JSON.stringify(x)}`);
      assert.ok(Math.abs(x.recipe.grind - r.grind) <= 4);
    }
  }
});
test('iced: weak takes ice away, strong adds some, and xBloom keeps its settings', () => {
  const w = next(iced, { stars: 3, tastes: ['weak'] }).list[0]; assert.equal(w.recipe.ice, 70); assert.equal(w.same, true);
  assert.equal(next(iced, { stars: 4, tastes: ['strong'] }).list[0].recipe.ice, 95);
  assert.equal(next(hot, { stars: 3, tastes: ['weak'] }).list[0].recipe.ratio, 15);
});
test('dry: first the late shaking, then the grind', () => {
  assert.match(next(hot, { stars: 3, tastes: ['dry'] }).list[0].change, /No shaking/);
  assert.equal(next(iced, { stars: 3, tastes: ['dry'] }).list[0].lever, 'grind');
});
test('sour and bitter is about pouring', () => { const x = next(hot, { stars: 3, tastes: ['sour', 'bitter'] }).list[0]; assert.equal(x.lever, 'even'); assert.equal(x.recipe.grind, 55); });
test('hints on the beans', () => {
  assert.match(next(iced, { stars: 3, tastes: ['sour'] }, [], { age: 4 }).hint, /4 days old/);
  assert.match(next(iced, { stars: 3, tastes: ['flat'] }, [], { age: 60, old: 42 }).hint, /past their best/);
});
test('leaning: one correction counts for half, several by their middle', () => {
  const f = (a, b, stars = 5) => ({ style: 'iced', first: { ...iced, grind: a }, best: { ...iced, grind: b }, stars });
  assert.deepEqual(leaning([f(55, 59)], 'iced'), { grind: 2, heat: 0, from: 1 });
  assert.equal(leaning([f(55, 59), f(50, 53), f(52, 54)], 'iced').grind, 3);
  assert.equal(leaning([f(55, 59, 3)], 'iced'), null); assert.equal(leaning([f(55, 59)], 'hot'), null);
});
test('differences in words', () => { assert.deepEqual(differences(iced, { ...iced, grind: 57 }), ['Grind 55 → 57']); assert.deepEqual(differences(iced, next(iced, { stars: 3, tastes: ['boozy'] }).list[0].recipe), ['All pours 2 °C cooler']); });

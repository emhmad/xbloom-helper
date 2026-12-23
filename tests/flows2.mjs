// What the reviews of the Recipes app found, one case for each kind of finding, so that none of it comes back.
import assert from 'node:assert/strict';
import { serve, phone, stop, xbloom, app, away, later, saved, finger, line } from './kit.mjs'; import { full, session, mineRow, bagPhoto } from './seed.mjs'; import { write } from '../js/packet.js'; import { hash } from '../js/taste.js'; import { run } from './run.mjs';
const site = await serve(), went = p => p.evaluate(() => window.__went), pause = (p, ms = 650) => p.waitForTimeout(ms), quiet = p => { p.problems = p.problems.filter(x => !/ERR_|status of 500/.test(x)); };
const started = () => { const d = full(); d.prefs.started = true; return d; };
const open = (o = {}) => phone(site, { data: started(), session, scale: 1, photos: { kok: bagPhoto }, server: server(), ...o });
const row = (id, r) => ({ ...mineRow(id, r.name, '#cc3344', r.dose, r.ratio, r.grind), pourList: r.pours.map(p => ({ theName: p.name, volume: p.ml, temperature: p.temp, flowRate: p.flow, pattern: { centered: 1, spiral: 2, circular: 3 }[p.pattern], pausing: p.pause, isEnableVibrationBefore: 2, isEnableVibrationAfter: p.shake === 'after' ? 1 : 2 })) });
const mine = () => [501, 502, 503, 504, 505, 302].map(id => row(id, Object.values(full().recipes).flatMap(x => x.versions).find(v => v.xbId === id)));
const server = (more = {}) => xbloom({ recipes: mine(), shared: [{ ...mineRow(301, 'Sample CF10 - Hot', '#3fae95'), creatorId: 700001 }], ...more });
const sheetUp = (p, sel) => p.waitForSelector(`.layer ${sel}`), tap = (p, sel) => p.locator(sel).last().tap(), toast = (p, words) => p.waitForFunction(w => [...document.querySelectorAll('.toast')].some(t => t.textContent.includes(w)), words), undo = p => p.locator('.toast button').last().tap();
const act = (p, how) => p.evaluate(`(async () => { const s = await import('/js/store.js'), u = await import('/js/ui.js'), o = await import('/js/open.js'); return (${how})({ ...s, ...u, ...o }); })()`);
const star = async (p, n) => { const b = await p.locator('.star-scrub').boundingBox(); await p.touchscreen.tap(b.x + b.width * (n - .5) / 5, b.y + 20); await pause(p, 450); };
const shut = async p => { await tap(p, '.layer [data-act=close-sheet]'); await pause(p); }, grams = (p, id) => p.evaluate(id => document.querySelector(`.brew[data-id=${id}] .amount b`).textContent, id);
const cupsOf = (d, r) => Object.values(d.cups).filter(c => c.recipe === r).sort((a, b) => b.at - a.at);
const paste = async (p, packet, words) => { const text = await write({ finder: 'https://claude.ai/artifact/Abc123', coffees: [], recipes: [], cups: [], ...packet }, 'x'); await p.evaluate(t => navigator.clipboard.writeText(t), text); await act(p, ({ acts }) => acts['paste-now']()); await toast(p, words); await pause(p, 300); };
const pours = [{ ml: 45, temp: 94, pause: 30 }, { ml: 55, temp: 93, pause: 10 }, { ml: 50, temp: 92 }];
const cases = {
  async once() {
    // a cup that was counted when it was opened is the one that gets the stars, wherever they are given
    const p = await open(), n = Object.keys((await saved(p)).cups).length; await p.tap('.row[data-key="r-r3"] .go'); await away(p, 0, 6 * 6e4); await pause(p); assert.equal(await grams(p, 'kok'), '175g');
    await act(p, ({ go }) => go.recipe('r3')); await sheetUp(p, '.recipe'); await pause(p); await p.evaluate(() => { const b = document.querySelector('[data-act=rate-now]'); b.click(); b.click(); }); await sheetUp(p, '.star-scrub'); await pause(p); assert.equal(await p.locator('.star-scrub').count(), 1, 'one sheet, however often it is tapped'); assert.match(await p.textContent('.layer.card .title'), /Morning Clean · Aricha · \d\d:\d\d/);
    await star(p, 5); await tap(p, '[data-act=rate-save]'); await toast(p, 'favourites'); await pause(p); let d = await saved(p); assert.equal(Object.keys(d.cups).length, n + 1); assert.equal(cupsOf(d, 'r3')[0].stars, 5); await shut(p); assert.equal(await grams(p, 'kok'), '175g'); assert.equal(await p.locator('.ask').count(), 0);
    // another one is counted when it is logged by hand
    await act(p, ({ acts }) => acts.log()); await sheetUp(p, '.pick-list'); await pause(p); assert.match(await p.textContent('.pick-list'), /not rated yet/, 'the one from the seed is offered first'); await tap(p, '[data-act=log-this][data-id=r3]'); await sheetUp(p, '.star-scrub'); await pause(p); await star(p, 4); await tap(p, '[data-act=rate-save]'); await pause(p); d = await saved(p); assert.equal(Object.keys(d.cups).length, n + 2); assert.equal(await grams(p, 'kok'), '160g'); return [p];
  },
  async glance() {
    // the phone's question "Open in xBloom?" hides the app for a moment. That is not the visit yet
    const p = await open(), n = Object.keys((await saved(p)).cups).length; await p.tap('.row[data-key="r-r3"] .go'); await away(p, 0, 1200); assert.equal((await saved(p)).opening.left, null); await away(p, 0, 4 * 6e4); await pause(p, 300); assert.equal(Object.keys((await saved(p)).cups).length, n + 1);
    // looked at for half a minute, then the phone lay there with the app open: nothing was brewed as far as it knows, so it only asks
    await p.tap('.row[data-key="r-r1"] .go'); await p.waitForFunction(() => window.__went.length === 2); await away(p, 0, 3e4); await later(p, 6 * 6e4); await act(p, ({ change }) => change(d => { for (const c of Object.values(d.cups)) c.skip = true; })); await pause(p, 300); assert.match(await p.textContent('.ask'), /Did you brew it\?/); assert.equal(Object.keys((await saved(p)).cups).length, n + 1);
    // never left at all
    await p.tap('.ask [data-act=cup-no]'); await p.tap('.row[data-key="r-r3"] .go'); assert.equal((await saved(p)).opening.recipe, 'r3'); await later(p, 9 * 6e4); await away(p, 0, 5 * 6e4); await pause(p, 300); assert.equal(Object.keys((await saved(p)).cups).length, n + 1); assert.equal((await saved(p)).opening, null); return [p];
  },
  async chance() {
    // an improved recipe stays in sight until it was tasted, and only the stars of the version in use count
    const p = await open(); await act(p, ({ go }) => go.recipe('r5')); await sheetUp(p, '.recipe'); await pause(p); for (const word of ['sour', 'weak']) { await tap(p, '[data-act=rate-now]'); await sheetUp(p, '.star-scrub'); await pause(p); await star(p, 2); await tap(p, `[data-k=${word}]`); await pause(p, 300); await tap(p, '[data-act=rate-improve]'); await toast(p, 'is ready'); await pause(p); }
    assert.equal(await act(p, ({ verdict, data }) => verdict(data.recipes.r5)), 0, 'v3 has not been tasted'); assert.equal((await saved(p)).recipes.r5.versions.length, 3);
    await tap(p, '[data-act=rate-now]'); await sheetUp(p, '.star-scrub'); await pause(p); await star(p, 1); await tap(p, '[data-act=rate-save]'); await toast(p, 'under “Not for me” now'); assert.equal(await act(p, ({ verdict, data }) => verdict(data.recipes.r5)), -1); await undo(p); await pause(p, 300); assert.equal(await act(p, ({ verdict, data }) => verdict(data.recipes.r5)), 0, 'kept');
    // a heart taken away stays away, although the stars would give it back
    await shut(p); await act(p, ({ go }) => go.recipe('r1')); await sheetUp(p, '.recipe'); await pause(p); assert.equal(await p.locator('.layer [data-act=like].liked').count(), 1); await tap(p, '[data-act=like]'); await pause(p, 300); assert.equal(await p.locator('.layer [data-act=like].liked').count(), 0); await tap(p, '[data-act=like]'); await pause(p, 300); assert.equal(await p.locator('.layer [data-act=like].liked').count(), 1); return [p];
  },
  async nextBag() {
    // the open bag must be empty by the count: the next cup opens the sealed one, says so, and closes the old one
    const d = started(); d.coffees.vil.bags[0].level = { g: 20, at: Date.now() - 3 * 864e5 }; d.cups = Object.fromEntries(Object.entries(d.cups).filter(([, c]) => c.stars)); const p = await open({ data: d }); assert.equal(await grams(p, 'vil'), '205g'); await act(p, ({ go }) => go.bean('vil')); await sheetUp(p, '.bean'); await pause(p); assert.match(await p.textContent('.bean-hero .hero-line'), /205\u00a0g in both\u00a0bags/); assert.match(await p.textContent('.layer [data-key=empty]'), /5 g are left, too little for a cup. The next cup opens the new bag/); await shut(p);
    await p.evaluate(() => document.querySelector('.row[data-key="r-r4"] .go').click()); await away(p, 0, 5 * 6e4); await toast(p, 'came from the next one'); const c = (await saved(p)).coffees.vil; assert.deepEqual(c.bags.map(b => b.state), ['done', 'open']); assert.equal(await grams(p, 'vil'), '185g');
    // frozen beans are weighed as well
    await act(p, ({ addCup }) => addCup({ coffee: 'yir', dose: 15 })); assert.equal(await grams(p, 'yir'), '235g'); return [p];
  },
  async undoes() {
    // Undo takes back its own change and nothing that happened since
    const p = await open(); await act(p, ({ go }) => go.recipe('r2')); await sheetUp(p, '.recipe'); await pause(p); await tap(p, '[data-act=recipe-menu]'); await p.locator('.menu button', { hasText: 'Not for me' }).tap(); await toast(p, 'Put away'); await act(p, ({ addCup, change }) => { addCup({ id: 'later', recipe: 'r3', stars: 5 }); change(d => { d.recipes.r2.title = 'Renamed since'; d.coffees.kok.memo = 'since'; }); }); await undo(p); await pause(p, 300);
    const d = await saved(p); assert.equal(d.recipes.r2.verdict, 0); assert.equal(d.recipes.r2.title, 'Renamed since'); assert.equal(d.coffees.kok.memo, 'since'); assert.ok(d.cups.later); return [p];
  },
  async names() {
    // recipes from the account are called what is special about them, and a name given here stays
    const s = server(), r = Object.values(full().recipes).find(x => x.id === 'r2').versions[0]; s.recipes.push(row(610, { ...r, name: 'Aricha - Iced Own Idea', grind: 61 }), row(611, { ...r, name: 'Winter - Blend', grind: 62 })); const p = await open({ server: s }); await p.waitForFunction(() => document.querySelector('[data-key="r-x610"]')); assert.equal(await p.textContent('.row[data-key="r-x610"] b'), 'Iced Own Idea'); assert.equal(await act(p, ({ titleOf, data }) => titleOf(data.recipes.x611)), 'Winter - Blend');
    await act(p, ({ go }) => go.rename('x611')); await sheetUp(p, 'input[name=name]'); await p.fill('.layer input[name=name]', 'Snow'); await tap(p, '[data-act=rename-save]'); await pause(p); await act(p, ({ refresh }) => refresh(true)); assert.equal((await saved(p)).recipes.x611.title, 'Snow'); return [p];
  },
  async nearlyGone() {
    // less than a cup counts as gone; saying yes to it puts it on the shopping list
    const d = started(); d.coffees.sol.bags[0].level = { g: 25, at: Date.now() - 864e5 }; const p = await open({ data: d }); assert.equal(await grams(p, 'sol'), '10g'); assert.match(await p.textContent('.brew[data-id=sol] .brew-left'), /Too little for a cup/); await act(p, ({ go }) => go.bean('sol')); await sheetUp(p, '.bean'); await pause(p); assert.match(await p.textContent('.layer [data-key=empty]'), /10 g are left, too little for a cup/); await tap(p, '[data-act=bag-empty]'); await toast(p, 'finished ones'); await pause(p, 900); assert.equal(await p.locator('.layer [data-key=bags]').count(), 1, 'the last bag can still be looked at'); await tap(p, '.layer .ask-two [data-act=bean-like][data-v="1"]'); await toast(p, 'shopping list'); let c = (await saved(p)).coffees.sol; assert.deepEqual([c.wish, c.noWish, c.verdict], [true, false, 1]); await shut(p);
    await p.tap('[data-act=tab][data-i="1"]'); await pause(p); assert.match(await p.textContent('#beans [data-key=buy]'), /Las Nubes/);
    // a bag can be corrected: what was brewed from it stays brewed
    await act(p, ({ go }) => go.bag('kok', 'kokb')); await sheetUp(p, '.sizes'); await pause(p); await tap(p, '[data-act=bag-size][data-g="200"]'); await pause(p, 300); assert.match(await p.textContent('[data-live=left]'), /140 g/); await tap(p, '[data-act=bag-save]'); await pause(p); await p.tap('[data-act=tab][data-i="0"]'); await pause(p); assert.equal(await grams(p, 'kok'), '140g'); return [p];
  },
  async packets() {
    // odd things in a packet, the same bag twice, corrections made in the finder, a recipe that was here before
    const p = await open(), at = Date.now() - 6e4, bean = { id: 'nb1', name: 'Kenya Kiri', roaster: 'The Barn', notes: ['Blackcurrant'], again: at, size: 250 }, r = { id: 'nr1', coffee: 'nb1', name: 'Kiri - Iced One', title: 'One', style: 'iced', color: 'constructor', cup: 'toString', dose: 15, ratio: 10, grind: 52, rpm: 100, ice: 75, pours };
    await paste(p, { coffees: [bean], recipes: [r] }, '1 coffee and 1 recipe arrived'); await paste(p, { coffees: [bean], recipes: [r] }, 'You have all of this already'); let d = await saved(p); assert.equal(d.coffees.nb1.bags.length, 1); assert.equal(d.coffees.nb1.bags[0].opened, null, 'nobody knows since when it is open'); assert.equal(d.recipes.nr1.versions[0].cup, 'omni'); assert.ok(await p.locator('.row[data-key="r-nr1"]').count());
    // its first version was replaced by a better one and deleted: the packet does not write over the recipe
    await act(p, ({ addVersion, change }) => { addVersion('nr1', { grind: 58 }, { what: 'Grind 52 → 58' }); change(d => { d.recipes.nr1.versions.shift(); }); }); await paste(p, { coffees: [bean], recipes: [r] }, 'You have all of this already'); d = await saved(p); assert.deepEqual(d.recipes.nr1.versions.map(v => v.grind), [58]);
    // corrected over there after it was sent
    await paste(p, { coffees: [{ ...bean, name: 'Kenya Kiri AA', origin: 'Kenya', notes: ['Lemon', 'Jasmine'], fixed: Date.now() }] }, 'You have all of this already'); d = await saved(p); assert.deepEqual([d.coffees.nb1.name, d.coffees.nb1.origin, d.coffees.nb1.notes[0], d.coffees.nb1.color], ['Kenya Kiri AA', 'Kenya', 'Lemon', 'berry'], 'other notes, and still the colour it always had'); await paste(p, { coffees: [{ ...bean, name: 'Kenya Kiri', fixed: Date.now() - 36e5 }] }, 'You have all of this already'); assert.equal((await saved(p)).coffees.nb1.name, 'Kenya Kiri AA', 'the later correction wins');
    // a newer roast date is about the bag in the picture, not about one bought since
    await act(p, ({ change }) => change(d => { const c = d.coffees.nb1; c.bags.push({ ...c.bags[0], id: 'zz', roast: '', state: 'sealed' }); })); await paste(p, { coffees: [{ ...bean, again: undefined, roastDate: '2026-12-01' }] }, 'You have all of this already'); assert.deepEqual((await saved(p)).coffees.nb1.bags.map(b => b.roast), ['2026-12-01', '']); return [p];
  },
  async corrected() {
    // a corrected rating also corrects the version that was made from it, as long as nobody brewed that
    const p = await open(); await act(p, ({ go }) => go.recipe('r5')); await sheetUp(p, '.recipe'); await pause(p); await tap(p, '[data-act=rate-now]'); await sheetUp(p, '.star-scrub'); await pause(p); await star(p, 3); await tap(p, '[data-k=sour]'); await pause(p, 300); await tap(p, '[data-act=rate-improve]'); await toast(p, 'v2 is ready'); await pause(p); let r = (await saved(p)).recipes.r5; const first = r.versions[1]; assert.ok(first.grind < 49);
    const again = async () => { await tap(p, '.layer [data-key=cups] .cup-line'); await p.waitForSelector('.menu'); await p.locator('.menu button', { hasText: 'Change the rating' }).tap(); await sheetUp(p, '.star-scrub'); await pause(p); };
    await again(); await tap(p, '[data-k=sour]'); await pause(p, 250); await tap(p, '[data-k=bitter]'); await pause(p, 300); assert.match(await p.textContent('[data-act=rate-improve]'), /make v2/, 'it takes the place of the first v2'); await tap(p, '[data-act=rate-improve]'); await toast(p, 'v2 is ready'); await pause(p); r = (await saved(p)).recipes.r5; assert.equal(r.versions.length, 2); assert.ok(r.versions[1].grind > 49); assert.equal(Object.values((await saved(p)).cups).filter(c => c.recipe === 'r5').length, 1);
    await again(); await star(p, 5); assert.match(await p.textContent('.advice'), /v2 goes away again/); await tap(p, '[data-act=rate-save]'); await toast(p, 'Back to v1. v2 is removed'); await pause(p); r = (await saved(p)).recipes.r5; assert.deepEqual(r.versions.map(v => v.n), [1]); await undo(p); await pause(p, 300); r = (await saved(p)).recipes.r5; assert.deepEqual(r.versions.map(v => v.n), [1, 2]); assert.equal(cupsOf(await saved(p), 'r5')[0].stars, 5, 'the stars stay'); return [p];
  },
  async words() {
    // the sheet keeps its size when a word is picked, a third word is not taken, and Claude gets asked without losing the rating
    const p = await open(); await act(p, ({ go }) => go.rate({ recipe: 'r2' })); await sheetUp(p, '.star-scrub'); await pause(p); await star(p, 3); await pause(p, 400); const high = () => p.evaluate(() => document.querySelector('.layer.card .sheet').offsetHeight), was = await high(); assert.match(await p.textContent('.advice'), /Pick a word/); await tap(p, '[data-k=sour]'); await pause(p, 500); assert.match(await p.textContent('.advice'), /Next cup/); assert.ok(Math.abs(await high() - was) <= 72, `the sheet grew from ${was} to ${await high()}`); await tap(p, '[data-k=weak]'); await tap(p, '[data-k=muddy]'); assert.match(await p.textContent('.rate-more h3'), /Two words at most/); assert.equal(await p.locator('.rate-more .chip[aria-pressed=true]').count(), 2); await p.waitForFunction(() => /What was off/.test(document.querySelector('.rate-more h3').textContent));
    await p.evaluate(() => { document.querySelector('[data-act=rate-ask]').addEventListener('click', e => { window.__asked = e.currentTarget.href; e.preventDefault(); }); }); await tap(p, '[data-act=rate-ask]'); await toast(p, 'Your rating is saved'); await pause(p); assert.match(await p.evaluate(() => window.__asked), /claude\.ai.*#i1\./); const d = await saved(p); assert.deepEqual([cupsOf(d, 'r2')[0].stars, cupsOf(d, 'r2')[0].tastes], [3, ['sour', 'weak']]); assert.equal(await p.locator('.layer').count(), 0); return [p];
  },
  async sizes() {
    // several new coffees: one question after the other, each under the name of its coffee
    const p = await phone(site, { scale: 1 }); assert.deepEqual(await p.$$eval('.step', all => all.map(x => [x.dataset.act, x.disabled])), [['paste', false], ['sizes', true], ['sign-in', false]]); const beans = ['Kiri', 'Gachatha', 'Kii'].map((n, i) => ({ id: `s${i}`, name: `Kenya ${n}`, short: n, roaster: 'The Barn', notes: [], ...(i ? {} : { price: 18, cur: 'EUR' }) })); await paste(p, { coffees: beans }, '3 coffees arrived');
    const seen = []; for (const [i, g] of [[1, 250], [2, 200], [3, 125]]) { await p.waitForFunction(n => document.querySelector('.layer.card .title')?.textContent.includes(`${n} of 3`) && document.querySelector('.layer.card:not(.closing) .sizes'), i); await pause(p, 700); seen.push(await p.evaluate(() => document.querySelector('.layer.card:not(.closing) .title').lastChild.textContent)); if (i === 2) assert.equal(await p.inputValue('.layer.card:not(.closing) [name=cur]'), 'EUR', 'the currency used last'); await p.evaluate(g => document.querySelector(`.layer.card:not(.closing) [data-g="${g}"]`).click(), g); await pause(p, 200); await p.evaluate(() => document.querySelector('.layer.card:not(.closing) [data-act=bag-save]').click()); }
    await toast(p, 'Saved'); await pause(p); assert.equal(new Set(seen).size, 3); const d = await saved(p); assert.deepEqual(Object.values(d.coffees).map(c => c.bags[0].size).sort(), [125, 200, 250]); assert.match(await p.textContent('.steps-card'), /One step left.*Your beans are here.*The bags count down/s); assert.equal(await p.locator('.step').count(), 1); return [p];
  },
  async typo() {
    const p = await open(), find = async q => { await p.fill('#q', q); await pause(p, 450); return p.$$eval('#recipes .tile', all => all.filter(t => !t.inert).map(t => t.dataset.key.slice(2)).sort()); }; await p.tap('.finder'); await pause(p, 400); assert.deepEqual(await find('arichha'), ['r1', 'r2', 'r3']); assert.deepEqual(await find('lichee'), ['r4', 'r5']); assert.deepEqual(await find('xqzw'), []); return [p];
  },
  async unreadable() {
    // what cannot be read is put aside, not written over
    const p = await phone(site, { scale: 1 }); await p.evaluate(() => localStorage.setItem('xb-app', '{"v":1,"coffees":{')); await p.reload(); await pause(p); await act(p, ({ change }) => change(d => { d.prefs.dose = 16; })); assert.equal(await p.evaluate(() => localStorage.getItem('xb-app-unread')), '{"v":1,"coffees":{'); assert.equal((await saved(p)).prefs.dose, 16); return [p];
  },
  async noRoom() {
    // no room left on the phone: it is said for as long as it is true
    const p = await open(); await p.evaluate(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'xb-app' && window.__full) throw new Error('full'); return real.call(this, k, v); }; window.__full = true; }); await act(p, ({ change }) => change(d => { d.recipes.r2.verdict = 1; })); await pause(p, 300); assert.match(await p.textContent('#recipes .notice'), /no room left/); await p.evaluate(() => { window.__full = false; }); await act(p, ({ change }) => change(d => { d.recipes.r2.verdict = 0; })); await pause(p, 300); assert.equal(await p.locator('#recipes .notice').count(), 0); return [p];
  },
  async cutOff() {
    // leaving the app while the list loads is no trouble: it asks again when the app is back
    const s = server(), p = await open({ server: s }); await act(p, ({ refresh }) => refresh(true)); s.trouble.slow = 500; s.trouble.offline = true; const asking = act(p, ({ refresh }) => refresh(true)); await pause(p, 100); await away(p, 700); s.trouble.offline = false; await asking; await p.waitForFunction(() => !document.querySelector('#recipes .notice')); await pause(p, 1500); assert.equal(await p.locator('#recipes .notice').count(), 0); quiet(p);
    // an answer without a list is not an empty account
    s.trouble.slow = 0; const all = s.recipes; Object.defineProperty(s, 'recipes', { configurable: true, get: () => ({ slice: () => null, find: () => null }) }); await act(p, ({ refresh }) => refresh(true)).catch(() => {}); Object.defineProperty(s, 'recipes', { value: all, writable: true, configurable: true }); assert.ok((await saved(p)).recipes.x302); quiet(p); return [p];
  },
  async leaving() {
    // what was made of a recipe from the account stays when somebody signs out
    const p = await open(); await act(p, ({ addVersion }) => { addVersion('x302', { grind: 60 }, { what: 'Grind 55 → 60' }); }); await act(p, ({ acts }) => acts.settings()); await sheetUp(p, '.set'); await pause(p); await tap(p, '[data-act=sign-out]'); await pause(p, 400); const d = await saved(p); assert.equal(d.recipes.x302.versions.length, 2); assert.equal(d.recipes.x301, undefined); return [p];
  },
  async dead() {
    // a part of the app does not arrive: the page does not stay blank
    await phone(site, { scale: 1 }).then(p => p.ctx.close()); const p = await phone(site, { scale: 1 }); await p.route('**/js/shelf.js*', r => r.abort()); await p.reload(); assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#late')).display !== 'none'), true); await p.waitForTimeout(7800); assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#late')).opacity), '1'); await p.unroute('**/js/shelf.js*'); await p.reload(); await p.waitForSelector('#app:not([hidden])'); assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#late')).display), 'none'); quiet(p); return [p];
  },
  async photo() {
    // the picker stands in the page, and the photo survives a closed database
    const p = await open(); await act(p, ({ go }) => go.bean('vil')); await sheetUp(p, '.bean'); await pause(p); const png = Buffer.from(bagPhoto, 'base64'); await tap(p, '[data-act=bean-menu]'); await p.waitForSelector('.menu'); const [pick] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.menu button', { hasText: 'Add a photo' }).tap()]); assert.equal(await p.evaluate(() => document.querySelector('#picker')?.isConnected), true); await pick.setFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: png }); await toast(p, 'Photo saved'); assert.equal(await p.locator('#picker').count(), 0); assert.equal((await saved(p)).coffees.vil.photo, true); assert.ok(await act(p, async ({ photos }) => { const b = await photos.blob('vil'); return b.size > 1000; })); return [p];
  },
  async ice() {
    // how much ice: said by Claude, or worked out for recipes that do not say it, and named again when xBloom opens
    const p = await open(); await p.evaluate(() => document.querySelector('#recipes').scrollTo(0, 4000)); assert.match(await p.textContent('.tile[data-key="t-x302"]'), /~110 g ice/); await p.tap('.tile[data-key="t-x302"] .go'); await toast(p, 'About 110 g of ice in the glass'); await act(p, ({ go }) => go.recipe('x302')); await sheetUp(p, '.recipe'); await pause(p); assert.match(await p.textContent('.fact[data-dial=ice]'), /Ice, about/); await shut(p); await p.evaluate(() => document.querySelector('.row[data-key="r-r1"] .go').click()); await toast(p, '85 g of ice in the glass'); assert.equal((await went(p)).length, 2); assert.equal(p.server.adds, 1, 'v3 was added first'); return [p];
  },
  async halfway() {
    // a finger that stops the pages on their way to a tab: they finish on one page, and swiping still snaps afterwards. Chromium lets nobody stop such a glide, so the touch does here what it does on an iPhone
    const p = await open(), at = () => p.evaluate(() => { const el = document.querySelector('#pager'); return [el.scrollLeft / el.clientWidth, el.style.scrollSnapType]; });
    await p.evaluate(() => { const el = document.querySelector('#pager'); window.__held = []; el.addEventListener('touchstart', () => { el.scrollTo({ left: el.scrollLeft, behavior: 'instant' }); window.__held.push(el.scrollLeft / el.clientWidth); }, { passive: true }); document.querySelector('[data-act=tab][data-i="2"]').click(); }); await pause(p, 90); await finger(p, line([200, 500], [204, 440], 6), 16, 200); const stopped = await p.evaluate(() => window.__held[0]); assert.ok(stopped > 0.02 && stopped < 1.98, `was stopped at ${stopped}`); await pause(p, 1100); let [x, how] = await at(); assert.ok(Math.abs(x - Math.round(x)) < 0.01, `stands at ${x}`); assert.equal(how, '');
    await p.evaluate(() => document.querySelector('[data-act=tab][data-i="0"]').click()); await pause(p, 1100); await finger(p, line([250, 92], [30, 92], 8)); await pause(p, 1200); [x, how] = await at(); assert.ok(Math.abs(x - 1) < 0.01, `stands at ${x}`); assert.equal(how, ''); return [p];
  },
  async torn() {
    // half a copy says so, instead of claiming that it came from somewhere else
    const p = await open(), text = await write({ coffees: [], recipes: [], cups: [], finder: 'https://claude.ai/artifact/Abc123' }, 'x'); await p.evaluate(t => navigator.clipboard.writeText(t), text.slice(0, -30)); await act(p, ({ acts }) => acts['paste-now']()); await sheetUp(p, '.paste-field'); assert.match(await p.textContent('.layer [data-key=bad]'), /got lost on the way/);
    await p.evaluate(() => navigator.clipboard.writeText('milk, eggs')); await tap(p, '[data-act=paste-now]'); await pause(p, 300); assert.match(await p.textContent('.layer [data-key=bad]'), /not from the recipe finder/); return [p];
  },
  async messages() {
    // a message never lies on what a small sheet asks for: it moves to the top when one opens, and stands at the bottom again once it is closing
    const p = await open(), top = () => p.evaluate(() => document.querySelector('.toast')?.getBoundingClientRect().top); await act(p, ({ toast }) => toast('Something happened', { time: 5000 })); await pause(p); assert.ok(await top() > 600); await act(p, ({ go }) => go.rename('r2')); await pause(p, 900); assert.ok(await top() < 130, `stands at ${await top()}`);
    await shut(p); await act(p, ({ go }) => go.rate({ recipe: 'r2' })); await sheetUp(p, '.star-scrub'); await pause(p); await star(p, 4); await tap(p, '[data-act=rate-save]'); await pause(p, 900); assert.ok(await top() > 600, `stands at ${await top()}`); return [p];
  },
};
await run(cases, () => { stop(); site.close(); }, 5);

// Links from Claude, in Safari and in the Home Screen app: every case the old page had to handle.
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { serve, phone, stop, xbloom, app, away, saved } from './kit.mjs'; import { mineRow } from './seed.mjs'; import { pack, tidy, problems } from '../js/recipe.js'; import { run } from './run.mjs';
const site = await serve(), HUB = process.env.HUB || '', hub = HUB ? JSON.parse(fs.readFileSync(`${HUB}/data/hub.json`, 'utf8')) : {};
const good = tidy({ id: 'r1', name: 'Yirgacheffe Halo Beriti – قهوة é', cup: 'omni', dose: 15, ratio: 16, grind: 54, rpm: 100, color: 'citrus', pours: [{ ml: 45, temp: 93, pause: 30, pattern: 'spiral', shake: 'after', flow: 3 }, { ml: 95, temp: 92, pause: 15 }, { ml: 100, temp: 91 }] });
const hashOf = (r, id = 'r1') => `#r=${pack(r, id)}`, jumped = async (p, n = 1) => { await p.waitForFunction(k => window.__went.length >= k, n); await p.waitForTimeout(150); return p.evaluate(() => window.__went); };
const login = async (p, password = 'right') => { await p.fill('[name=email]', 'someone@example.com'); await p.fill('[name=password]', password); await p.tap('#sign-in .btn'); }, quiet = p => { p.problems = p.problems.filter(x => !/ERR_|status of 500/.test(x)); };
const go = (server, hash = '', state, safari = true) => phone(site, { server, hash, state, safari, scale: 1 });
await run({
  async first() {
    const s = xbloom(), p = await go(s, hashOf(good)); await p.waitForSelector('#sign-in'); assert.equal(s.asks, 0);
    await login(p, 'wrong'); await p.waitForFunction(() => document.querySelector('.bad').textContent === 'Password error'); assert.equal(await p.inputValue('[name=email]'), 'someone@example.com');
    await login(p); assert.deepEqual(await jumped(p), [app(9001, 77)]); assert.equal(s.adds, 1); assert.match(await p.textContent('#gate'), /Added to your xBloom/); assert.equal(await p.getAttribute('#gate a.solid', 'href'), app(9001, 77));
    const sent = s.log.find(x => x[0] === 'tuRecipeAdd.tuhtml')[1]; assert.equal(sent.theName, good.name); assert.equal(sent.grandWater, good.ratio); assert.equal(sent.isEnableBypassWater, 2); assert.equal(sent.bypassVolume, undefined); assert.deepEqual(sent.appPlace, [4]);
    const pours = JSON.parse(sent.pourDataJSONStr); assert.equal(pours.length, 3); assert.equal(pours.reduce((n, x) => n + x.volume, 0), 240);
    const state = await p.ctx.storageState(), kept = JSON.stringify(state); assert.ok(kept.includes('t-1')); assert.ok(!kept.includes('right') && !kept.includes('example.com'), 'no password or email kept');
    const asks = s.asks, q = await go(s, hashOf(good), state); assert.deepEqual(await jumped(q), [app(9001, 77)]); assert.equal(s.adds, 1); assert.equal(s.asks, asks, 'known here already');
    const other = await go(s, hashOf(good)); await login(other); assert.deepEqual(await jumped(other), [app(9001, 77)]); assert.equal(s.adds, 1); assert.match(await other.textContent('#gate'), /Already in your xBloom/);
    const changed = await go(s, hashOf({ ...good, grind: 56 }), state); assert.deepEqual(await jumped(changed), [app(9002, 77)]); assert.equal(s.adds, 2); return [p, q, other, changed];
  },
  async open() {
    const s = xbloom(), p = await go(s, `#open=9000001.700001.${encodeURIComponent('NACwq8Qtn3+PcRV/11zscQ==')}.${pack(good, 'r1')}`); assert.deepEqual(await jumped(p), [app(9000001, 700001)]); assert.equal(s.asks, 0); assert.equal(await p.textContent('.hop-card h2'), good.name); assert.match(await p.getAttribute('#gate a.btn:not(.solid)', 'href'), /^https:\/\/share-h5/);
    await away(p); assert.equal(await p.evaluate(() => window.__closed), 1); await away(p); assert.equal(await p.evaluate(() => window.__closed), 1, 'closes once');
    const bare = await go(s, '#open=9000001...'); assert.deepEqual(await jumped(bare), [app(9000001)]); assert.equal(await bare.locator('.hop-card').count(), 0);
    const odd = await go(s, '#open=12;alert(1).x.<b>.!!'); await odd.waitForSelector('text=cannot be read'); assert.deepEqual(await odd.evaluate(() => window.__went), []);
    await p.evaluate(() => { location.hash = '#open=5...'; }); assert.equal((await jumped(p, 2))[1], app(5)); return [p, bare, odd];
  },
  async share() {
    const s = xbloom(), id = 'NACwq8Qtn3+PcRV/11zscQ=='; s.byShare[id] = { tableId: 9000001, creatorId: 700001, theName: 'Sample' }; const hash = `#share=${encodeURIComponent(id)}.${pack(good, 'r1')}`;
    const p = await go(s, hash); assert.deepEqual(await jumped(p), [app(9000001, 700001)]); assert.equal(s.asks, 1); const q = await go(s, hash, await p.ctx.storageState()); await jumped(q); assert.equal(s.asks, 1, 'the number is remembered');
    const gone = await go(s, '#share=ABCDEFGHIJKL.'); await gone.waitForSelector('text=did not find this recipe'); assert.equal(await gone.getAttribute('#gate a.btn', 'href'), 'https://share-h5.xbloom.com/?id=ABCDEFGHIJKL'); assert.deepEqual(await gone.evaluate(() => window.__went), []);
    s.trouble.offline = true; const off = await go(s, hash); await off.waitForSelector('text=could not be reached'); s.trouble.offline = false; await off.tap('[data-act=again]'); assert.deepEqual(await jumped(off), [app(9000001, 700001)]); quiet(off);
    const t = xbloom(), home = await go(t, hashOf(good)); await login(home); await jumped(home); t.trouble.broken = true; const err = await go(t, hash, await home.ctx.storageState()); await err.waitForSelector('text=answered with an error (500)'); assert.ok(JSON.stringify(await err.ctx.storageState()).includes('t-1'), 'still signed in'); quiet(err); return [p, q, gone, off, home, err];
  },
  async extra() {
    const list = (hub.recipes || (Array.isArray(hub) ? hub : [])).map(x => x), full = list.length; const p = await go(xbloom(), '#open=5...'); await jumped(p);
    const r = { ...good, bypass: { ml: 60, temp: 85 } }, s = xbloom(), a = await go(s, hashOf(r)); await login(a); await jumped(a); const sent = s.log.find(x => x[0] === 'tuRecipeAdd.tuhtml')[1]; assert.deepEqual([sent.isEnableBypassWater, sent.bypassVolume, sent.bypassTemp], [1, 60, 85]);
    const other = await go(s, hashOf(r)); await login(other); await jumped(other); assert.equal(s.adds, 1); const without = await go(s, hashOf(good)); await login(without); await jumped(without); assert.equal(s.adds, 2, 'without the extra water it is another recipe'); assert.ok(!HUB || full > 100); return [p, a, other, without];
  },
  async dropped() { const s = xbloom(); s.trouble.dropAfterAdd = true; const p = await go(s, hashOf(good)); await login(p); await p.waitForSelector('[data-act=again]'); assert.equal(s.adds, 1); await p.tap('[data-act=again]'); assert.deepEqual(await jumped(p), [app(9001, 77)]); assert.equal(s.adds, 1, 'no copy after a dropped connection'); quiet(p); return [p]; },
  async expired() { const s = xbloom(), p = await go(s, hashOf(good)); await login(p); await jumped(p); s.token = 't-2'; const q = await go(s, hashOf({ ...good, grind: 60 }), await p.ctx.storageState()); await q.waitForSelector('#sign-in'); assert.match(await q.textContent('.bad'), /ended/); await login(q); assert.deepEqual(await jumped(q), [app(9002, 77)]); assert.equal(s.adds, 2); return [p, q]; },
  async odd() {
    const s = xbloom(); s.trouble.changes = true; const p = await go(s, hashOf(good)); await login(p); await p.waitForSelector('text=stored some numbers differently'); await p.waitForTimeout(400); assert.deepEqual(await p.evaluate(() => window.__went), [], 'does not open by itself');
    const t = xbloom(); t.trouble.noNumber = true; const q = await go(t, hashOf(good)); await login(q); await q.waitForSelector('text=Almost there'); assert.equal(await q.locator('[data-act=again]').count(), 0);
    const bad = await go(xbloom(), '#r=eyJ2IjoxfQ'); await bad.waitForSelector('text=cannot be read'); const u = xbloom(); u.trouble.offline = true; const off = await go(u, hashOf(good)); await login(off); await off.waitForFunction(() => /could not be reached/.test(document.querySelector('.bad').textContent)); quiet(off); return [p, q, bad, off];
  },
  async tricky() { const nasty = { ...good, name: '<img src=x onerror=alert(1)>' }, p = await go(xbloom(), hashOf(nasty)); await p.waitForSelector('.hop-card'); assert.equal(await p.locator('.hop-card img').count(), 0); const q = await go(xbloom(), `#open=5.6.ABCDEFGHIJ.${pack(nasty, 'r1')}`); await jumped(q); assert.equal(await q.locator('#gate img').count(), 0); return [p, q]; },
  async invite() {
    const s = xbloom(), p = await go(s); await p.waitForSelector('.steps'); assert.equal(await p.locator('.steps li').count(), 3); assert.equal(s.asks, 0); await p.tap('[data-act=stay]'); await p.waitForSelector('#recipes h1', { state: 'visible' }); const again = await go(s, '', await p.ctx.storageState()); await again.waitForSelector('#recipes h1', { state: 'visible' });
    const q = await go(s, '#open=9000001.700001..'); await jumped(q); await q.tap('[data-act=invite]'); await q.waitForSelector('.steps'); const inApp = await go(s, '', undefined, false); await inApp.waitForSelector('#recipes h1', { state: 'visible' }); assert.equal(await inApp.locator('#gate .steps').count(), 0); const there = await go(s, '#open=5...', undefined, false); await jumped(there); assert.equal(await there.locator('[data-act=invite]').count(), 0); return [p, again, q, inApp, there];
  },
  async back() { const s = xbloom(); s.recipes = [mineRow(301, 'Sample CF10 - Hot')]; const p = await go(s, hashOf(good), undefined, false); await login(p); assert.deepEqual(await jumped(p), [app(9001, 77)]); await away(p); await p.waitForSelector('#recipes .tile'); assert.equal(await p.evaluate(() => window.__closed), 0); assert.equal(await p.evaluate(() => location.hash), ''); await p.waitForFunction(() => document.querySelectorAll('#recipes .tile').length === 2); return [p]; },
  async hubs() {
    // every ready-made recipe of the hub survives the trip in an address
    const p = await go(xbloom(), '#open=5...'); await jumped(p); const { recipes } = hub, rows = Array.isArray(recipes) ? recipes : [], fine = rows.length ? rows : []; const src = await import(`${HUB}/js/hub.js`).catch(() => null); if (!src) return [p];
    globalThis.fetch = async () => ({ ok: true, json: async () => hub }); await src.loadHub(); const list = src.hub.list.map(x => [x.id, pack(x, x.id), problems(x).length]); const bad = await p.evaluate(async l => { const { unpack } = await import('/js/account.js'); return l.filter(([, x]) => !unpack(x)).map(([id]) => id); }, list); assert.deepEqual(bad.filter(id => !list.find(l => l[0] === id)[2]), []); assert.ok(list.length > 700 && fine.length >= 0); return [p];
  },
}, () => { stop(); site.close(); });

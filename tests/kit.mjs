// The Recipes app on an emulated iPhone, with a stand-in for xBloom that opens the sealed requests with the private half of a test key.
import crypto from 'node:crypto'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); export const { chromium, devices } = require('playwright');
export const ROOT = process.env.APP_ROOT || fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, ''); export const SHOTS = fileURLToPath(new URL('./shots/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
export function serve(root = ROOT) { return new Promise(ok => { const s = http.createServer((q, a) => { const p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)), f = p.endsWith('/') ? p + 'index.html' : p; if (!f.startsWith(root) || !fs.existsSync(f)) { a.writeHead(404); return a.end(); } a.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(a); }).listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() })); }); }
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 }), spki = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
const open = body => { const sealed = Buffer.from(JSON.parse(body), 'base64'); assert.equal(sealed.length % 128, 0); let out = ''; for (let i = 0; i < sealed.length; i += 128) { const m = crypto.privateDecrypt({ key: privateKey, padding: crypto.constants.RSA_NO_PADDING }, sealed.subarray(i, i + 128)); assert.equal(m[0], 0); assert.equal(m[1], 2); const z = m.indexOf(0, 2); assert.ok(z >= 10); out += m.subarray(z + 1).toString('latin1'); } return JSON.parse(out); };
export const xbloom = (more = {}) => ({ recipes: [], shared: [], byShare: {}, brews: null, adds: 0, asks: 0, log: [], next: 9001, token: 't-1', trouble: {}, ...more });
export const app = (id, by) => `xcoffee://xcoffeetest.chisalsoft.co/recipe?tableId=${id}&memberId=${by ?? ''}&region=us`;
let browser; export const start = async () => (browser ??= await chromium.launch({ args: ['--enable-features=CSSTextWrapPretty'] })); export const stop = () => browser?.close();
export async function phone(site, { server = xbloom(), hash = '', data, session, storage = {}, photos = {}, dark = false, size, still = false, safari = false, scale = 2, state, now, workers = 'block' } = {}) {
  await start(); const d = devices['iPhone 14 Pro'];
  const ctx = await browser.newContext({ userAgent: d.userAgent, viewport: size || { width: 393, height: 852 }, deviceScaleFactor: scale, hasTouch: true, isMobile: true, colorScheme: dark ? 'dark' : 'light', reducedMotion: still ? 'reduce' : 'no-preference', locale: 'en-GB', timezoneId: 'Europe/Paris', permissions: ['clipboard-read', 'clipboard-write'], storageState: state, serviceWorkers: workers });
  const page = await ctx.newPage(); page.setDefaultTimeout(6000); page.problems = []; page.ctx = ctx; page.server = server;
  page.on('console', m => ['error', 'warning'].includes(m.type()) && !/blocked by Playwright/.test(m.text()) && page.problems.push(`${m.type()}: ${m.text()}`)); page.on('pageerror', e => page.problems.push('error: ' + (e.stack || e)));
  if (now) await page.clock.setFixedTime?.(now);
  await page.addInitScript(({ data, session, storage, safari, photos }) => {
    if (!safari) Object.defineProperty(navigator, 'standalone', { get: () => true });
    window.__went = []; window.__closed = 0; window.close = () => { window.__closed++; }; navigation.addEventListener('navigate', e => { if (!/^http/.test(e.destination.url)) window.__went.push(e.destination.url); });
    addEventListener('DOMContentLoaded', () => { document.documentElement.style.setProperty('--top', '54px'); document.documentElement.style.setProperty('--low', '34px'); });
    if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
    if (data) localStorage.setItem('xb-app', JSON.stringify(data)); if (session) { localStorage.setItem('xb-session', JSON.stringify(session)); localStorage.setItem('xb-owner', String(session.memberId)); }
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, JSON.stringify(v));
    if (Object.keys(photos).length) { const r = indexedDB.open('xb-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => { const t = r.result.transaction('photos', 'readwrite'); for (const [id, b64] of Object.entries(photos)) t.objectStore('photos').put(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/jpeg' }), id); t.oncomplete = () => r.result.close(); }; }
  }, { data, session, storage, safari, photos });
  await ctx.route('**/account.js*', async r => { const res = await r.fetch(), src = await res.text(), swapped = src.replace(/const PUBLIC_KEY = '[^']+'/, `const PUBLIC_KEY = '${spki}'`); assert.notEqual(src, swapped); await r.fulfill({ response: res, body: swapped }); });
  await ctx.route('https://share-h5.xbloom.com/**', r => r.fulfill({ contentType: 'text/html', body: '<title>share page</title>' })); await ctx.route('https://claude.ai/**', r => r.fulfill({ contentType: 'text/html', body: '<title>finder</title>' }));
  await ctx.route('https://client-api.xbloom.com/**', async r => {
    const q = r.request(), path = new URL(q.url()).pathname.slice(1), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST' }, reply = (o, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(o) });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    server.asks++; if (server.trouble.slow) await new Promise(ok => setTimeout(ok, server.trouble.slow)); if (server.trouble.offline) return r.abort('internetdisconnected'); if (server.trouble.broken) return reply({}, 500);
    if (path === 'RecipeDetail.html') { const b = JSON.parse(q.postData()), x = server.byShare[b.tableIdOfRSA]; return x ? reply({ result: 'success', recipeVo: x }) : reply({ result: 'error', error: 'no such recipe' }); }
    if (path === 'tMemberLogin.thtml') { const b = JSON.parse(q.postData()); server.log.push(['login', b]); return b.password === 'right' ? reply({ result: 'success', token: server.token, member: { tableId: server.member || 77, theName: 'Test <b>User</b>' } }) : reply({ result: 'error', msg: 'Password error' }); }
    if (path === 'tRecipeDetail.thtml') { const b = JSON.parse(q.postData()), x = server.recipes.find(y => y.tableId === b.tableId); return x && !server.trouble.noRead ? reply({ result: 'success', recipeVo: x }) : reply({ result: 'error' }); }
    const b = open(q.postData()); server.log.push([path, b]);
    if (b.token !== server.token || b.memberId !== (server.member || 77)) return reply({ result: 'error', code: 10001, msg: 'token expired' });
    if (path === 'tuMyTeaRecipeCreated.tuhtml') return reply({ result: 'success', list: server.recipes.slice((b.pageNumber - 1) * b.countPerPage, b.pageNumber * b.countPerPage) });
    if (path === 'tuMyRecipeShared.tuhtml') return reply({ result: 'success', list: b.pageNumber === 1 ? server.shared : [] });
    if (path === 'tuBrewRecordList.tuhtml') return server.brews ? reply({ result: 'success', gList: [{ groupName: 'December', list: b.pageNumber === 1 ? server.brews : [] }] }) : reply({ result: 'error', msg: 'not allowed' });
    if (path === 'tuRecipeAdd.tuhtml') { server.adds++; const { pourDataJSONStr, token, memberId, ...f } = b, tableId = server.next++; server.recipes.unshift({ ...f, tableId, dose: server.trouble.changes ? 14 : f.dose, pourList: JSON.parse(pourDataJSONStr), shareRecipeLink: `https://share-h5.xbloom.com/?id=share${tableId}%3D%3D` }); if (server.trouble.noNumber) { server.recipes.shift(); return reply({ result: 'success' }); } if (server.trouble.dropAfterAdd) { server.trouble.dropAfterAdd = false; return r.abort('connectionreset'); } return reply({ result: 'success', tableId }); }
    throw new Error('unexpected request ' + path);
  });
  await page.goto(site.url + hash); await page.waitForTimeout(500); return page;
}
export const shot = (p, name) => p.screenshot({ path: SHOTS + name + '.png' });
/** The app is left and comes back. `gone`: how long that took by the phone's clock, which goes on from there. */
export const away = async (p, ms = 0, gone = 0) => { await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForTimeout(ms); if (gone) await later(p, gone); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); }); };
/** A finger that moves in real touch events: [[x, y], …], with `ms` between two of them. */
export async function finger(p, points, ms = 12, hold = 0) { const c = await p.context().newCDPSession(p); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: points[0][0], y: points[0][1] }] }); for (const [x, y] of points.slice(1)) { await p.waitForTimeout(ms); await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }); } if (hold) await p.waitForTimeout(hold); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await c.detach(); }
export const line = (a, b, n = 12) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
/** Moves the phone's clock on. */
export const later = (p, ms) => p.evaluate(ms => { const was = Date.now.bind(Date); Date.now = () => was() + ms; }, ms);
export const saved = p => p.evaluate(() => JSON.parse(localStorage.getItem('xb-app')));

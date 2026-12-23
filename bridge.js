// Opens recipes in the xBloom app, and first adds the ones that the owner's xBloom account does not have yet.
// Opened by itself, it lists the recipes in that account. On the Home Screen of an iPhone that list is an app of its own.
// It only ever adds and reads. It never changes or deletes a recipe, and talks to nobody but xBloom.
// Unofficial: the request format comes from the open-source projects credited in README.md.

const API = 'https://client-api.xbloom.com/';
const PUBLIC_KEY = 'MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC4LF40GZ72SdhMyl765K/i4nY5CPcHz2Q1IKWKZ9S79xmK7G8pUhbVf4EZLvnNF1+9IvOFQUKV5Z7ZNNviqSpnql9tAT+8+J/He0R7pcirvVSxgdr2i9V/C/gmqAEZ5qVTzRnd3uWdFoKzPdEBxP0IporJ1VBbCv90yBSOhVxO+QIDAQAB';
const HELLO = { interfaceVersion: 20240918, skey: 'testskey', clientType: 2, phoneType: 'Android', languageType: 0 };
const OPEN_READ = { interfaceVersion: 19700101, skey: 'testskey' };

/** What the "Open the app" button on xBloom's own page runs on an iPhone. `by` is the number of whoever made the recipe. */
const appLink = (id, by) => `xcoffee://xcoffeetest.chisalsoft.co/recipe?tableId=${id}&memberId=${by || ''}&region=us`;
const sharePage = share => `https://share-h5.xbloom.com/?id=${encodeURIComponent(share)}`;
const whole = v => (/^\d{1,12}$/.test(String(v ?? '')) && Number(v) > 0 ? Number(v) : null);

// ---------------------------------------------------------------- kept on this device only
const kept = {
  get(key, otherwise) { try { return JSON.parse(localStorage.getItem(key)) ?? otherwise; } catch { return otherwise; } },
  set(key, value) { try { value == null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(value)); } catch { /* private browsing: works, but forgets */ } },
};
let session = kept.get('xb-session', null);              // { memberId, token, name }. Never the password.
let made = kept.get('xb-made', {});                      // recipe id → { key, id } for what this page added
const remember = (id, entry) => { made[id] = entry; kept.set('xb-made', made); };
const numbers = kept.get('xb-numbers', {});              // share id → [recipe number, maker's number], once looked up

// ---------------------------------------------------------------- talking to xBloom
class Trouble extends Error { constructor(kind, message) { super(message); this.kind = kind; } }
const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
/** JSON in plain ASCII, so cutting it into blocks never splits a letter. */
const ascii = value => JSON.stringify(value).replace(/[\u0080-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const toNumber = list => list.reduce((n, b) => (n << 8n) | BigInt(b), 0n);

/** RSA with PKCS#1 v1.5 padding, as the xBloom app does it. Browsers do not offer this padding themselves. */
function seal(value) {
  const n = toNumber([...bytes(PUBLIC_KEY).slice(29, 157)]);   // the 128-byte modulus inside the key
  const text = new TextEncoder().encode(ascii(value));
  let out = '';
  for (let at = 0; at < text.length; at += 117) {
    const part = text.slice(at, at + 117);
    const pad = Array.from(crypto.getRandomValues(new Uint8Array(125 - part.length)), b => b || 1);
    let base = toNumber([0, 2, ...pad, 0, ...part]), result = 1n;
    for (let e = 65537; e; e >>= 1) { if (e & 1) result = result * base % n; base = base * base % n; }
    out += result.toString(16).padStart(256, '0').replace(/../g, h => String.fromCharCode(parseInt(h, 16)));
  }
  return btoa(out);
}

async function post(path, body, signed = false) {
  let answer;
  try {
    answer = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(20000) });
  } catch { throw new Trouble('offline', 'xBloom could not be reached. Check the connection and try again.'); }
  if (!answer.ok) throw new Trouble(signed && answer.status === 500 ? 'expired' : 'offline', `xBloom answered with an error (${answer.status}). Try again in a moment.`);
  try { return await answer.json(); } catch { throw new Trouble('offline', 'xBloom sent an answer that could not be read. Try again.'); }
}
const says = a => String(a?.msg || a?.message || a?.errorMsg || a?.error || a?.reason || '').replace(/\s+/g, ' ').trim().slice(0, 160);

async function signIn(email, password) {
  const a = await post('tMemberLogin.thtml', ascii({ ...HELLO, email, password }));
  if (a?.result !== 'success' || !a.token || a.member?.tableId == null) throw new Trouble('refused', says(a) || 'xBloom did not accept that email and password.');
  const memberId = Number(a.member.tableId);
  if (kept.get('xb-owner', memberId) !== memberId) forgetAccount();   // what is kept here belongs to another account
  session = { memberId, token: String(a.token), name: String(a.member.theName || email).slice(0, 60) };
  kept.set('xb-session', session); kept.set('xb-owner', memberId);
  if (onHomeScreen) navigator.storage?.persist?.().catch(() => {});
}
function endSession() { session = null; kept.set('xb-session', null); }
/** Signing out: nothing about the account stays on this device. */
function forgetAccount() {
  endSession();
  book = []; opened = {}; made = {}; problem = null; find = ''; kind = 'all';
  for (const key of ['xb-owner', 'xb-book', 'xb-opened', 'xb-made']) kept.set(key, null);
}

/** A request that needs the sign-in. */
async function ask(path, fields) {
  if (!session) throw new Trouble('expired', 'Sign in first.');
  const a = await post(path, JSON.stringify(seal({ ...HELLO, memberId: session.memberId, token: session.token, ...fields })), true);
  if (a?.result === 'success') return a;
  if ([a?.code, a?.errorCode, a?.resultCode].some(c => Number(c) === 10001 || Number(c) === 20003)) throw new Trouble('expired', 'Your xBloom sign-in has ended. Sign in again.');
  throw new Trouble('refused', says(a) ? `xBloom refused it: ${says(a)}` : 'xBloom refused it without giving a reason.');
}

// ---------------------------------------------------------------- recipes
const PATTERNS = { 1: 'centered', 2: 'spiral', 3: 'circular' }, CUPS = { 1: 'xpod', 2: 'omni', 3: 'other', 4: 'tea' };
/** xBloom shows everything above 95° as boiling (98) and everything below 40° as room temperature (20). */
const heat = t => (t > 95 ? 98 : t < 40 ? 20 : t);
const between = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;

/** The recipe the recipe book put in the address. Nothing unexpected gets past this. */
export function unpack(packed) {
  let r;
  try { r = JSON.parse(new TextDecoder().decode(bytes(packed.replace(/-/g, '+').replace(/_/g, '/')))); } catch { return null; }
  const fine = r?.v === 1 && /^[\w-]{1,60}$/.test(r.id) && typeof r.n === 'string' && r.n.trim() && r.n.length <= 60
    && between(r.d, 1, 31) && between(r.r, 5, 25) && between(r.g, 1, 80) && between(r.s, 60, 120) && [1, 2, 3].includes(r.c)
    && Array.isArray(r.p) && between(r.p.length, 1, 9) && r.p.every(p => Array.isArray(p) && typeof p[0] === 'string' && p[0].length <= 30
      && between(p[1], 1, 240) && between(p[2], 20, 98) && between(p[3], 3, 3.5) && PATTERNS[p[4]] && between(p[5], 0, 59) && [1, 2].includes(p[6]) && [1, 2].includes(p[7]))
    && (r.b === undefined || (Array.isArray(r.b) && between(r.b[0], 1, 240) && between(r.b[1], 20, 98)));
  return fine ? { ...r, h: /^#[0-9a-f]{6}$/i.test(r.h || '') ? r.h : '#5b6b82' } : null;
}
const water = r => r.p.reduce((n, p) => n + p[1], 0);
const keyOf = r => JSON.stringify([r.n, r.d, r.r, r.g, r.s, r.c, r.p, ...(r.b ? [r.b] : [])]);

const body = (r, stamp) => ({
  theName: r.n.trim(), dose: r.d, grandWater: r.r, grinderSize: r.g, rpm: r.s, cupType: r.c, adaptedModel: 1,
  isEnableBypassWater: r.b ? 1 : 2, ...(r.b ? { bypassVolume: r.b[0], bypassTemp: r.b[1] } : {}), isSetGrinderSize: 1, theColor: r.h, theSubsetId: 0, subSetType: 2, appPlace: [4], createTimeStamp: stamp, isShortcuts: 2,
  pourDataJSONStr: ascii(r.p.map(([theName, volume, temperature, flowRate, pattern, pausing, before, after]) =>
    ({ theName, volume, temperature, flowRate, pattern, pausing, isEnableVibrationBefore: before, isEnableVibrationAfter: after }))),
});

async function list(which) {
  const all = [];
  for (let page = 1; page <= 10; page++) {
    const a = await ask(which, { pageNumber: page, countPerPage: 100, adaptedModel: 1 });
    const rows = Array.isArray(a.list) ? a.list : [];
    all.push(...rows);
    if (rows.length < 100) break;
  }
  return all;
}
async function read(tableId) {
  const a = await post('tRecipeDetail.thtml', ascii({ ...OPEN_READ, tableId: Number(tableId) }));
  return a?.result === 'success' ? a.recipeVo : null;
}
const shareLink = raw => (/^https:\/\/share-h5\.xbloom\.com\/\S*[?&]id=/.test(raw?.shareRecipeLink || '') ? raw.shareRecipeLink : null);
/** Extra water that goes straight into the cup at the end, as [ml, °C]. */
const extra = raw => (Number(raw.isEnableBypassWater) === 1 && Number(raw.bypassVolume) > 0 ? [Number(raw.bypassVolume), heat(Number(raw.bypassTemp))] : null);
/** Whether what xBloom has stored brews the same as `r`. */
const matches = (raw, r) => [[raw.dose, r.d], [raw.grandWater, r.r], [raw.grinderSize, r.g], [raw.rpm, r.s], [raw.cupType, r.c]].every(([a, b]) => Number(a) === b)
  && String(extra(raw)) === String(r.b || null) && Array.isArray(raw.pourList) && raw.pourList.length === r.p.length
  && raw.pourList.every((p, i) => [p.volume, heat(Number(p.temperature)), p.flowRate, p.pattern, p.pausing || 0, p.isEnableVibrationBefore, p.isEnableVibrationAfter]
    .every((v, k) => Number(v) === r.p[i][k + 1]));

/** Adds the recipe unless the account already has it, and returns its number in xBloom. */
async function add(r) {
  const key = keyOf(r), before = made[r.id]?.key === key ? made[r.id] : null;
  if (before?.id) return { id: before.id, was: true };
  // Another phone may have added it, or the connection may have dropped just after it was added.
  let stored = (await list('tuMyTeaRecipeCreated.tuhtml'))
    .find(x => whole(x?.tableId) && ((before && Number(x.createTimeStamp) === before.stamp) || (String(x.theName).trim() === r.n.trim() && matches(x, r))));
  const was = Boolean(stored);
  if (!was) {
    const stamp = Date.now();
    remember(r.id, { key, stamp });
    const { tableId } = await ask('tuRecipeAdd.tuhtml', body(r, stamp));
    stored = (whole(tableId) && await read(tableId).catch(() => null))
      || (await list('tuMyTeaRecipeCreated.tuhtml').catch(() => [])).find(x => (whole(tableId) ? Number(x.tableId) === Number(tableId) : Number(x.createTimeStamp) === stamp)) || { tableId };
  }
  const id = whole(stored.tableId);
  if (!id) throw new Trouble('nonumber', 'It is in your xBloom account now, but xBloom did not say where. Open the app and look under your own recipes.');
  remember(r.id, { key, id });
  return { id, was, differs: Boolean(stored.pourList) && !matches(stored, r) };
}

/** The number of a shared recipe, from the id in its share link. */
async function lookUp(share) {
  if (!numbers[share]) {
    const { recipeVo } = await post('RecipeDetail.html', ascii({ ...OPEN_READ, tableIdOfRSA: share })) || {};
    if (!whole(recipeVo?.tableId)) throw new Trouble('gone', 'xBloom did not find this recipe. It may have been deleted.');
    numbers[share] = [whole(recipeVo.tableId), whole(recipeVo.creatorId)];
    kept.set('xb-numbers', numbers);
  }
  return numbers[share];
}

/** A recipe as the recipe book stores it. */
export function forBook(raw) {
  const water = Number(raw.grandWater) || 0, dose = Number(raw.dose) || null, more = extra(raw);
  return {
    name: String(raw.theName || 'Recipe').replace(/\s+/g, ' ').trim().slice(0, 120), cup: CUPS[raw.cupType] || 'omni', dose,
    ratio: water > 25 && dose ? Math.round(water / dose * 10) / 10 : water || null, grind: Number(raw.grinderSize) || null, rpm: Number(raw.rpm) || null,
    pours: (Array.isArray(raw.pourList) ? raw.pourList : []).map((p, i) => ({
      name: String(p.theName || (i ? `Pour ${i + 1}` : 'Bloom')).slice(0, 30), ml: Number(p.volume), temp: Number(p.temperature), pause: Number(p.pausing) || 0,
      flow: Number(p.flowRate) || null, pattern: PATTERNS[p.pattern] || null,
      shake: { '11': 'both', '12': 'before', '21': 'after' }[`${Number(p.isEnableVibrationBefore) || 2}${Number(p.isEnableVibrationAfter) || 2}`] || 'none',
    })),
    ...(more ? { bypass: { ml: more[0], temp: more[1] } } : {}), ...(/^#[0-9a-f]{6}$/i.test(raw.theColor || '') ? { color: raw.theColor } : {}),
    link: shareLink(raw) || '', xbId: whole(raw.tableId), xbBy: whole(raw.creatorId), from: 'xbloom',
  };
}
async function mine() {
  const [own, saved] = await Promise.all([list('tuMyTeaRecipeCreated.tuhtml'), list('tuMyRecipeShared.tuhtml').catch(e => { if (e.kind === 'expired') throw e; return []; })]);
  const seen = new Set();
  return [...own.map(x => ({ ...x, creatorId: x.creatorId || session.memberId })), ...saved].filter(x => whole(x?.tableId) && x.cupType !== 4 && !seen.has(String(x.tableId)) && seen.add(String(x.tableId))).map(forBook);
}

// ---------------------------------------------------------------- the page
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
class Safe { constructor(s) { this.s = s; } }
const show = v => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(show).join('') : v == null || v === false ? '' : String(v).replace(/[&<>"']/g, c => ESC[c]));
const html = (parts, ...values) => new Safe(parts.reduce((out, p, i) => out + p + (i < values.length ? show(values[i]) : ''), ''));
const main = document.querySelector('main');
const draw = (markup, look = '') => { main.className = look; main.innerHTML = markup.s; scrollTo(0, 0); };
const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const icon = d => new Safe(`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
const tick = icon('<path d="m5 12.8 4.500 4.500L19 7"/>'), arrow = icon('<path d="M7.500 16.500 16.800 7.200M9 7h8v8"/>');
const dots = icon('<g stroke-width="3.200"><path d="M5.500 12h.01M12 12h.01M18.500 12h.01"/></g>'), lens = icon('<circle cx="10.800" cy="10.800" r="6"/><path d="m15.400 15.400 4.100 4.100"/>');
const copying = icon('<rect x="8.500" y="8.500" width="11" height="11.500" rx="2.500"/><path d="M15.500 8.500V6.500A2.500 2.500 0 0 0 13 4H7a2.500 2.500 0 0 0-2.500 2.500V13A2.500 2.500 0 0 0 7 15.500h1.500"/>');
const door = icon('<path d="M13 4.500H7.500a2.500 2.500 0 0 0-2.500 2.500v10a2.500 2.500 0 0 0 2.500 2.500H13M10.500 12H20M16.500 8.300l3.700 3.700-3.700 3.700"/>');
const sharing = icon('<path d="M12 14.500V4M8.300 7.300 12 3.700l3.700 3.600"/><path d="M8.500 10.500H7a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.500a2 2 0 0 0-2-2h-1.500"/>');
const adding = icon('<rect x="4.500" y="4.500" width="15" height="15" rx="4"/><path d="M12 8.500v7M8.500 12h7"/>');
const KINDS = {
  iced: ['Iced', icon('<path d="M12 3.500v17M4.640 7.750l14.720 8.500M19.360 7.750 4.640 16.250"/><path d="M9.700 5.200 12 7.300l2.300-2.100M9.700 18.800l2.300-2.100 2.300 2.100M4.900 10.900l3-.8-.8-3M19.100 13.100l-3 .8.8 3M4.900 13.100l3 .8-.8 3M19.100 10.900l-3-.8.8-3"/>')],
  hot: ['Hot', icon('<path d="M4.800 10.500h11.400v4.700a4.300 4.300 0 0 1-4.300 4.300H9.100a4.300 4.300 0 0 1-4.300-4.300v-4.700Z"/><path d="M16.200 11.900h1a2.500 2.500 0 0 1 0 5h-1.400"/><path d="M8.300 7.500c0-1.100 1-1.300 1-2.500M12.300 7.500c0-1.100 1-1.300 1-2.500"/>')],
};

/** On the Home Screen the page is an app of its own. A tap on a recipe there opens xBloom with no browser in between. */
const onHomeScreen = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const canBeAdded = !onHomeScreen && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

/** The water in the cup while a recipe runs, as a line across its tile. A step is [ml, ml per second, seconds of pause]. */
function rise(steps) {
  const T = steps.reduce((t, [ml, flow, pause]) => t + ml / flow + pause, 0), W = steps.reduce((w, [ml]) => w + ml, 0);
  if (!(T > 0 && W > 0)) return null;
  let t = 0, w = 0, d = 'M0 100';
  const point = () => { d += `L${(t / T * 360).toFixed(1)} ${(100 - w / W * 92).toFixed(1)}`; };
  for (const [ml, flow, pause] of steps) { t += ml / flow; w += ml; point(); t += pause; point(); }
  return { time: clock(T), line: html`<svg class="curve" viewBox="0 0 360 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>` };
}
/** The same tile as in the recipe book, so it is clear which recipe this is. */
function tile(r) {
  const { time, line } = rise(r.p.map(p => [p[1], p[3], p[5]]));
  return html`<div class="tile" style="--c:${r.h}">${line}<h2>${r.n}</h2><p>${[`${r.d} g`, `Grind ${r.g}`, `1:${r.r}`, r.i && `${r.i} g ice`, time].filter(Boolean).join(' · ')}</p></div>`;
}
const signInForm = (message = '') => html`<form id="sign-in">
  <label><span>Email</span><input name="email" type="email" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>
  <label><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
  <p class="bad" role="alert">${message}</p>
  <button class="solid">Sign in to xBloom</button>
  <p class="soft">Your password goes only to xBloom and is not kept. This device stays signed in until you sign out. This helper is not made by xBloom.</p>
  <details><summary>I sign in with Google, Apple or a code</summary><p class="soft">Set a password in your profile in the xBloom app first. Then sign in here with your email and that password.</p></details></form>`;

let recipe = null, busy = false;

function askSignIn(message) {
  draw(html`${recipe ? tile(recipe) : ''}<h1>Sign in to xBloom once</h1><p class="soft">${recipe ? 'After this, recipes from your recipe book are added to your account and opened by themselves.'
    : 'The recipes in your account then show up here, and a tap opens them in the xBloom app.'}</p>${signInForm(message)}`);
}

// ---------------------------------------------------------------- one recipe, on its way to xBloom
const loaded = new Promise(done => (document.readyState === 'complete' ? done() : addEventListener('load', done, { once: true })));
let away = null;   // null: no jump tried. false: tried. true: the app has taken over.
/** Only once this page is on screen, so that the phone's question appears over it and not over an empty one. */
async function jump(href) {
  await loaded;
  await new Promise(done => setTimeout(done, 80));
  away = false;
  location.href = href;
}
/** A recipe that xBloom has: straight into the app, with a button in case the phone does not follow by itself. */
function openNow([id, by], share) {
  draw(html`${recipe ? tile(recipe) : ''}<div class="status done" role="status"><b>Opening in xBloom</b><p class="soft">If nothing happens, tap the button.</p></div>
    <a class="solid" href="${appLink(id, by)}">Open in xBloom ${arrow}</a>${share ? html`<a class="btn" href="${sharePage(share)}">See it on xBloom’s page</a>` : ''}
    ${canBeAdded ? html`<button class="quiet" data-act="invite">Open recipes without Safari</button>` : ''}`);
  jump(appLink(id, by));
}
async function openShared(share) {
  if (!numbers[share]) draw(html`${recipe ? tile(recipe) : ''}<div class="status" role="status"><span class="spin"></span><b>Opening in xBloom</b></div>`);
  try { openNow(await lookUp(share), share); } catch (e) { failed(e, () => openShared(share), share); }
}
async function addAndOpen() {
  if (!session) return askSignIn();
  draw(html`${tile(recipe)}<div class="status" role="status"><span class="spin"></span><b>Adding to xBloom</b></div>`);
  try {
    const { id, was, differs } = await add(recipe), href = appLink(id, session.memberId);
    draw(html`${tile(recipe)}<div class="status done" role="status"><span class="ok">${tick}</span><b>${was ? 'Already in your xBloom' : 'Added to your xBloom'}</b>
      ${differs ? html`<p class="soft">xBloom stored some numbers differently. Check them in the app before you brew.</p>` : ''}</div>
      <a class="solid" href="${href}">Open in xBloom ${arrow}</a><button data-act="home">My xBloom recipes</button>`);
    if (!differs) jump(href);
  } catch (e) { failed(e, addAndOpen); }
}
let again = null;
function failed(e, retry, share) {
  if (e.kind === 'expired') { endSession(); return askSignIn(e.message); }
  if (!e.kind) console.error(e);
  again = retry;
  draw(html`${recipe ? tile(recipe) : ''}<h1>${e.kind === 'nonumber' ? 'Almost there' : 'That did not work'}</h1><p class="soft">${e.kind ? e.message : 'Something went wrong on this page. Try again.'}</p>
    ${e.kind === 'nonumber' ? '' : html`<button class="solid" data-act="again">Try again</button>`}${share ? html`<a class="btn" href="${sharePage(share)}">See it on xBloom’s page</a>` : html`<button data-act="home">My xBloom recipes</button>`}`);
}

// ---------------------------------------------------------------- the list of recipes in the account
let book = kept.get('xb-book', []);          // as it was last time, so it is there at once and without a connection
let opened = kept.get('xb-opened', {});      // recipe number → when it was last opened from this list
let find = '', kind = 'all', loading = false, checked = 0, problem = null;
const kindOf = r => (/\b(iced?|cold)\b/i.test(r.name) ? 'iced' : /\bhot\b/i.test(r.name) ? 'hot' : '');
const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const steps = html`<ol class="steps">
  <li><span>${sharing}</span><p>Tap <b>Share</b>. If you don’t see it, tap the menu button beside the address first.</p></li>
  <li><span>${adding}</span><p>Scroll down to <b>Add to Home Screen</b>, then tap <b>Add</b>.</p></li>
  <li><img src="icon.png" alt="" width="44" height="44"><p>Open <b>Recipes</b> from your Home Screen and sign in to xBloom once.</p></li></ol>`;
function invite() {
  draw(html`<img class="app" src="icon.png" alt="" width="84" height="84"><h1>Your xBloom recipes, one tap away</h1>
    <p class="soft">Put this page on your Home Screen and it becomes an app of its own. It lists the recipes in your xBloom account and opens them in xBloom, without Safari.</p>${steps}
    ${session || book.length ? html`<button data-act="home">Use the list here</button>` : html`<details><summary>Use it here in the browser</summary>${signInForm()}</details>`}`);
}

function home() {
  recipe = null; away = null;
  if (!session && !book.length) return canBeAdded ? invite() : askSignIn();
  draw(html`<header class="head"><h1>Recipes</h1><button class="round" data-act="menu" aria-label="More" aria-haspopup="dialog">${dots}</button></header>
    ${canBeAdded ? html`<details class="card"><summary>Open them without Safari</summary><p class="soft">Put this list on your Home Screen. A tap on a recipe then goes straight to xBloom.</p>${steps}</details>` : ''}
    <div class="find"><label class="search">${lens}<input id="q" type="search" placeholder="Search your recipes" aria-label="Search your recipes" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" value="${find}"></label></div>
    <div id="list"></div>`, 'list');
  fill(); refresh();
}
/** Any colour a recipe can have in xBloom, made just dark enough for white text. */
function shade(hex) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const light = by => [.2126, .7152, .0722].reduce((sum, part, i) => { const v = rgb[i] * by / 255; return sum + part * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); }, 0);
  let by = 1;
  while (light(by) > .34) by -= .03;
  return `rgb(${rgb.map(v => Math.round(v * by)).join(' ')})`;
}
function card(r, wide) {
  const flow = rise(r.pours.filter(p => p.ml > 0).map(p => [p.ml, p.flow || 3.2, p.pause])), [word, mark] = KINDS[kindOf(r)] || [];
  return html`<a class="tile ${wide ? 'wide' : ''}" style="--c:${shade(r.color || '#5b6b82')}" href="${appLink(r.xbId, r.xbBy)}" data-act="opened" data-id="${r.xbId}" aria-label="Open ${r.name} in xBloom">
    ${flow?.line}${mark ? html`<span class="badge">${mark}${wide ? word : ''}</span>` : ''}<b>${r.name}</b>
    <span class="numbers">${[r.dose && `${r.dose} g`, wide && r.grind && `Grind ${r.grind}`, r.ratio && `1:${r.ratio}`, wide && flow?.time].filter(Boolean).join(' · ')}</span><span class="go">${arrow}</span></a>`;
}
function fill(glide) {
  const root = document.getElementById('list');
  if (!root) return;
  const kinds = Object.keys(KINDS).filter(k => book.some(r => kindOf(r) === k)), words = plain(find).split(/\s+/).filter(Boolean);
  if (!kinds.includes(kind)) kind = 'all';
  const shown = book.filter(r => (kind === 'all' || kindOf(r) === kind) && words.every(w => plain(`${r.name} ${r.dose} g grind ${r.grind} 1:${r.ratio}`).includes(w)))
    .sort((a, b) => (opened[b.xbId] || 0) - (opened[a.xbId] || 0));
  const write = () => {
    root.innerHTML = html`${problem ? html`<div class="note" role="status"><span>${problem.text}</span><button data-act="${problem.act}">${problem.act === 'enter' ? 'Sign in' : 'Try again'}</button></div>` : ''}
      ${kinds.length && book.length > 3 ? html`<div class="chips" role="group" aria-label="Show">${[['all', ['All']], ...kinds.map(k => [k, KINDS[k]])].map(([id, [label, mark]]) => html`<button data-act="kind" data-kind="${id}" aria-pressed="${kind === id ? 'true' : 'false'}">${mark}${label}</button>`)}</div>` : ''}
      ${shown.length ? html`<div class="grid">${shown.map((r, i) => card(r, i === 0 && !words.length))}</div>`
        : loading && !book.length ? html`<div class="grid" aria-label="Loading">${[1, 0, 0, 0, 0].map(wide => html`<div class="tile ghost ${wide ? 'wide' : ''}"></div>`)}</div>`
        : book.length ? html`<p class="none"><b>No match${find.trim() ? html` for “${find.trim()}”` : ''}</b>Try a part of the name, or a number such as 1:16.</p>`
        : problem ? '' : html`<p class="none"><b>No recipes yet</b>Recipes that you make or save in xBloom show up here. So do the ones your recipe book adds.</p>`}`.s;
  };
  if (!glide || matchMedia('(prefers-reduced-motion: reduce)').matches) return write();
  // Every tile slides from where it was to where it is now, the big one above the others, and new ones fade in.
  const tiles = () => [...root.querySelectorAll('a.tile')], was = new Map(tiles().map(el => [el.dataset.id, el.getBoundingClientRect()]));
  write();
  for (const el of tiles()) {
    const a = was.get(el.dataset.id), b = el.getBoundingClientRect();
    if (b.top > innerHeight * 1.5) break;
    if (!a) el.animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.2, .9, .25, 1)' });
    else if (a.left !== b.left || a.top !== b.top) el.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }].map(f => ({ ...f, zIndex: el.matches('.wide') ? 1 : 0 })), { duration: 460, easing: 'cubic-bezier(.2, .9, .25, 1)' });
  }
}
/** Asks xBloom for the list again. Meanwhile, and if that fails, the last one stays usable: opening a recipe needs no sign-in. */
async function refresh() {
  const who = session;
  if (!who || loading) return;
  loading = true; fill();
  try {
    const list = await mine();
    if (session === who) { book = list; kept.set('xb-book', book); checked = Date.now(); problem = null; }
  } catch (e) {
    if (session === who) {
      if (!e.kind) console.error(e);
      if (e.kind === 'expired') { endSession(); if (!book.length) { loading = false; return askSignIn(e.message); } }
      problem = e.kind === 'expired' ? { text: 'Your xBloom sign-in has ended. You can still open these recipes.', act: 'enter' } : { text: e.kind ? e.message : 'The list could not be refreshed.', act: 'reload' };
    }
  }
  loading = false; fill(true);
  if (session !== who) refresh();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (away !== null) away = true; return; }
  if (away) {
    // Back from xBloom. In a browser this tab has done its work, and where it may not close itself it simply stays. On the Home Screen the list comes next.
    away = null;
    return onHomeScreen ? goHome() : window.close();
  }
  if (!document.getElementById('list')) return;
  fill(true);
  if (Date.now() - checked > 15000) refresh();
});

function menu() {
  const d = document.createElement('dialog');
  d.setAttribute('aria-label', 'More');
  d.innerHTML = html`<p class="soft">${session ? `Signed in as ${session.name}` : 'Not signed in'}</p>
    ${book.length ? html`<button class="row" data-act="copy">${copying}<span>Copy my recipes<small id="copied" role="status">To paste them into your recipe book</small></span></button>` : ''}
    ${session ? html`<button class="row" data-act="out">${door}<span>Sign out<small>Also clears this list from the device</small></span></button>` : html`<button class="row" data-act="enter">${door}<span>Sign in</span></button>`}
    <button class="solid" data-act="shut">Done</button>`.s;
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target === d) shut(); });
  document.body.append(d);
  d.showModal();
}
async function shut() {
  const d = document.querySelector('dialog[open]');
  if (!d) return;
  await d.animate([{ translate: '0 0' }, { translate: '0 100%' }], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
  d.close();
}

function goHome() { history.replaceState(null, '', location.pathname); home(); }
const acts = {
  home: goHome,
  invite,
  again: () => again?.(),
  reload: () => { problem = null; refresh(); },
  // The link itself opens xBloom. This only remembers it, so that the recipe is at the top next time.
  opened: el => { opened[el.dataset.id] = Date.now(); kept.set('xb-opened', opened); },
  kind: el => { kind = el.dataset.kind; fill(true); },
  menu,
  shut,
  enter: () => { shut(); recipe = null; askSignIn(); },
  out: () => { shut(); forgetAccount(); goHome(); },
  copy: () => {
    const say = document.getElementById('copied');
    navigator.clipboard.writeText(JSON.stringify({ app: 'xbloom-recipe-book', recipes: book })).then(
      () => { say.textContent = `Copied ${book.length} ${book.length === 1 ? 'recipe' : 'recipes'}. Open your recipe book, tap + and choose “Paste a recipe list”.`; say.className = 'good'; },
      () => { say.textContent = 'Copying was not allowed. Try again.'; });
  },
};
addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el) acts[el.dataset.act]?.(el); });
addEventListener('touchstart', () => {}, { passive: true });   // without it, iPhones show no pressed state
addEventListener('input', e => { if (e.target.id === 'q') { find = e.target.value; fill(true); } });
addEventListener('keydown', e => { if (e.target.id === 'q' && e.key === 'Enter') e.target.blur(); });
addEventListener('submit', async e => {
  e.preventDefault();
  if (busy) return;
  busy = true;
  const form = e.target, button = form.querySelector('button.solid'), bad = form.querySelector('.bad');
  button.disabled = true; button.textContent = 'Signing in'; bad.textContent = '';
  try {
    await signIn(form.email.value.trim(), form.password.value);
    form.reset();
    recipe ? addAndOpen() : home();
  } catch (err) {
    bad.textContent = err.kind ? err.message : 'Something went wrong on this page. Try again.';
    button.disabled = false; button.textContent = 'Sign in to xBloom';
  } finally { busy = false; }
});

const shareId = v => { try { const id = decodeURIComponent(v || ''); return /^[\w+/=-]{8,200}$/.test(id) ? id : null; } catch { return null; } };
/**
 * What the recipe book puts in the address. `recipe` is a packed recipe, there to be shown or added:
 * #open=number.maker.share.recipe   xBloom has it, and its number is known
 * #share=share.recipe               xBloom has it, and the number has to be looked up
 * #r=recipe                         xBloom does not have it yet
 * Without any of these: the list of recipes in the account.
 */
function start() {
  const [, what, rest = ''] = /^#(open|share|r)=(.*)$/.exec(location.hash) || [], part = rest.split('.');
  if (!what) return home();
  recipe = unpack({ open: part[3], share: part[1], r: part[0] }[what] || ''); away = null;
  if (what === 'open' && whole(part[0])) return openNow([whole(part[0]), whole(part[1])], shareId(part[2]));
  if (what === 'share' && shareId(part[0])) return openShared(shareId(part[0]));
  if (what === 'r' && recipe) return addAndOpen();
  draw(html`<h1>This recipe cannot be read</h1><p class="soft">Go back to your recipe book and open it again from there.</p><button data-act="home">My xBloom recipes</button>`);
}
addEventListener('hashchange', start);
start();

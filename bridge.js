// Opens recipes in the xBloom app, and first adds the ones that the owner's xBloom account does not have yet.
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
const made = kept.get('xb-made', {});                    // recipe id → { key, id } for what this page added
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
  session = { memberId: Number(a.member.tableId), token: String(a.token), name: String(a.member.theName || email).slice(0, 60) };
  kept.set('xb-session', session);
}
function signOut() { session = null; kept.set('xb-session', null); }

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
    name: String(raw.theName || 'Recipe').replace(/\s+/g, ' ').trim().slice(0, 60), cup: CUPS[raw.cupType] || 'omni', dose,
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
const draw = markup => { main.innerHTML = markup.s; main.scrollTop = 0; };
const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const tick = new Safe('<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.8 4.5 4.5L19 7"/></svg>');
const arrow = new Safe('<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 16.5 16.8 7.2M9 7h8v8"/></svg>');

/** The same tile as in the recipe book, so it is clear which recipe this is. */
function tile(r) {
  const T = r.p.reduce((t, p) => t + p[1] / p[3] + p[5], 0), W = water(r);
  let t = 0, w = 0, d = 'M0 100';
  for (const p of r.p) { t += p[1] / p[3]; w += p[1]; d += `L${(t / T * 360).toFixed(1)} ${(100 - w / W * 92).toFixed(1)}`; t += p[5]; d += `L${(t / T * 360).toFixed(1)} ${(100 - w / W * 92).toFixed(1)}`; }
  return html`<div class="tile" style="--c:${r.h}"><svg class="curve" viewBox="0 0 360 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>
    <h2>${r.n}</h2><p>${[`${r.d} g`, `Grind ${r.g}`, `1:${r.r}`, r.i && `${r.i} g ice`, clock(T)].filter(Boolean).join(' · ')}</p></div>`;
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
  draw(recipe ? html`${tile(recipe)}<h1>Sign in to xBloom once</h1><p class="soft">After this, recipes from your recipe book are added to your account and opened by themselves.</p>${signInForm(message)}`
    : html`<h1>xBloom helper</h1><p class="soft">It opens recipes from your recipe book in the xBloom app, and adds the ones that your account does not have yet.</p>${signInForm(message)}`);
}

const loaded = new Promise(done => (document.readyState === 'complete' ? done() : addEventListener('load', done, { once: true })));
let away = null;   // null: no jump tried. false: tried. true: the app has taken over.
/** Only once this page is on screen, so that the phone's question appears over it and not over an empty one. */
async function jump(href) {
  await loaded;
  await new Promise(done => setTimeout(done, 80));
  away = false;
  location.href = href;
}
document.addEventListener('visibilitychange', () => {
  if (away === null) return;
  if (document.hidden) away = true;
  // Back from xBloom: this tab has done its work. Where a browser does not let a page close itself, it simply stays.
  else if (away) { away = null; window.close(); }
});
/** A recipe that xBloom has: straight into the app, with a button in case the phone does not follow by itself. */
function openNow([id, by], share) {
  draw(html`${recipe ? tile(recipe) : ''}<div class="status done" role="status"><b>Opening in xBloom</b><p class="soft">If nothing happens, tap the button.</p></div>
    <a class="solid" href="${appLink(id, by)}">Open in xBloom ${arrow}</a>${share ? html`<a class="btn" href="${sharePage(share)}">See it on xBloom’s page</a>` : ''}`);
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
  if (e.kind === 'expired') { signOut(); return askSignIn(e.message); }
  if (!e.kind) console.error(e);
  again = retry;
  draw(html`${recipe ? tile(recipe) : ''}<h1>${e.kind === 'nonumber' ? 'Almost there' : 'That did not work'}</h1><p class="soft">${e.kind ? e.message : 'Something went wrong on this page. Try again.'}</p>
    ${e.kind === 'nonumber' ? '' : html`<button class="solid" data-act="again">Try again</button>`}${share ? html`<a class="btn" href="${sharePage(share)}">See it on xBloom’s page</a>` : html`<button data-act="home">My xBloom recipes</button>`}`);
}
let book = [];
async function home() {
  recipe = null; away = null;
  if (!session) return askSignIn();
  draw(html`<h1>My xBloom recipes</h1><div class="status" role="status"><span class="spin"></span><b>Loading</b></div>`);
  try { book = await mine(); } catch (e) { return failed(e, home); }
  draw(html`<h1>My xBloom recipes</h1>
    ${book.length ? html`<button class="solid" data-act="copy">Copy my recipes</button><p class="soft" id="copied" role="status">Then open your recipe book, tap + and choose “Paste a recipe list”.</p>
    <ul>${book.map(r => html`<li><a href="${appLink(r.xbId, r.xbBy)}"><b>${r.name}</b><span>${[r.dose && `${r.dose} g`, r.grind && `Grind ${r.grind}`, r.ratio && `1:${r.ratio}`].filter(Boolean).join(' · ')}</span></a></li>`)}</ul>`
    : html`<p class="soft">There are no recipes in this account yet.</p>`}
    <p class="soft account">Signed in as ${session.name}</p><button data-act="out">Sign out</button>`);
}

addEventListener('click', e => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'home') { history.replaceState(null, '', location.pathname); home(); }
  if (act === 'again') again?.();
  if (act === 'out') { signOut(); askSignIn(); }
  if (act === 'copy') {
    const say = document.getElementById('copied');
    navigator.clipboard.writeText(JSON.stringify({ app: 'xbloom-recipe-book', recipes: book })).then(
      () => { say.textContent = `Copied ${book.length} ${book.length === 1 ? 'recipe' : 'recipes'}. Open your recipe book, tap + and choose “Paste a recipe list”.`; say.className = 'good'; },
      () => { say.textContent = 'Copying was not allowed. Try again.'; });
  }
});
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
 */
function start() {
  const [, kind, rest = ''] = /^#(open|share|r)=(.*)$/.exec(location.hash) || [], part = rest.split('.');
  if (!kind) return home();
  recipe = unpack({ open: part[3], share: part[1], r: part[0] }[kind] || ''); away = null;
  if (kind === 'open' && whole(part[0])) return openNow([whole(part[0]), whole(part[1])], shareId(part[2]));
  if (kind === 'share' && shareId(part[0])) return openShared(shareId(part[0]));
  if (kind === 'r' && recipe) return addAndOpen();
  draw(html`<h1>This recipe cannot be read</h1><p class="soft">Go back to your recipe book and open it again from there.</p><button data-act="home">My xBloom recipes</button>`);
}
addEventListener('hashchange', start);
start();

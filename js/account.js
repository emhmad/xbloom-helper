// The owner's xBloom account: signing in, reading its recipes and its brews, adding a recipe.
// It only ever adds and reads. It never changes or deletes anything there, and talks to nobody but xBloom.
// Unofficial: the request format comes from the open-source projects credited in README.md.

const API = 'https://client-api.xbloom.com/';
const PUBLIC_KEY = 'MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC4LF40GZ72SdhMyl765K/i4nY5CPcHz2Q1IKWKZ9S79xmK7G8pUhbVf4EZLvnNF1+9IvOFQUKV5Z7ZNNviqSpnql9tAT+8+J/He0R7pcirvVSxgdr2i9V/C/gmqAEZ5qVTzRnd3uWdFoKzPdEBxP0IporJ1VBbCv90yBSOhVxO+QIDAQAB';
const HELLO = { interfaceVersion: 20240918, skey: 'testskey', clientType: 2, phoneType: 'Android', languageType: 0 };
const OPEN_READ = { interfaceVersion: 19700101, skey: 'testskey' };

/** What the "Open the app" button on xBloom's own page runs on an iPhone. `by` is the number of whoever made the recipe. */
export const appLink = (id, by) => `xcoffee://xcoffeetest.chisalsoft.co/recipe?tableId=${id}&memberId=${by || ''}&region=us`;
export const sharePage = share => `https://share-h5.xbloom.com/?id=${encodeURIComponent(share)}`;
export const whole = v => (/^\d{1,12}$/.test(String(v ?? '')) && Number(v) > 0 ? Number(v) : null);

// ---------------------------------------------------------------- kept on this device only
export const kept = {
  get(key, otherwise) { try { return JSON.parse(localStorage.getItem(key)) ?? otherwise; } catch { return otherwise; } },
  set(key, value) { return value == null ? kept.text(key, null) : kept.text(key, JSON.stringify(value)); },
  text(key, words) { try { words == null ? localStorage.removeItem(key) : localStorage.setItem(key, words); return true; } catch { return false; /* private browsing: works, but forgets */ } },
  /** Puts something that cannot be read aside, so that it is not written over. */
  aside(key) { try { const s = localStorage.getItem(key); if (s) localStorage.setItem(`${key}-unread`, s); } catch { /* no room for it */ } },
};
export let session = kept.get('xb-session', null);       // { memberId, token, name }. Never the password.
let made = kept.get('xb-made', {});                      // recipe id → { key, id } for what this app added
const remember = (id, entry) => { made[id] = entry; kept.set('xb-made', made); };
/** A recipe is gone from the account. The next time it is opened, it is added again. */
export const forgetMade = id => { if (made[id]) { delete made[id]; kept.set('xb-made', made); } };
export const numbers = kept.get('xb-numbers', {});       // share id → [recipe number, maker's number], once looked up

/** On the Home Screen the page is an app of its own. A tap on a recipe there opens xBloom with no browser in between. */
export const onHomeScreen = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
export const canBeAdded = !onHomeScreen && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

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

/** Another account signed in here: what the app keeps about the old one has to go. Set by the app. */
export const onOtherAccount = { run() {} };
export async function signIn(email, password) {
  const a = await post('tMemberLogin.thtml', ascii({ ...HELLO, email, password }));
  if (a?.result !== 'success' || !a.token || a.member?.tableId == null) throw new Trouble('refused', says(a) || 'xBloom did not accept that email and password.');
  const memberId = Number(a.member.tableId);
  if (kept.get('xb-owner', memberId) !== memberId) { forgetAccount(); onOtherAccount.run(); }   // what is kept here belongs to another account
  session = { memberId, token: String(a.token), name: String(a.member.theName || email).slice(0, 60) };
  kept.set('xb-session', session); kept.set('xb-owner', memberId);
}
export function endSession() { session = null; kept.set('xb-session', null); }
/** Signing out: nothing about the account stays on this device. */
export function forgetAccount() {
  endSession();
  made = {};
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

/** A packed recipe, from an address or from what was handed over. Nothing unexpected gets past this. */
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
const keyOf = r => JSON.stringify([r.n, r.d, r.r, r.g, r.s, r.c, r.p, ...(r.b ? [r.b] : [])]);

const body = (r, stamp) => ({
  theName: r.n.trim(), dose: r.d, grandWater: r.r, grinderSize: r.g, rpm: r.s, cupType: r.c, adaptedModel: 1,
  isEnableBypassWater: r.b ? 1 : 2, ...(r.b ? { bypassVolume: r.b[0], bypassTemp: r.b[1] } : {}), isSetGrinderSize: 1, theColor: r.h, theSubsetId: 0, subSetType: 2, appPlace: [4], createTimeStamp: stamp, isShortcuts: 2,
  pourDataJSONStr: ascii(r.p.map(([theName, volume, temperature, flowRate, pattern, pausing, before, after]) =>
    ({ theName, volume, temperature, flowRate, pattern, pausing, isEnableVibrationBefore: before, isEnableVibrationAfter: after }))),
});

/** All pages of one of the account's lists. `whole` is false when there may be more than was read. */
async function list(which) {
  const all = [];
  all.whole = false;
  for (let page = 1; page <= 10; page++) {
    const a = await ask(which, { pageNumber: page, countPerPage: 100, adaptedModel: 1 });
    // An answer without a list says nothing about what is in the account.
    if (!Array.isArray(a.list)) break;
    const rows = a.list;
    all.push(...rows);
    if (rows.length < 100) { all.whole = true; break; }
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
export async function add(r) {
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
export async function lookUp(share) {
  if (!numbers[share]) {
    const { recipeVo } = await post('RecipeDetail.html', ascii({ ...OPEN_READ, tableIdOfRSA: share })) || {};
    if (!whole(recipeVo?.tableId)) throw new Trouble('gone', 'xBloom did not find this recipe. It may have been deleted.');
    numbers[share] = [whole(recipeVo.tableId), whole(recipeVo.creatorId)];
    kept.set('xb-numbers', numbers);
  }
  return numbers[share];
}

/** A recipe of the account in the shape that the app uses. */
function forBook(raw) {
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
/** The account's recipes: its own ones and those it saved. `whole` says that none can be missing. */
export async function mine() {
  const [own, saved] = await Promise.all([list('tuMyTeaRecipeCreated.tuhtml'), list('tuMyRecipeShared.tuhtml').catch(e => { if (e.kind === 'expired') throw e; return []; })]);
  const seen = new Set();
  const all = [...own.map(x => ({ ...x, creatorId: x.creatorId || session.memberId, own: true })), ...saved]
    .filter(x => whole(x?.tableId) && x.cupType !== 4 && !seen.has(String(x.tableId)) && seen.add(String(x.tableId))).map(x => ({ ...forBook(x), own: Boolean(x.own), made: Number(x.createTimeStamp) || 0 }));
  all.whole = Boolean(own.whole && saved.whole);
  return all;
}

/**
 * The brews that xBloom itself keeps, the newest first, as { id, at, name, dose, number, key }. This request was never seen working
 * outside xBloom's own app, so whoever calls it has to manage without. Everything is read with care, and nothing is assumed.
 */
export async function history(pages = 2) {
  const all = [];
  for (let page = 1; page <= pages; page++) {
    const a = await ask('tuBrewRecordList.tuhtml', { pageNumber: page, countPerPage: 50, adaptedModel: 1 });
    const groups = Array.isArray(a.gList) ? a.gList : Array.isArray(a.list) ? a.list : [];
    const rows = groups.flatMap(g => (Array.isArray(g?.list) ? g.list : g?.tableId ? [g] : []));
    for (const x of rows) {
      const stamp = Number(x.createTimeStamp), at = stamp > 1e12 ? stamp : stamp > 1e9 ? stamp * 1000 : 0, r = x.recipeVo || {};
      if (!at || at > Date.now() + 864e5) continue;
      all.push({ id: String(x.tableId), at, name: String(x.recipeName || r.theName || '').trim().slice(0, 80), dose: Number(x.dose) || Number(r.dose) || null, number: whole(r.tableId) || whole(x.memberUsedRecipesId) });
    }
    if (rows.length < 50) break;
  }
  return all.sort((a, b) => b.at - a.at);
}


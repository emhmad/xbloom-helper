// Into xBloom with one tap, and what follows from it: a recipe that was opened and not closed again right away becomes a cup, the beans
// for it are taken off the bag, and the app asks how it was. xBloom's own list of brews makes that exact, where it can be read.

import { appLink, add, session, endSession, unpack, history, mine, kept } from './account.js';
import { pack, problems } from './recipe.js';
import { data, change, recipes, current, numbered, addCup, dropCup, cups, takeAccount, iceOf, called } from './store.js';
import { go, acts, toast } from './ui.js';

export const linkOf = v => (v?.xbId ? appLink(v.xbId, v.xbBy) : null);
/** Versions that are being added to xBloom right now. */
export const busy = new Set();
let redraw = () => {};
export const onBusy = run => { redraw = run; };

function went(recipe, version) {
  change(d => { const r = d.recipes[recipe]; if (!r) return; r.used = Date.now(); d.opening = { recipe, version, at: Date.now() }; }, { quiet: true });
  // The one thing that has to be done by hand, and that xBloom does not say.
  const r = data.recipes[recipe], v = r?.versions.find(x => x.id === version), ice = v && iceOf(r, v);
  if (ice?.g) toast(`${ice.about ? 'About ' : ''}${ice.g} g of ice in the glass`, { icon: 'iced', time: 5000 });
}
// The link itself opens xBloom. This only remembers it.
acts.went = el => went(el.dataset.r, el.dataset.v);
acts['add-open'] = el => addAndOpen(el.dataset.r, el.dataset.v);

/** Adds a version to the account the first time it is opened. After that its arrow is a plain link. */
async function addAndOpen(recipeId, versionId) {
  const r = data.recipes[recipeId], v = r?.versions.find(x => x.id === versionId);
  if (!v || busy.has(v.id)) return;
  const wrong = problems(v);
  if (wrong.length) return toast(wrong[0], { action: 'Adjust', run: () => go.edit(r.id, v.id) });
  if (!session) return go.signIn({ why: 'Once, so that this recipe can be added to your account and opened.', then: () => addAndOpen(recipeId, versionId) });
  busy.add(v.id); redraw();
  try {
    const { id, differs } = await add(unpack(pack({ ...v, color: r.color }, v.id))), by = session.memberId;
    busy.delete(v.id);
    numbered(v.id, id, by);
    if (differs) return toast('xBloom stored some numbers differently. Check them before you brew.', { action: 'Open', run: () => { went(r.id, v.id); location.href = appLink(id, by); } });
    went(r.id, v.id);
    location.href = appLink(id, by);
    // Where the phone does not follow by itself, one more tap does it.
    setTimeout(() => { if (!document.hidden) toast('It is in your xBloom now', { icon: 'check', action: 'Open', run: () => { location.href = appLink(id, by); } }); }, 1600);
  } catch (e) {
    busy.delete(v.id); redraw();
    if (e.kind === 'expired') { endSession(); return go.signIn({ why: e.message, then: () => addAndOpen(recipeId, versionId) }); }
    if (!e.kind) console.error(e);
    toast(e.kind ? e.message : 'That did not work.', e.kind === 'nonumber' ? {} : { action: 'Try again', run: () => addAndOpen(recipeId, versionId) });
  }
}

// ---------------------------------------------------------------- after xBloom
const MIN = 6e4, ASK = 40 * 60 * MIN;
let hidden = 0;
/** The app was left. Right after a tap on an arrow that means: over to xBloom. */
export function left() {
  hidden = Date.now();
  const o = data.opening;
  if (o && !o.left && !o.short && hidden - o.at < MIN) change(d => { d.opening.left = hidden; }, { quiet: true });
}
/**
 * Back from xBloom. Making coffee takes minutes: away that long means that a cup was brewed. After a shorter look, the app only asks.
 * What counts is the time away, not the time since the tap. `fresh`: the phone had closed the app in the meantime.
 */
export function back(fresh = false) {
  const o = data.opening, now = Date.now();
  if (!o || o.short) return;
  const from = o.left || (fresh ? o.at : 0), away = now - from, set = run => change(run, { quiet: true });
  if (!from) { if (now - o.at > MIN) set(d => { d.opening = null; }); return; }
  if (away < 4000) return set(d => { d.opening.left = null; });
  if (away < 1.5 * MIN) return set(d => { d.opening.short = true; });
  if (away < ASK && data.recipes[o.recipe]) {
    const id = addCup({ at: o.at, recipe: o.recipe, version: o.version, sure: false }), c = data.coffees[data.cups[id].coffee], bag = c?.bags.find(b => b.id === data.cups[id].bag);
    if (bag?.opened === o.at && c.bags.length > 1) toast(`The bag of ${called(c)} should be empty, so this cup came from the next one`, { icon: 'bag', time: 6000 });
  }
  change(d => { d.opening = null; });
}
/** What the app would like to know: { cup } to rate, or { maybe } when it is not sure that anything was brewed. */
export function question() {
  const o = data.opening, now = Date.now();
  if (o?.short && now - o.at > 3 * MIN && now - o.at < ASK && data.recipes[o.recipe]) return { maybe: o };
  const cup = cups()[0];
  return cup && !cup.stars && !cup.skip && now - cup.at < ASK && data.recipes[cup.recipe] ? { cup } : null;
}
acts['cup-no'] = el => {
  const undo = el.dataset.id ? dropCup(el.dataset.id) : change(d => { d.opening = null; });
  toast('Fine, not counted', { action: 'Undo', run: undo });
};
acts['cup-later'] = el => change(d => { if (d.cups[el.dataset.id]) d.cups[el.dataset.id].skip = true; });

/**
 * xBloom keeps a list of brews itself. Whether other apps may read it was never seen, so everything here works without it as well.
 * Where it can be read, brews that were started in xBloom or on the machine show up too, and wrong guesses disappear.
 */
export async function takeBrews() {
  if (!session) return null;
  let list;
  try { list = await history(1); } catch (e) { change(d => { d.brews = { ...d.brews, ok: false, why: e.kind ? e.message : 'It could not be read.', tried: Date.now() }; }); return null; }
  const known = data.brews?.seen || 0, since = known || Date.now() - 30 * 864e5;
  const seen = new Set(cups().map(c => c.brew).filter(Boolean)), fresh = list.filter(b => b.at > since - 60 * MIN && !seen.has(b.id)).reverse();
  for (const b of fresh) {
    const [r, v] = placeFor(b), near = cups().find(c => !c.brew && Math.abs(c.at - b.at) < 30 * MIN && (!r || c.recipe === r.id));
    if (near) { change(d => { Object.assign(d.cups[near.id], { sure: true, brew: b.id }); }); continue; }
    if (r) addCup({ id: `b${b.id}`, at: b.at, recipe: r.id, version: v.id, dose: b.dose, brew: b.id });
  }
  // Opened, but xBloom knows of no brew around that time.
  if (list.length) for (const c of cups()) if (!c.sure && !c.stars && !c.brew && Date.now() - c.at > 45 * MIN && c.at > list.at(-1).at) dropCup(c.id);
  change(d => { d.brews = { ok: true, seen: list[0]?.at || known, count: list.length, tried: Date.now() }; });
  return list.length;
}
function placeFor(b) {
  const all = recipes().flatMap(r => r.versions.map(v => [r, v])), fits = all.filter(([, v]) => b.number && v.xbId === b.number);
  const named = fits.length ? fits : all.filter(([, v]) => b.name && v.name.trim().toLowerCase() === b.name.toLowerCase());
  return named.find(([r, v]) => current(r) === v) || named.at(-1) || [];
}

// ---------------------------------------------------------------- the account's recipes
export const account = { loading: false, checked: 0, problem: null };
/** Asks xBloom for the list again. Meanwhile, and if that fails, everything stays usable: opening a recipe needs no sign-in. */
export async function refresh(force = false, again = false) {
  const who = session, begun = Date.now();
  let retry = false;
  if (!who || account.loading || (!force && Date.now() - account.checked < 20000)) return;
  account.loading = true; redraw();
  try {
    const list = await mine();
    if (session !== who) return;
    kept.set('xb-book', null);
    takeAccount(list);
    account.checked = Date.now(); account.problem = null;
    // Once in a while it tries whether the list of brews can be read by now.
    if (data.brews?.ok || !data.brews || Date.now() - (data.brews.tried || 0) > 7 * 864e5) await takeBrews();
  } catch (e) {
    if (session !== who) return;
    // Leaving the app cuts the connection. That is no trouble worth a word: it simply asks again.
    retry = e.kind === 'offline' && hidden > begun && !again;
    if (retry) { account.checked = 0; return; }
    if (!e.kind) console.error(e);
    if (e.kind === 'expired') endSession();
    account.problem = { kind: e.kind, text: e.kind === 'expired' ? 'Your xBloom sign-in has ended. Recipes still open.' : e.kind ? e.message : 'The list could not be refreshed.' };
  } finally { account.loading = false; redraw(); if (retry && !document.hidden) refresh(true, true); }
}

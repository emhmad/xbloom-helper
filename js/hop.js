// One recipe on its way to xBloom: what a link from the recipe finder in Claude does. The address holds the recipe:
//   #open=number.maker.share.recipe   xBloom has it, and its number is known
//   #share=share.recipe               xBloom has it, and the number has to be looked up
//   #r=recipe                         xBloom does not have it yet
// Such links open in Safari, whose storage is separate from the Home Screen app's. So this part needs nothing of what the app keeps.

import { html, icon, acts, $ } from './ui.js';
import { appLink, sharePage, whole, session, numbers, onHomeScreen, canBeAdded, endSession, unpack, add, lookUp } from './account.js';
import { signInForm, entered } from './enter.js';
import { curveOf } from './graph.js';
import { move } from './motion.js';
import { clock, seconds } from './recipe.js';

let recipe = null, home = () => {};
const gate = () => $('#gate');
function draw(markup) {
  const el = gate();
  el.hidden = false; $('#app').hidden = true;
  el.innerHTML = String(html`<div class="hop">${markup}</div>`);
  el.scrollTop = 0;
  move(el.firstElementChild, { y: 14, o: 0 }, {}, 'smooth');
}
/** The recipe as a card, so that it is clear which one this is. */
function tile(r) {
  if (!r) return '';
  const shape = { pours: r.p.map(p => ({ ml: p[1], temp: p[2], flow: p[3], pause: p[5] })) };
  return html`<div class="hop-card shine" style="--a:${r.h};--b:color-mix(in srgb, ${r.h} 52%, #000)">${curveOf(shape)}<h2>${r.n}</h2><p>${[`${r.d} g`, `Grind ${r.g}`, `1:${r.r}`, r.i && `${r.i} g ice`, clock(seconds(shape))].filter(Boolean).join(' · ')}</p></div>`;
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
function askSignIn(message) {
  entered.run = () => (recipe ? addAndOpen() : home());
  draw(html`${tile(recipe)}<h1>Sign in to xBloom once</h1><p class="fine">After this, recipes from Claude are added to your account and opened by themselves.</p>${signInForm(message)}`);
}
/** A recipe that xBloom has: straight into the app, with a button in case the phone does not follow by itself. */
function openNow([id, by], share) {
  draw(html`${tile(recipe)}<div class="status done" role="status"><b>Opening in xBloom</b><p class="fine">If nothing happens, tap the button.</p></div>
    <a class="btn solid grow" href="${appLink(id, by)}">Open in xBloom ${icon('out')}</a>${share ? html`<a class="btn grow" href="${sharePage(share)}">See it on xBloom’s page</a>` : ''}
    ${canBeAdded ? html`<button class="link" data-act="invite">Open recipes without Safari</button>` : ''}`);
  jump(appLink(id, by));
}
async function openShared(share) {
  if (!numbers[share]) draw(html`${tile(recipe)}<div class="status" role="status"><span class="spin"></span><b>Opening in xBloom</b></div>`);
  try { openNow(await lookUp(share), share); } catch (e) { failed(e, () => openShared(share), share); }
}
async function addAndOpen() {
  if (!session) return askSignIn();
  draw(html`${tile(recipe)}<div class="status" role="status"><span class="spin"></span><b>Adding to xBloom</b></div>`);
  try {
    const { id, was, differs } = await add(recipe), href = appLink(id, session.memberId);
    draw(html`${tile(recipe)}<div class="status done" role="status"><span class="ok">${icon('check')}</span><b>${was ? 'Already in your xBloom' : 'Added to your xBloom'}</b>
      ${differs ? html`<p class="fine">xBloom stored some numbers differently. Check them in the app before you brew.</p>` : ''}</div>
      <a class="btn solid grow" href="${href}">Open in xBloom ${icon('out')}</a><button class="btn grow" data-act="home">My recipes</button>`);
    if (!differs) jump(href);
  } catch (e) { failed(e, addAndOpen); }
}
let again = null;
function failed(e, retry, share) {
  if (e.kind === 'expired') { endSession(); return askSignIn(e.message); }
  if (!e.kind) console.error(e);
  again = retry;
  draw(html`${tile(recipe)}<h1>${e.kind === 'nonumber' ? 'Almost there' : 'That did not work'}</h1><p class="fine">${e.kind ? e.message : 'Something went wrong on this page. Try again.'}</p>
    ${e.kind === 'nonumber' ? '' : html`<button class="btn solid grow" data-act="again">Try again</button>`}${share ? html`<a class="btn grow" href="${sharePage(share)}">See it on xBloom’s page</a>` : html`<button class="btn grow" data-act="home">My recipes</button>`}`);
}

/** How the page becomes an app of its own. In Safari on an iPhone this comes first. */
export const steps = () => html`<ol class="steps">
  <li><span>${icon('share')}</span><p>Tap <b>Share</b>. If you don’t see it, tap the menu button beside the address first.</p></li>
  <li><span>${icon('addbox')}</span><p>Scroll down to <b>Add to Home Screen</b>, then tap <b>Add</b>.</p></li>
  <li><img src="icon.png" alt="" width="44" height="44"><p>Open <b>Recipes</b> from your Home Screen. That is where everything is kept.</p></li></ol>`;
export function invite() {
  recipe = null;
  draw(html`<img class="app-icon" src="icon.png" alt="" width="84" height="84"><h1>Your coffee, one tap away</h1>
    <p class="fine">Put this page on your Home Screen and it becomes an app of its own: your recipes, your beans and what you like. A tap on a recipe opens it in xBloom, without Safari.</p>${steps()}
    <button class="btn grow" data-act="stay">Use it here in Safari</button>`);
}

Object.assign(acts, { home: () => home(), invite, again: () => again?.() });
document.addEventListener('visibilitychange', () => {
  if (gate().hidden) return;
  if (document.hidden) { if (away !== null) away = true; return; }
  // Back from xBloom. In a browser this tab has done its work, and where it may not close itself it simply stays. On the Home Screen the app comes next.
  if (away) { away = null; onHomeScreen ? home() : window.close(); }
});

const shareId = v => { try { const id = decodeURIComponent(v || ''); return /^[\w+/=-]{8,200}$/.test(id) ? id : null; } catch { return null; } };
/** Handles the address if it holds a recipe, and says whether it did. `goHome` shows the app instead. */
export function hop(goHome) {
  home = goHome;
  const [, what, rest = ''] = /^#(open|share|r)=(.*)$/.exec(location.hash) || [], part = rest.split('.');
  if (!what) return false;
  recipe = unpack({ open: part[3], share: part[1], r: part[0] }[what] || ''); away = null;
  if (what === 'open' && whole(part[0])) openNow([whole(part[0]), whole(part[1])], shareId(part[2]));
  else if (what === 'share' && shareId(part[0])) openShared(shareId(part[0]));
  else if (what === 'r' && recipe) addAndOpen();
  else draw(html`<h1>This recipe cannot be read</h1><p class="fine">Go back to the recipe finder in Claude and open it again from there.</p><button class="btn grow" data-act="home">My recipes</button>`);
  return true;
}

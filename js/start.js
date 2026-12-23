// The first thing that runs: a link from Claude, the invitation to the Home Screen, or the app itself.

import { hop, invite } from './hop.js';
import { begin } from './app.js';
import { acts } from './ui.js';
import { canBeAdded, session, kept } from './account.js';
import { data } from './store.js';

function app() { if (location.hash) history.replaceState(null, '', location.pathname + location.search); begin(); }
acts.stay = () => { kept.set('xb-stay', true); app(); };
const empty = () => !session && !kept.get('xb-stay', false) && !Object.keys(data.recipes).length && !Object.keys(data.coffees).length;
if (!hop(app)) { if (canBeAdded && empty()) invite(); else app(); }
addEventListener('hashchange', () => hop(app));

// The app's own files are kept on the phone (sw.js), so it opens at once and without a connection. A new version is fetched in the background
// and takes over when the app has just been left: never while it is in use, and never on the page of a link, which would run twice.
if ('serviceWorker' in navigator && isSecureContext) {
  const workers = navigator.serviceWorker, hadOne = Boolean(workers.controller), idle = () => !document.querySelector('#app').hidden && !document.querySelector('.layer');
  let looked = Date.now();
  workers.register('sw.js').then(reg => document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { if (idle()) reg.waiting?.postMessage('take over'); return; }
    if (Date.now() - looked > 36e5) { looked = Date.now(); reg.update().catch(() => {}); }
  })).catch(() => {});
  workers.addEventListener('controllerchange', () => { if (hadOne && idle()) location.reload(); });
}

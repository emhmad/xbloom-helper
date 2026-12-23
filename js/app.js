// The app: its three pages in the shared frame, what the plus offers, and what happens when somebody comes back to it.

import { acts, go, $, $$, tick, redrawSheets, closeAll } from './ui.js';
import { coffees, photos, onChange, change, takeAccount, withoutAccount } from './store.js';
import { session, onOtherAccount, kept } from './account.js';
import { back, left, question, refresh, onBusy } from './open.js';
import { clamp, rise, move } from './motion.js';
import { frame } from './frame.js';
import * as home from './home.js';
import * as shelf from './shelf.js';
import * as journal from './journal.js';
import './detail.js';
import './rate.js';
import './edit.js';
import { returned } from './flows.js';
import { finderLink } from './claude.js';

const PAGES = [['recipes', 'Recipes', 'cup', home], ['beans', 'Beans', 'bag', shelf], ['taste', 'Taste', 'heart', journal]];
const app = frame({
  pages: PAGES,
  actions: () => [
    { act: 'to-claude', label: 'Find with Claude', icon: 'spark', main: true, href: finderLink() }, { act: 'paste', label: 'Paste from Claude', icon: 'paste' }, { act: 'add-bean', label: 'Add beans', icon: 'bag' },
    { act: 'log', label: 'Log a cup', icon: 'cup' }, { act: 'new-recipe', label: 'New recipe', icon: 'tune' }, { act: 'settings', label: 'Settings', icon: 'gear' },
  ],
  // The colour behind the first page stays with it.
  passing: p => { $('.glow').style.opacity = String(clamp(1 - p, 0, 1)); },
});

let waiting = 0;
/** Draws the page in front at once, and the others when there is time. */
function redraw() {
  PAGES[app.now()][3].draw();
  redrawSheets();
  clearTimeout(waiting);
  waiting = setTimeout(() => PAGES.forEach((p, i) => { if (i !== app.now()) p[3].draw(); }), 60);
}
async function loadPhotos() { if (await photos.load(coffees().filter(c => c.photo).map(c => c.id))) redraw(); }

acts.recipe = el => { tick(); go.recipe(el.dataset.id, el.closest('.tile, .row') || el); };
acts.bean = el => { tick(); go.bean(el.dataset.id, el.closest('.brew, .bean-card, .bean-row') || el); };
acts.reload = () => refresh(true);

let begun = false;
export function begin() {
  $('#gate').hidden = true; $('#app').hidden = false;
  if (begun) return redraw();
  begun = true;
  // The list that the page kept before it became this app.
  const old = kept.get('xb-book', null), opened = kept.get('xb-opened', {});
  if (Array.isArray(old) && old.length) {
    takeAccount(Object.assign(old.filter(r => r?.xbId && Array.isArray(r.pours)), { whole: false }));
    change(d => { for (const r of Object.values(d.recipes)) for (const v of r.versions) if (opened[v.xbId]) r.used = opened[v.xbId]; }, { quiet: true });
    kept.set('xb-book', null); kept.set('xb-opened', null);
  }
  back(true);
  app.start();
  PAGES.forEach(p => p[3].draw());
  onChange(redraw); onBusy(redraw);
  onOtherAccount.run = withoutAccount;
  rise($$('#recipes .in > *'), { y: 30, step: 60 });
  move($('.dock-in'), { y: 90, o: 0 }, {}, 'snappy', { delay: 120 });
  loadPhotos();
  if (session) refresh();
  setTimeout(returned, 900);
  // Asks the phone not to clear this when it runs out of room.
  navigator.storage?.persist?.().catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (begun) left(); return; }
  if (!begun || !$('#gate').hidden) return;
  const before = question()?.cup;
  back(); redraw(); refresh(); returned();
  // Something was brewed in the meantime: the question about it comes first, wherever the app was left.
  const cup = question()?.cup;
  if (cup && cup.id !== before?.id) { closeAll(); app.show(0); home.toFront(); }
});
go.photos = loadPhotos;
go.page = app.show;

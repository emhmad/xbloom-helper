// Adjusting a recipe by hand, and making a new one. Every number sits on a ruler that is pulled with the finger. The rules of the
// machine are kept along the way: the pours always add up to coffee times ratio, so there is nothing that xBloom could refuse.

import { html, icon, sheet, sheetOf, toast, acts, go, $, $$, tick, segments } from './ui.js';
import { data, change, addVersion, cupsOf, current, titleOf, called, newId, nameFor, sameBrew, colourOf, iceOf } from './store.js';
import { RANGE, DOSE, balance, waterOf, plain, problems, sum, snap, seconds, clock, tempText, text, MAX_POURS } from './recipe.js';
import { withRatio, withDose, differences, inWords } from './tune.js';
import { curveOf, flowTo, showing } from './graph.js';
import { recipeTint, coffeeTint, tint, thumb } from './pieces.js';
import { viewing } from './detail.js';
import { onFrame } from './motion.js';

let ed = null;
const START = {
  iced: { cup: 'omni', dose: 15, ratio: 10, grind: 53, rpm: 100, ice: 75, pours: [[45, 93, 30, 'spiral', 'after'], [55, 92, 15, 'spiral', 'none'], [50, 91, 0, 'circular', 'none']] },
  hot: { cup: 'omni', dose: 15, ratio: 16, grind: 55, rpm: 100, ice: null, pours: [[45, 93, 30, 'spiral', 'after'], [65, 92, 15, 'spiral', 'none'], [65, 92, 15, 'spiral', 'none'], [65, 90, 0, 'circular', 'none']] },
};
const begin = style => { const s = START[style]; return { ...s, pours: s.pours.map(([ml, temp, pause, pattern, shake], i) => ({ name: i ? `Pour ${i + 1}` : 'Bloom', ml, temp, pause, pattern, shake, flow: 3.2 })) }; };
const numbers = v => ({ cup: v.cup || 'omni', dose: v.dose, ratio: v.ratio, grind: v.grind, rpm: v.rpm, ice: v.ice ?? null, pours: v.pours.map(p => ({ ...p })), bypass: v.bypass || null });

go.edit = (recipeId, versionId, dial = 'grind') => {
  const r = data.recipes[recipeId], v = r?.versions.find(x => x.id === versionId) || (r && current(r));
  if (!v || sheetOf('edit')) return;
  const from = { ...numbers(v), ice: iceOf(r, v).g };
  start({ recipe: r.id, version: v.id, title: titleOf(r), style: r.style, coffee: r.coffee, draft: structuredClone(from), first: from }, dial === 'water' ? 'ratio' : dial);
};
go.newRecipe = coffeeId => {
  if (sheetOf('edit')) return;
  const style = data.prefs.style || 'iced';
  start({ recipe: null, version: null, title: '', style, coffee: coffeeId || null, draft: begin(style), first: null }, 'grind');
};
function start(state, dial) {
  ed = { ...state, dial: null, pour: null, base: null };
  choose(DIALS[dial] ? dial : 'grind');
  const s = sheet({ id: 'edit', label: ed.recipe ? 'Adjust' : 'New recipe', look: 'edit', style: look(), head, body, foot, onClose: () => { ed = null; }, onDraw: wire });
  s.panel.addEventListener('input', e => { if (e.target.name === 'title') { ed.title = e.target.value; s.draw(); } });
}
const look = () => (ed.recipe ? recipeTint(data.recipes[ed.recipe]) : ed.coffee ? coffeeTint(data.coffees[ed.coffee]) : tint('slate'));

// ---------------------------------------------------------------- what can be turned
const temps = r => r.pours.map(p => p.temp).filter(t => t > 20 && t < 98);
const DIALS = {
  grind: { label: 'Grind', range: () => RANGE.grind, get: r => r.grind ?? 55, set: (r, v) => ({ grind: v }), say: v => (v < 42 ? 'Fine: strong and full, sooner bitter' : v < 52 ? 'Fairly fine: sweet and full' : v < 63 ? 'Medium: balanced' : 'Coarse: light and clear, sooner sour') },
  ratio: { label: 'Ratio', range: () => RANGE.ratio, get: r => r.ratio, set: withRatio, show: v => `1:${plain(v)}`, say: (v, r) => `${waterOf(r)} ml of water for ${plain(r.dose)} g of coffee` },
  dose: { label: 'Coffee', unit: 'g', range: r => DOSE[r.cup] || DOSE.omni, get: r => r.dose, set: withDose, say: (v, r) => `${waterOf(r)} ml of water, the same strength` },
  ice: { label: 'Ice', unit: 'g', range: () => RANGE.ice, get: r => r.ice || 0, set: (r, v) => ({ ice: v || null }), say: () => 'More ice is colder and lighter. The recipe in xBloom stays the same' },
  heat: { label: 'Heat', unit: '°C', range: () => RANGE.temp, get: r => (temps(r).length ? Math.max(...temps(r)) : 92), set: (r, v) => { const by = v - Math.max(...temps(r), 0); return { pours: r.pours.map(p => (p.temp > 20 && p.temp < 98 ? { ...p, temp: snap(p.temp + by, RANGE.temp) } : p)) }; }, say: () => 'All pours move together. Hotter gives up more, cooler is softer' },
  rpm: { label: 'Grinder', unit: 'rpm', range: () => RANGE.rpm, get: r => r.rpm ?? 100, set: (r, v) => ({ rpm: v }), say: v => (v <= 80 ? 'Slow: more body' : v >= 110 ? 'Fast: clearer' : 'In between') },
};
/** The dials of one pour. The total stays what it is, so what one pour gets, the others give. */
const POUR = {
  ml: { label: 'Water', unit: 'ml', range: (r) => [5, Math.max(10, Math.min(240, waterOf(r) - 5 * (r.pours.length - 1))), 1], get: p => p.ml, set: (r, i, v) => ({ pours: share(r, i, v) }) },
  temp: { label: 'Heat', unit: '°C', range: () => RANGE.temp, get: p => (p.temp > 95 ? 95 : p.temp < 40 ? 40 : p.temp), set: (r, i, v) => put(r, i, { temp: v }) },
  pause: { label: 'Wait', unit: 's', range: () => RANGE.pause, get: p => p.pause || 0, set: (r, i, v) => put(r, i, { pause: v }) },
  flow: { label: 'Flow', unit: 'ml/s', range: () => RANGE.flow, get: p => p.flow ?? 3.2, set: (r, i, v) => put(r, i, { flow: v }) },
};
const put = (r, i, fields) => ({ pours: r.pours.map((p, k) => (k === i ? { ...p, ...fields } : p)) });
function share(r, i, ml) {
  if (r.pours.length < 2) return r.pours;
  const total = waterOf(r), others = r.pours.map((p, k) => k).filter(k => k !== i && (k > 0 || r.pours.length < 3)), kept = sum(r.pours.filter((p, k) => k !== i && !others.includes(k)).map(p => p.ml));
  const rest = total - ml - kept, was = sum(others.map(k => r.pours[k].ml)) || 1;
  const out = r.pours.map((p, k) => (k === i ? { ...p, ml } : others.includes(k) ? { ...p, ml: Math.max(5, Math.round(p.ml * rest / was)) } : p));
  for (let left = total - sum(out.map(p => p.ml)), n = 0; left && n < 900; n++) { const k = others.reduce((a, b) => ((left > 0 ? out[b].ml < out[a].ml : out[b].ml > out[a].ml) ? b : a)); if (left < 0 && out[k].ml <= 5) { out[i].ml += left; break; } out[k].ml += Math.sign(left); left -= Math.sign(left); }
  return out;
}
/** Takes a dial in hand. Everything is worked out from here, so that going back and forth never adds up rounding. */
function choose(dial, pour = null) { ed.dial = dial; ed.pour = pour; ed.base = structuredClone(ed.draft); }
function dialNow() {
  const one = ed.pour != null, d = one ? POUR[ed.dial] : DIALS[ed.dial];
  return { d, range: d.range(ed.base), value: one ? d.get(ed.draft.pours[ed.pour]) : d.get(ed.draft), set: v => { Object.assign(ed.draft, structuredClone(ed.base), one ? d.set(ed.base, ed.pour, v) : d.set(ed.base, v)); } };
}

// ---------------------------------------------------------------- the ruler: scrolled by the phone itself, so it feels like any other list
const GAP = 11;
const shownValue = (d, v) => (d.show ? d.show(v) : plain(v));
function ruler() {
  const { d, range, value } = dialNow(), [lo, hi, step] = range, n = Math.round((hi - lo) / step);
  return html`<div class="ruler" data-key="ruler-${ed.pour ?? 'all'}-${ed.dial}" data-keep="1" data-scrub><p class="ruler-value"><b>${shownValue(d, value)}</b>${d.unit ? html`<small>${d.unit}</small>` : ''}</p>
    <div class="ruler-in hscroll" tabindex="0" role="slider" aria-label="${d.label}" aria-valuemin="${lo}" aria-valuemax="${hi}" aria-valuenow="${value}"><div class="ruler-track">${Array.from({ length: n + 1 }, (_, i) => html`<i class="${(i + Math.round(lo / step)) % 5 ? '' : 'long'}"></i>`)}</div></div><i class="needle"></i></div>`;
}
function wire(self) {
  const svg = $('.plot svg', self.panel);
  if (!self.shown) { self.shown = true; showing(svg, ed.draft); } else flowTo(svg, ed.draft, 160);
  const box = $('.ruler', self.panel);
  if (!box || box.dataset.ready) return;
  box.dataset.ready = '1';
  const { d, range: [lo, , step], value, set } = dialNow(), inner = $('.ruler-in', box), number = $('.ruler-value b', box);
  let last = value, tapped = 0, live = false;
  inner.scrollLeft = Math.round((value - lo) / step) * GAP;
  requestAnimationFrame(() => { inner.scrollLeft = Math.round((value - lo) / step) * GAP; live = true; });
  const read = onFrame(() => {
    if (!live || !box.isConnected || !ed) return;
    const v = Number((lo + Math.round(inner.scrollLeft / GAP) * step).toFixed(1));
    if (v === last) return;
    last = v;
    if (performance.now() - tapped > 38) { tapped = performance.now(); tick(); }
    set(v); number.textContent = shownValue(d, v); inner.setAttribute('aria-valuenow', v);
    sheetOf('edit')?.draw();
  });
  inner.addEventListener('scroll', read, { passive: true });
  inner.addEventListener('keydown', e => { const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (by) { e.preventDefault(); inner.scrollLeft += by * GAP; } });
}

// ---------------------------------------------------------------- the sheet
const head = () => html`<button class="round plain" data-act="close-sheet" aria-label="Close">${icon('close')}</button><span class="title">${ed.recipe ? 'Adjust' : 'New recipe'}</span><button class="round plain" data-act="edit-back" aria-label="Start again" ${ed.first && !changed() ? 'disabled' : ''}>${icon('again')}</button>`;
const changed = () => (ed.first ? JSON.stringify(ed.first) !== JSON.stringify(ed.draft) : false);
function body() {
  const r = ed.draft, c = data.coffees[ed.coffee], all = ed.pour == null, d = all && DIALS[ed.dial];
  const dials = ['grind', 'ratio', 'dose', ed.style === 'iced' && 'ice', 'heat', 'rpm'].filter(Boolean);
  return html`<div class="pad edit-in">
    ${ed.recipe ? '' : html`<label class="field" data-key="title"><span>Name</span><input name="title" type="text" maxlength="28" placeholder="Morning Iced" autocomplete="off" value="${ed.title}"></label>
      <div data-key="style">${segments('edit-style', [['iced', 'Iced', 'iced'], ['hot', 'Hot', 'hot']], ed.style, 'Iced or hot')}</div>
      <button class="bean-row big" data-key="coffee" data-act="edit-coffee" style="${c ? coffeeTint(c) : tint('slate')}">${c ? thumb(c) : html`<span class="thumb none">${icon('bag')}</span>`}<span><b>${c ? called(c) : 'Which beans?'}</b><small>${c ? c.roaster : 'So that every cup is taken off the bag'}</small></span>${icon('next')}</button>`}
    <div class="edit-plot shine" data-key="plot"><div class="plot" data-keep="1">${curveOf(r, 'big-curve')}</div><div class="plot-foot"><span>${ed.recipe ? ed.title : 'Preview'}</span><span>${waterOf(r)} ml in ${clock(seconds(r))}</span></div></div>
    <div class="dials" data-key="dials">${dials.map(k => { const x = DIALS[k]; return html`<button class="dial" data-act="edit-dial" data-dial="${k}" data-key="${k}" aria-pressed="${all && k === ed.dial ? 'true' : 'false'}"><b>${shownValue(x, x.get(r))}${x.unit ? html`<small>${x.unit}</small>` : ''}</b><span>${x.label}</span></button>`; })}</div>
    ${all ? html`${ruler()}<p class="say" data-key="say">${d.say(d.get(r), r)}</p>` : ''}
    <div class="head" data-key="pours-head"><h2>Pours</h2>${r.pours.length < MAX_POURS && waterOf(r) >= (r.pours.length + 1) * 15 ? html`<button data-act="edit-add">Add one</button>` : ''}</div>
    <div class="edit-pours" data-key="pours">${r.pours.map(pour)}</div>
    ${problems({ ...r, pours: r.pours }).map(p => html`<p class="bad">${p}</p>`)}</div>`;
}
function pour(p, i) {
  const on = ed.pour === i;
  return html`<div class="edit-pour ${on ? 'on' : ''}" data-key="p${i}"><button class="edit-pour-top" data-act="edit-pour" data-i="${i}" aria-expanded="${on ? 'true' : 'false'}"><span><b>${i ? `Pour ${i + 1}` : 'Bloom'}</b><small>${[tempText(p.temp), p.pattern, p.pause ? `wait ${p.pause} s` : ''].filter(Boolean).join(', ')}</small></span><span class="much">${p.ml}<small>ml</small></span>${icon('down')}</button>
    ${on ? html`<div class="edit-pour-in"><div class="dials four">${Object.entries(POUR).map(([k, x]) => html`<button class="dial" data-act="edit-dial" data-dial="${k}" data-pour="${i}" aria-pressed="${ed.dial === k ? 'true' : 'false'}"><b>${plain(x.get(p))}</b><span>${x.label}${k === 'flow' ? '' : `, ${x.unit}`}</span></button>`)}</div>${ruler()}
      ${segments('edit-pattern', [['centered', 'Center'], ['spiral', 'Spiral'], ['circular', 'Circle']], p.pattern || 'spiral', 'How it pours')}
      <button class="switch-row" data-act="edit-shake" role="switch" aria-checked="${p.shake && p.shake !== 'none' ? 'true' : 'false'}"><span><b>Shake ${p.shake === 'before' ? 'before' : p.shake === 'both' ? 'before and after' : 'afterwards'}</b><small>Wets all of the coffee, and adds body</small></span><i></i></button>
      ${ed.draft.pours.length > 1 ? html`<button class="link danger" data-act="edit-drop">${icon('trash')}Remove this pour</button>` : ''}</div>` : ''}</div>`;
}
/** A version that nobody has brewed and that xBloom does not have can simply be changed. Otherwise the change becomes the next version. */
const quiet = () => { const v = data.recipes[ed.recipe]?.versions.find(x => x.id === ed.version); return v && !v.xbId && !cupsOf.version(v.id).length; };
function foot() {
  const r = data.recipes[ed.recipe], n = r ? Math.max(...r.versions.map(v => v.n)) + 1 : 1;
  return html`<button class="btn solid grow" data-act="edit-save" ${r && !changed() ? 'disabled' : ''}>${!r ? 'Save' : !changed() ? 'Turn a number to change it' : quiet() ? 'Save' : `Save as v${n}`}</button>`;
}
const redraw = () => sheetOf('edit')?.draw();

acts['edit-dial'] = el => { tick(); choose(el.dataset.dial, el.dataset.pour == null ? null : Number(el.dataset.pour)); redraw(); };
acts['edit-pour'] = el => { tick(); const i = Number(el.dataset.i); if (ed.pour === i) choose('grind'); else choose('ml', i); redraw(); };
acts['edit-pattern'] = el => { tick(); Object.assign(ed.draft, put(ed.draft, ed.pour, { pattern: el.dataset.v })); ed.base = structuredClone(ed.draft); redraw(); };
acts['edit-shake'] = () => { tick(); const p = ed.draft.pours[ed.pour]; Object.assign(ed.draft, put(ed.draft, ed.pour, { shake: p.shake && p.shake !== 'none' ? 'none' : 'after' })); ed.base = structuredClone(ed.draft); redraw(); };
acts['edit-style'] = el => { if (el.dataset.v === ed.style) return; tick(); ed.style = el.dataset.v; ed.draft = begin(ed.style); choose(ed.dial === 'ice' ? 'grind' : DIALS[ed.dial] ? ed.dial : 'grind'); redraw(); };
acts['edit-back'] = () => { tick(); ed.draft = ed.first ? structuredClone(ed.first) : begin(ed.style); $$('.ruler', sheetOf('edit').panel).forEach(x => x.remove()); choose('grind'); redraw(); };
acts['edit-coffee'] = () => go.chooseCoffee(null, id => { ed.coffee = id; sheetOf('edit').style(look()); redraw(); });
acts['edit-add'] = () => {
  tick();
  const list = ed.draft.pours, i = list.reduce((a, p, k) => (k && p.ml > list[a].ml ? k : a), list.length > 1 ? 1 : 0), p = list[i], half = Math.floor(p.ml / 2);
  const pours = [...list.slice(0, i), { ...p, ml: p.ml - half, pause: p.pause || 10 }, { ...p, ml: half, shake: 'none' }, ...list.slice(i + 1)].map(names);
  Object.assign(ed.draft, { pours }); choose('ml', i + 1); redraw();
};
acts['edit-drop'] = () => { tick(); const pours = balance(ed.draft.pours.filter((_, k) => k !== ed.pour), ed.draft.dose, ed.draft.ratio).map(names); Object.assign(ed.draft, { pours }); choose('grind'); redraw(); };
const names = (p, i) => ({ ...p, name: /^(bloom|pour \d+)$/i.test(p.name || '') || !p.name ? (i ? `Pour ${i + 1}` : 'Bloom') : p.name });

acts['edit-save'] = () => {
  const { recipe, version, draft, first, title, style, coffee } = ed;
  if (recipe && !data.recipes[recipe]) return sheetOf('edit').close('down');
  if (recipe) {
    const r = data.recipes[recipe], v = r.versions.find(x => x.id === version);
    if (v && quiet()) {
      // What this version changed is told anew, against the one before it.
      const before = r.versions[r.versions.indexOf(v) - 1], what = before ? inWords(differences({ ...before, ice: iceOf(r, before).g }, draft)) : '';
      change(d => { Object.assign(d.recipes[recipe].versions.find(x => x.id === version), structuredClone(draft), { change: what }); });
      toast('Saved', { icon: 'check' });
    } else {
      const { id, undo } = addVersion(recipe, structuredClone(draft), { from: version, what: inWords(differences(first, draft)), same: Boolean(v) && sameBrew(v, draft) }), n = data.recipes[recipe].versions.at(-1).n;
      if (viewing.has(recipe)) { viewing.set(recipe, id); sheetOf(`recipe-${recipe}`)?.draw(); }
      toast(`Saved as v${n}`, { icon: 'check', action: 'Undo', run: () => { undo(); if (viewing.has(recipe)) { viewing.set(recipe, version); sheetOf(`recipe-${recipe}`)?.draw(); } } });
    }
  } else {
    const c = data.coffees[coffee], id = newId(), named = title.trim() || (style === 'iced' ? 'My iced' : 'My hot'), full = [c && called(c), style === 'iced' ? `Iced ${named}` : `Hot ${named}`].filter(Boolean).join(' - ');
    change(d => { d.recipes[id] = { id, coffee: coffee || null, title: named, style, color: c ? colourOf(c) : 'slate', verdict: 0, from: 'own', used: 0, added: Date.now(), versions: [{ id: `${id}v`, n: 1, name: nameFor({ versions: [{ name: text(full, 40).replace(/…$/, '') }] }, 1), ...structuredClone(draft), xbId: null, xbBy: null, link: '', mine: false, change: '', because: '', added: Date.now() }] }; });
    toast(`“${named}” is saved`, { icon: 'check', action: 'See it', run: () => go.recipe(id) });
  }
  sheetOf('edit').close('down');
};

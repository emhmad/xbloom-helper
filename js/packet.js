// What travels between the recipe finder in Claude and the Recipes app: one piece of text that goes over the clipboard,
// because the phone keeps the two apart. The same file is in both. Whatever comes in is untrusted: every field is read with care.

import { tidy, text, COLOURS, ROASTS, whole, num } from './recipe.js';

const bytesOf = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const base64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const MOST = 16e6;   // bytes, unpacked
async function through(bytes, stream) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length; parts.push(value);
    if (n > MOST) { reader.cancel().catch(() => {}); throw new Error('too long'); }
  }
  const all = new Uint8Array(n);
  n = 0;
  for (const p of parts) { all.set(p, n); n += p.length; }
  return all;
}

/** Some lines for a person to read, then the packed part. */
export async function write(packet, lines) {
  const plain = new TextEncoder().encode(JSON.stringify({ v: 1, ...packet }));
  let kind = 'p', bytes = plain;
  try { bytes = await through(plain, new CompressionStream('deflate-raw')); kind = 'z'; } catch { /* an old browser: it travels as it is */ }
  return `${lines}\n\nXB1${kind}.${base64(bytes)}`;
}
/** The packet inside whatever was pasted, or null. */
export async function read(pasted) {
  // Mail and chat apps may break the long part into lines.
  const m = /XB1([zp])\.([\w\s\u200b-]{40,})/.exec(String(pasted || ''));
  if (!m) return null;
  try {
    let bytes = bytesOf(m[2].replace(/[\s\u200b]+/g, ''));
    if (m[1] === 'z') bytes = await through(bytes, new DecompressionStream('deflate-raw'));
    if (bytes.length > MOST) return null;
    const p = JSON.parse(new TextDecoder().decode(bytes));
    return p && typeof p === 'object' && p.v === 1 ? clean(p) : null;
  } catch { return null; }
}

// ---------------------------------------------------------------- reading with care
const idOf = v => (/^[\w-]{1,40}$/.test(String(v ?? '')) ? String(v) : null);
const link = v => (/^https:\/\/[^\s"'<>]{4,500}$/i.test(String(v ?? '')) ? String(v) : '');
const list = (v, most) => (Array.isArray(v) ? v.slice(0, most) : []);
const time = v => (Number(v) > 1.4e12 && Number(v) < 4e12 ? Number(v) : null);
const size = v => { const n = num(v); return n >= 10 && n <= 5000 ? Math.round(n) : null; };
const photo = v => (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]{100,400000}$/.test(String(v ?? '')) ? String(v) : null);

function cleanCoffee(c) {
  const id = idOf(c?.id), name = text(c?.name, 80);
  if (!id || !name) return null;
  const roast = String(c.roast || '').toLowerCase();
  return {
    id, name, short: text(c.short, 28), roaster: text(c.roaster, 50), origin: text(c.origin, 60), region: text(c.region, 60), farm: text(c.farm, 60), variety: text(c.variety, 60),
    process: text(c.process, 50), altitude: text(c.altitude, 30), roast: ROASTS.includes(roast) ? roast : '', notes: list(c.notes, 6).map(n => text(n, 30)).filter(Boolean),
    extra: text(c.extra, 240), note: text(c.note, 400), shop: link(c.shop), rest: list(c.rest, 2).map(num).filter(n => n > 0 && n < 120),
    roastDate: /^\d{4}-\d\d-\d\d$/.test(c.roastDate || '') ? c.roastDate : '', size: size(c.size), price: num(c.price) > 0 ? num(c.price) : null, cur: text(c.cur, 6),
    photo: photo(c.photo), added: time(c.added), color: COLOURS[c.color] ? String(c.color) : '',
    // The coffee it is here already, by its short number, when another bag of it was scanned, and when somebody last corrected it by hand.
    own: idOf(c.own), again: time(c.again), fixed: time(c.fixed),
  };
}
function cleanRecipe(r) {
  const id = idOf(r?.id);
  if (!id || !Array.isArray(r.pours)) return null;
  const t = tidy(r, { exact: true });
  if (!t.pours.length || !t.dose || !t.ratio) return null;
  return {
    ...t, name: text(r.name, 60) || t.name, id, coffee: idOf(r.coffee), parent: idOf(r.parent), link: link(r.link), added: time(r.added), fav: r.fav === true,
    color: COLOURS[r.color] || /^#[0-9a-f]{6}$/i.test(r.color || '') ? r.color : 'slate', change: text(r.change, 160), because: text(r.because, 160),
    goal: text(r.goal, 120), why: text(r.why, 460), best: text(r.best, 160), expect: text(r.expect, 160), tip: text(r.tip, 220), basis: text(r.basis, 40), as: text(r.as, 80), maker: text(r.maker, 60),
    based: list(r.based, 3).map(b => ({ who: text(b?.who, 60), what: text(b?.what, 200), url: link(b?.url) })).filter(b => b.who || b.what),
    xbId: whole(r.xbId), xbBy: whole(r.xbBy),
  };
}
const TASTE = /^(sour|bitter|dry|weak|strong|flat|muddy|boozy|good|sweet|juicy|floral|clean|full)$/;
function cleanCup(c) {
  const at = time(c?.at), recipe = idOf(c?.recipe), stars = Math.round(Number(c?.stars));
  return at && recipe ? { at, recipe, stars: stars >= 1 && stars <= 5 ? stars : null, tastes: list(c.tastes, 3).filter(t => TASTE.test(t)), note: text(c.note, 300) } : null;
}
function clean(p) {
  return {
    v: 1, from: text(p.from, 20), at: time(p.at), finder: link(p.finder), dose: num(p.dose),
    coffees: list(p.coffees, 60).map(cleanCoffee).filter(Boolean), recipes: list(p.recipes, 200).map(cleanRecipe).filter(Boolean), cups: list(p.cups, 500).map(cleanCup).filter(Boolean),
  };
}

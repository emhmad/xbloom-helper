// Recipe maths: what the xBloom Studio accepts and what a recipe adds up to.
// Nothing here touches the page, so every function can be run and tested on its own.

/** A list to look things up in that holds only what stands here. In an ordinary object a word from outside such as "constructor" finds something. */
const table = entries => Object.assign(Object.create(null), entries);

// ---------------------------------------------------------------- limits
// [lowest, highest, step]. Dose depends on the dripper.
export const DOSE = table({ omni: [5, 18, 0.5], xpod: [15, 15, 0.5], other: [5, 25, 0.5] });
export const RANGE = {
  ratio: [5, 25, 0.5],
  grind: [1, 80, 1],
  rpm: [60, 120, 10],
  ml: [5, 240, 1],
  temp: [40, 95, 1],
  pause: [0, 59, 1],
  flow: [3, 3.5, 0.1],
  ice: [0, 300, 5],
};
export const MAX_POURS = 9;
export const PATTERNS = ['centered', 'spiral', 'circular'];
export const SHAKES = ['none', 'before', 'after', 'both'];
export const CUPS = table({ omni: 'Omni dripper', xpod: 'xPod', other: 'Other dripper' });
export const ROASTS = ['light', 'medium-light', 'medium', 'medium-dark', 'dark'];

/** Clamp to the range and round to its step. */
export function snap(value, [min, max, step = 1]) {
  const v = Math.min(max, Math.max(min, value));
  return Number((min + Math.round((v - min) / step) * step).toFixed(2));
}

/**
 * A pour's temperature as xBloom keeps it: 40 to 95, then 98 for boiling and 20 for room temperature.
 * It shows everything above 95 and below 40 as those two. More than 100 can only be Fahrenheit.
 */
export function heat(t) {
  const c = Math.round(t > 100 ? (t - 32) / 1.8 : t);
  return c > 95 ? 98 : c < 40 ? 20 : c;
}

/** The first number in "94 °C", "1:16" (gives 16) or 94. Null when there is none. */
export function num(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const s = String(value ?? '').replace(/^\s*1\s*:\s*/, '').replace(',', '.');
  const m = s.match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

/** One line of plain text, cut at a word when it runs long. */
export function text(value, max = 200) {
  const s = String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).replace(/[\s,;:&–—-]+$/, '') + '…';
}

export const sum = list => list.reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- colours
// A recipe takes its colour from the first tasting note we know. [top, bottom] of the tile.
export const COLOURS = table({
  cherry: ['#E0454C', '#9B1F33'],
  berry: ['#D93F86', '#8E1A58'],
  citrus: ['#EC7226', '#AA410B'],
  tropical: ['#D08E06', '#7E4E02'],
  honey: ['#C98338', '#834B12'],
  cocoa: ['#99674A', '#553222'],
  herb: ['#5DA050', '#2C6531'],
  mint: ['#35AC93', '#0E6456'],
  sky: ['#4796E4', '#1A569F'],
  floral: ['#9A78D8', '#583897'],
  wine: ['#AC4775', '#651B41'],
  slate: ['#74859F', '#3C485C'],
});

const NOTE_WORDS = [
  ['wine', /wine|winey|rum|whisk|brandy|cognac|liqueur|boozy|ferment|raisin|prune|fig\b|date\b|dates|plum|grape(?!fruit)/],
  ['floral', /floral|flower|jasmine|rose\b|roses|lavender|violet|bergamot|earl grey|hibiscus|orange blossom|elderflower|lilac/],
  ['berry', /berry|berries|raspberr|strawberr|blueberr|blackberr|blackcurrant|cassis|currant|pomegranate|acai/],
  ['tropical', /tropical|mango|pineapple|papaya|passion|banana|guava|lychee|litchi|coconut|melon|kiwi|jackfruit/],
  ['citrus', /citrus|orange|lemon|lime|grapefruit|mandarin|tangerine|yuzu|clementine|kumquat/],
  ['cherry', /cherry|cherries|red apple|apple|red fruit|peach|apricot|nectarine|stone fruit|watermelon|tomato|pear/],
  ['herb', /green tea|herb|matcha|lemongrass|basil|sage|cucumber|vegetal|grassy/],
  ['mint', /mint|eucalyptus|menthol|pine|juniper|clean|crisp/],
  ['honey', /honey|caramel|toffee|butterscotch|maple|syrup|brown sugar|panela|cane sugar|sugar|black tea|tea\b|vanilla|biscuit|malt|nougat|cinnamon|spice/],
  ['cocoa', /chocolate|cocoa|cacao|nut|almond|hazelnut|walnut|pecan|praline|tobacco|cedar|smok|roast/],
];

/** What the families are called when recipes are browsed by taste. */
export const TASTE_NAMES = {
  berry: 'Berries', citrus: 'Citrus', floral: 'Floral', cocoa: 'Chocolate and nuts', cherry: 'Stone fruit',
  tropical: 'Tropical', honey: 'Caramel and honey', wine: 'Wine and rum',
};
/** Every family that some tasting words belong to. */
export const tastesOf = (notes = []) => NOTE_WORDS.filter(([, words]) => notes.some(n => words.test(String(n).toLowerCase()))).map(([family]) => family);

/** What suits a coffee as well when its first colour is taken. */
const NEAR = table({
  cherry: ['citrus', 'wine', 'floral'], berry: ['floral', 'wine', 'citrus'], citrus: ['cherry', 'herb', 'floral'], tropical: ['herb', 'cherry', 'floral'], honey: ['cocoa', 'cherry', 'floral'], cocoa: ['wine', 'honey', 'slate'],
  herb: ['tropical', 'sky', 'cocoa'], mint: ['sky', 'slate', 'floral'], sky: ['mint', 'floral', 'slate'], floral: ['berry', 'sky', 'wine'], wine: ['berry', 'cocoa', 'floral'], slate: ['sky', 'mint', 'cocoa'],
});
/** Too close to stand side by side: less than 8 apart in OKLab, times 100. The next pair is at 8.8. */
const ALIKE = [['tropical', 'honey'], ['citrus', 'honey'], ['citrus', 'tropical'], ['herb', 'mint'], ['cherry', 'berry']];
/** The colour family for some tasting words. With `taken`, the best one that is still free and can be told apart from those. */
export function colourFor(notes = [], taken = []) {
  const fits = notes.flatMap(note => NOTE_WORDS.filter(([, words]) => words.test(String(note).toLowerCase())).map(([family]) => family)), first = fits[0] || 'slate';
  const free = f => !taken.includes(f), apart = f => free(f) && !ALIKE.some(p => p.includes(f) && p.some(x => x !== f && taken.includes(x))), near = [...fits, first, ...NEAR[first]], all = Object.keys(COLOURS);
  return near.find(apart) || near.find(free) || all.find(apart) || all.find(free) || first;
}

/** A safe [top, bottom] pair for any stored colour: a family name or "#rrggbb". */
export function shades(colour) {
  if (COLOURS[colour]) return COLOURS[colour];
  if (/^#[0-9a-f]{6}$/i.test(colour || '')) return [mix(colour, '#000000', 0.18), mix(colour, '#000000', 0.55)];
  return COLOURS.slate;
}

function mix(a, b, amount) {
  const part = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map(i => Math.round(part(a, i) * (1 - amount) + part(b, i) * amount)
    .toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------- one clean shape
const styleOf = raw => {
  if (/ice|cold/i.test(raw.style || '')) return 'iced';
  if (/hot|warm/i.test(raw.style || '')) return 'hot';
  return /\biced?\b|\bcold\b/i.test(raw.name || '') ? 'iced' : 'hot';
};

function tidyPour(p, i, exact, wide) {
  const temp = num(p.temp ?? p.c ?? p.temperature);
  const flow = num(p.flow);
  const pause = num(p.pause);
  return {
    name: text(p.name, 24) || (i === 0 ? 'Bloom' : `Pour ${i + 1}`),
    ml: snap(num(p.ml ?? p.volume) ?? 0, [0, RANGE.ml[1], 1]),
    temp: temp == null ? null : exact || wide ? heat(temp) : snap(temp, RANGE.temp),
    pause: pause == null ? 0 : snap(pause, RANGE.pause),
    pattern: PATTERNS.find(x => x.startsWith(String(p.pattern || '').toLowerCase().slice(0, 5) || '?')) || null,
    flow: flow == null ? null : snap(flow, RANGE.flow),
    shake: SHAKES.includes(p.shake) ? p.shake : null,
  };
}

/** Make the pours add up to a whole dose × ratio, which the machine insists on. */
export function balance(pours, dose, ratio) {
  // A pour that would be larger than the machine allows is poured in two.
  const halve = list => list.flatMap(p => (p.ml > RANGE.ml[1] ? [{ ...p, ml: Math.ceil(p.ml / 2), pause: 0 }, { ...p, ml: Math.floor(p.ml / 2) }] : [p]));
  const target = Math.round(dose * ratio);
  const total = sum(pours.map(p => p.ml));
  if (!total || total === target) return halve(pours);
  const out = pours.map(p => ({ ...p, ml: Math.round(p.ml) }));
  if (Math.abs(target - total) > 5) for (const p of out) p.ml = Math.round(p.ml * target / total);
  // Put what is left over in the largest pour after the bloom, or in the bloom if the others are tiny.
  const largest = list => list.reduce((a, b) => (b.ml > a.ml ? b : a));
  for (let left = target - sum(out.map(p => p.ml)); left; left -= Math.sign(left)) {
    let pour = largest(out.length > 1 ? out.slice(1) : out);
    if (left < 0 && pour.ml < 10) pour = largest(out);
    pour.ml += Math.sign(left);
  }
  return halve(out.filter(p => p.ml > 0));
}

/**
 * Turn anything recipe-shaped (Claude's answer, a screenshot, a pasted list) into the one
 * shape the app stores. With `exact`, numbers copied from a real recipe are not "improved". With `wide`, water may also be boiling or at
 * room temperature.
 */
export function tidy(raw, { exact = false, wide = false, cup: usualCup = 'omni', dose: usualDose = 15 } = {}) {
  const cup = CUPS[raw.cup] ? raw.cup : usualCup;
  const style = styleOf(raw);
  const list = Array.isArray(raw.pours) ? raw.pours : [];
  let pours = list.slice(0, MAX_POURS).map((p, i) => tidyPour(p || {}, i, exact, wide)).filter(p => p.ml > 0);
  const water = sum(pours.map(p => p.ml));

  let dose = num(raw.dose);
  if (dose == null && !exact) dose = usualDose;
  if (dose != null) dose = exact ? dose : snap(dose, DOSE[cup]);

  let ratio = num(raw.ratio);
  if (pours.length && dose && !exact) {
    // Trust the pours over the stated ratio: they are what the recipe was built from.
    ratio = snap(water / dose, RANGE.ratio);
    pours = balance(pours, dose, ratio).map(p => ({
      ...p, temp: p.temp ?? 92, flow: p.flow ?? 3.2, pattern: p.pattern || 'spiral', shake: p.shake || 'none',
    }));
  } else if (ratio == null && dose && water) {
    ratio = Number((water / dose).toFixed(1));
  }

  const grind = num(raw.grind);
  const rpm = num(raw.rpm);
  const ice = style === 'iced' ? num(raw.ice) : null;
  const extra = num(raw.bypass?.ml), number = whole(raw.xbId);
  return {
    name: text(raw.name, 60) || 'New recipe',
    coffee: text(raw.coffee, 50),
    roaster: text(raw.roaster, 50),
    title: text(raw.title, 28),
    style, cup, dose, ratio,
    grind: grind == null ? (exact ? null : 55) : snap(grind, RANGE.grind),
    rpm: rpm == null ? (exact ? null : 100) : snap(rpm, RANGE.rpm),
    ice: ice ? snap(ice, RANGE.ice) : null,
    ...(extra > 0 ? { bypass: { ml: snap(extra, RANGE.ml), temp: heat(num(raw.bypass.temp) ?? 85) } } : {}),
    ...(number ? { xbId: number, xbBy: whole(raw.xbBy) } : {}),
    pours,
    color: COLOURS[raw.color] || /^#[0-9a-f]{6}$/i.test(raw.color || '') ? raw.color : 'slate',
  };
}

/** Everything the machine would refuse, in words. Empty means it can be created. */
export function problems(r) {
  const out = [];
  const [lo, hi] = DOSE[r.cup] || DOSE.omni;
  if (!r.dose) out.push('Add a dose.');
  else if (r.dose < lo || r.dose > hi) out.push(`The ${CUPS[r.cup] || CUPS.omni} takes ${lo === hi ? `exactly ${lo}` : `${lo} to ${hi}`} g.`);
  if (!r.grind) out.push('Add a grind size.');
  if (!r.rpm) out.push('Add the grinder speed.');
  if (!r.pours?.length) out.push('Add at least one pour.');
  else {
    if (r.pours.some(p => p.temp == null)) out.push('Give every pour a temperature.');
    if (r.dose && r.ratio && Math.abs(waterOf(r) - r.dose * r.ratio) > 0.5) out.push('The pours do not add up to dose × ratio.');
    if (waterOf(r) > 500) out.push('The machine pours at most 500 ml.');
    if (r.pours.length > 9) out.push('The machine takes at most 9 pours.');
    if (r.pours.some(p => p.ml > RANGE.ml[1])) out.push(`One pour takes at most ${RANGE.ml[1]} ml. Add another pour.`);
  }
  return out;
}

// ---------------------------------------------------------------- sums
export const waterOf = r => sum((r.pours || []).map(p => p.ml));
/** How much ice an iced recipe wants when nobody has said it: so much that coffee and melted ice come to about 1:15. */
export const iceFor = r => (r.dose && r.ratio ? snap(r.dose * Math.min(7, Math.max(3, 15 - r.ratio)), RANGE.ice) : null);

/** When each pour starts, ends and finishes resting (seconds), and the water so far (ml). */
export function timeline(r) {
  let t = 0, v = 0;
  return (r.pours || []).map((p, i) => {
    const from = t, below = v;
    t += p.ml / (p.flow || 3.2);
    v += p.ml;
    const end = t;
    t += p.pause || 0;
    return { i, from, end, rest: t, below, total: v };
  });
}
export const seconds = r => timeline(r).at(-1)?.rest ?? 0;
export const clock = s => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
/** Always stands after "at". */
export const tempText = t => (t == null ? '' : t < 40 ? 'room temperature' : t > 95 ? 'boiling' : `${t}°C`);
export const plain = n => (n == null ? '' : String(Number(Number(n).toFixed(1))));

// ---------------------------------------------------------------- the pour curve
/** Water in the cup over time, as SVG paths. Corners are eased so it reads as liquid. */
export function curve(r, width, height, { left = 0, right = 0, top = 0, bottom = 0, soft = 7 } = {}) {
  const steps = timeline(r);
  if (!steps.length) return null;
  const T = steps.at(-1).rest || 1, V = steps.at(-1).total || 1;
  const x = t => left + (t / T) * (width - left - right);
  const y = v => height - bottom - (v / V) * (height - top - bottom);
  const pts = [[x(0), y(0)]];
  for (const s of steps) {
    pts.push([x(s.end), y(s.total)]);
    if (s.rest > s.end) pts.push([x(s.rest), y(s.total)]);
  }
  const line = soften(pts, soft);
  const floor = height;
  return { line, area: `${line}L${n2(pts.at(-1)[0])} ${floor}L${n2(pts[0][0])} ${floor}Z`, x, y, steps, T, V };
}

const n2 = n => Number(n.toFixed(2));
function soften(pts, radius) {
  const at = ([x, y]) => `${n2(x)} ${n2(y)}`;
  const toward = (a, b, d) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const k = Math.min(d, len / 2) / len;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  let d = `M${at(pts[0])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    d += `L${at(toward(pts[i], pts[i - 1], radius))}Q${at(pts[i])} ${at(toward(pts[i], pts[i + 1], radius))}`;
  }
  return d + `L${at(pts.at(-1))}`;
}

// ---------------------------------------------------------------- names
/** "Elora CF10 - Hot" → "Elora CF10 - Hot v2" → "… v3". */
export function nextVersion(name) {
  const m = name.match(/^(.*?)\s+v(\d+)$/i);
  return m ? `${m[1]} v${Number(m[2]) + 1}` : `${name} v2`;
}

/** A coffee's name in at most `max` letters. Words that hardly tell coffees apart go first, and only then the end. */
export function fitName(name, max) {
  let s = text(name, 60);
  for (const spare of [/\bcoffees?\b/gi, /\b(micro|nano)?[- ]?lots?\b\s*(no\.?|#)?\s*\d*/gi, /\b(single origin|reserve|speciality|specialty|filter|estate|farm|finca|village|washing station)\b/gi, /\b(naturals?|washed|honey|anaerobic|process(ed)?)\b/gi]) {
    if (s.length <= max) break;
    const less = s.replace(spare, ' ').replace(/\s+/g, ' ').replace(/^[\s,–—-]+|[\s,–—-]+$/g, '');
    if (less.length > 3) s = less;
  }
  return text(s, max);
}
/** What a coffee is called on a card: its short name. A long name gives way to the farm, which says more than half of a name. */
export const nameOnCard = (c, most = 22) => { const name = c.name || c.origin || 'Coffee', farm = c.farm || ''; return c.short || (name.length > most && farm.length > 2 && farm.length <= most ? farm : fitName(name, most)); };
/** Whether two words are the same but for one letter: one more, one less, another one, or two of them swapped. */
export function almost(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0;
  while (i < a.length && a[i] === b[i]) i++;
  while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++;
  const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j);
  return Math.max(x.length, y.length) < 2 || (x.length === 2 && x[0] === y[1] && x[1] === y[0]);
}
/** Whether a text has a word that begins like the typed one, give or take a slip of the finger. Short words are taken as they are. */
export const slipped = (typed, text) => typed.length > 4 && text.split(/[^\p{L}\p{N}]+/u).some(w => w.length > 3 && [0, 1, -1].some(by => almost(typed, w.slice(0, typed.length + by))));
/** The name without a trailing "- Hot" or "- Iced", which the card already shows as an icon. */
export const shortName = name => name.replace(/\s*[-–—·(]\s*(iced?|hot|cold)\)?\s*$/i, '').trim() || name;

// ---------------------------------------------------------------- links
/** Finds an xBloom share link in whatever was pasted. */
export function findShareLink(pasted) {
  const m = String(pasted || '').match(/https:\/\/share-h5\.xbloom\.com\/[^\s"'<>]*/i);
  if (!m) return null;
  try {
    const url = new URL(m[0]);
    return url.hostname === 'share-h5.xbloom.com' && url.searchParams.get('id') ? url.href : null;
  } catch { return null; }
}
export const shareId = link => { try { return new URL(link).searchParams.get('id'); } catch { return null; } };
export const shareLink = id => `https://share-h5.xbloom.com/?id=${encodeURIComponent(id)}`;
/** Finds a recipe's page on xBloom's website: its number, and whether it is one of the person's own. */
export function findHubPage(pasted) {
  const m = String(pasted || '').match(/https:\/\/collective\.xbloom\.com\/recipe\/(\d{1,12})(\?[^\s"'<>]*)?/i);
  return m ? { number: Number(m[1]), own: /[?&]type=2\b/.test(m[2] || '') } : null;
}
/** xBloom's number for a recipe or a person, or null. */
export const whole = v => (/^\d{1,12}$/.test(String(v ?? '')) && Number(v) > 0 ? Number(v) : null);

const PATTERN_CODE = { centered: 1, spiral: 2, circular: 3 };
const CUP_CODE = { xpod: 1, omni: 2, other: 3 };

/** A recipe as a short, URL-safe string for the page that creates it in xBloom. */
export function pack(r, id) {
  const [top] = shades(r.color);
  const body = {
    v: 1, id, n: text(r.name, 40), d: r.dose, r: r.ratio, g: r.grind, s: r.rpm, c: CUP_CODE[r.cup] || 2, h: top,
    p: r.pours.map(p => [
      text(p.name, 24), p.ml, p.temp, p.flow ?? 3.2, PATTERN_CODE[p.pattern] || 2, p.pause || 0,
      p.shake === 'before' || p.shake === 'both' ? 1 : 2,
      p.shake === 'after' || p.shake === 'both' ? 1 : 2,
    ]),
  };
  if (r.ice) body.i = r.ice;
  if (r.bypass) body.b = [r.bypass.ml, r.bypass.temp];
  return toBase64Url(JSON.stringify(body));
}
export function toBase64Url(s) {
  let bin = '';
  for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

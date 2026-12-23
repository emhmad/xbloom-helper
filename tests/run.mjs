// Runs named cases, a few at a time, and says which ones fail. A case gives back its pages: none of them may have logged a problem.
import assert from 'node:assert/strict';
export async function run(cases, after, most = 4) {
  const only = process.argv[2]?.split(','), list = Object.entries(cases).filter(([n]) => !only || only.includes(n)); let ok = 0; const bad = [];
  // Pages of one browser share one clipboard: the cases that use it go one after the other.
  const copies = list.filter(c => /clipboard/.test(c[1])), others = list.filter(c => !copies.includes(c));
  const work = async (list = others) => { for (;;) { const c = list.shift(); if (!c) return; try { for (const p of (await c[1]()) || []) { assert.deepEqual(p.problems, []); await p.ctx.close(); } ok++; } catch (e) { bad.push(`✗ ${c[0]}\n  ${String(e.stack || e).slice(0, 900)}`); } } };
  await Promise.all([work(copies), ...Array.from({ length: Math.max(1, most - 1) }, () => work())]); if (bad.length) console.log(bad.join('\n')); console.log(`${ok} passed, ${bad.length} failed`); await after(); process.exit(bad.length ? 1 : 0);
}

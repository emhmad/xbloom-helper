// Run inside the page: what is too small, too wide, cut off or without a name.
export const check = () => {
  const out = [], top = [...document.querySelectorAll('.layer:not(.closing), .menu-layer')].at(-1), root = top || (document.querySelector('#gate')?.hidden === false && document.querySelector('#gate').children.length ? document.querySelector('#gate') : document.querySelector('#app'));
  const name = e => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}${e.dataset?.act ? `[${e.dataset.act}]` : ''} “${(e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30)}”`;
  const W = innerWidth, visible = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0' && !e.closest('[aria-hidden=true], .ghost'); };
  if (document.documentElement.scrollWidth > W) out.push(`page wider than the screen by ${document.documentElement.scrollWidth - W}`);
  for (const e of root.querySelectorAll('*')) {
    if (!visible(e)) continue; const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (e.closest('.page') && !top) { const pg = e.closest('.page').getBoundingClientRect(); if (Math.abs(pg.left) > 4) continue; }
    const inScroller = (() => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (/(auto|scroll|hidden)/.test(getComputedStyle(x).overflowX) && !x.matches('.page, .pager, .sheet-in')) return true; return false; })();
    if (!inScroller && (r.right > W + 1 || r.left < -1) && !e.closest('svg') && s.position !== 'fixed' && !e.matches('.glow, .glow *, .reel, .hscroll')) out.push(`outside the screen: ${name(e)} ${Math.round(r.left)}…${Math.round(r.right)}`);
    if (e.matches('button, a[href], input, textarea, summary, [role=slider], [role=tab], select') && !e.disabled) { const grown = { w: r.width, h: r.height }; for (const at of ['::after', '::before']) { const pad = getComputedStyle(e, at); if (pad.content !== 'none' && pad.position === 'absolute') { grown.w = Math.max(grown.w, parseFloat(pad.width) || 0); grown.h = Math.max(grown.h, parseFloat(pad.height) || 0); } } if (Math.min(grown.w, grown.h) < 43.5) out.push(`small target ${Math.round(grown.w)}×${Math.round(grown.h)}: ${name(e)}`); const label = e.getAttribute('aria-label') || e.textContent.trim() || e.labels?.[0]?.textContent || e.placeholder || e.title; if (!label) out.push(`no name: ${name(e)}`); }
    const own = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()); if (!own) continue; const size = parseFloat(s.fontSize); if (size < 13 && !e.closest('svg, .dock')) out.push(`text of ${size} px: ${name(e)}`); if (e.matches('input, textarea') && size < 16) out.push(`field of ${size} px: ${name(e)}`);
    if (e.scrollWidth > e.clientWidth + 1 && s.overflowX !== 'visible' && s.textOverflow !== 'ellipsis' && !e.matches('input, textarea')) out.push(`cut off: ${name(e)}`); if (s.whiteSpace === 'nowrap' && s.overflowX === 'visible' && e.parentElement && r.right > e.parentElement.getBoundingClientRect().right + 2 && !inScroller) out.push(`runs out of its box: ${name(e)}`);
  }
  for (const f of root.querySelectorAll('input:not([type=file]), textarea')) if (visible(f) && parseFloat(getComputedStyle(f).fontSize) < 16) out.push(`field under 16 px: ${name(f)}`);
  return [...new Set(out)];
};

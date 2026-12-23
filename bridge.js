// The code moved to js/. A browser that still has the old page in its cache asks for this file: it only fetches the new page.
let tries = 0;
try { tries = Number(sessionStorage.getItem('xb-moved')) || 0; sessionStorage.setItem('xb-moved', String(tries + 1)); } catch { tries = 0; }
if (tries < 4) setTimeout(() => location.reload(), tries * 2000);

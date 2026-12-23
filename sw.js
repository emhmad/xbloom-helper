// Keeps the app's own files on the phone: it opens at once, and without a connection.
// It never sees a password, a sign-in or a recipe. Those requests go straight from the page to xBloom.

// tools/stamp.mjs writes this list: every file with its checksum.
const FILES = {
  'index.html': '0Af4Og5QS5cARNEXxzXGxt',
  'app.css': 'tZauOH0maPs54ElfDVbai5',
  'app.webmanifest': 'VroUWWG7k2rRRq6cp1SWgq',
  'icon.png': 'KhzzTC+sjsL0hnnxeBwd1B',
  'icon-512.png': 'BkPelzVrl0jQTXzDpgxite',
  'js/account.js': 'JVAalao/u60i5EYVwTKo1r',
  'js/app.js': 'eCMJDZNKvRKOoAt+E/RlvU',
  'js/claude.js': '6wmDLpJ6xVmQUtFMtxywqw',
  'js/detail.js': 'wMJPUXL/jfQf1vo30fCgwM',
  'js/edit.js': 'BIfMe2frRCmw05fpGKksoR',
  'js/enter.js': 'CSn596tjTzIt5TYHJP0Q5E',
  'js/face.js': 'xFufFUNFScul5dx7gucy4X',
  'js/flows.js': 'UOCoLFP8NBhXWIau9WiDDm',
  'js/frame.js': 'mRLmpJUp48HovudH/i8Z1I',
  'js/graph.js': 'bImVpIeZNSeS3BLUCVKufM',
  'js/home.js': 'gQHqMELMUP81mIgFnze6oI',
  'js/hop.js': 'Gg+8Awrz9abhx4+ZrDx9L+',
  'js/journal.js': 'ZdhHhxGPR+KiQoImTIJbtD',
  'js/motion.js': 'lWb/c59d2M1GhrcSyA3eRc',
  'js/open.js': 'auKW+e6075RXfJOI4+sZ+0',
  'js/packet.js': 'Ybp8we25mNb66FypL5d/Hu',
  'js/pieces.js': 'Yk1780TnTS5fWsvouyjC2k',
  'js/rate.js': 'FoR+ah9DHPHYYZenhNpr+i',
  'js/recipe.js': '2HiBbaKyMpe5sqe+9iZFTA',
  'js/shelf.js': 'DqoLePV8NqBshoGKA55n3c',
  'js/start.js': 'ykfukNuZPZJwDi9PCBEFxm',
  'js/stock.js': '6oDocN1si553tbj4utpphG',
  'js/store.js': '0EjpuU9jK10BEkeNDmq06N',
  'js/taste.js': 'jG8PQPW7tNLnLaWAzApsg/',
  'js/tune.js': 'w3njce2J0r0afo1E1rFogO',
  'js/ui.js': 'gr4qPEWTWfrqP5kF4BiabU',
};
const VERSION = 'jSgjKtu9'; // stamp

const HOME = new URL('./', location.href).pathname, OURS = 'recipes-', CACHE = OURS + VERSION;
const checksum = async body => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', body)))).slice(0, 22);

// A new version comes in complete or not at all. While a release is still being copied to all servers, old and new files can be mixed:
// then a checksum is wrong, this version is not installed, and the phone tries again later. Until then the old one goes on working.
addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await Promise.all(Object.entries(FILES).map(async ([name, sum]) => {
    const answer = await fetch(name, { cache: 'reload' }), body = await answer.arrayBuffer();
    if (!answer.ok || await checksum(body) !== sum) throw new Error(`${name} is not there yet`);
    await cache.put(name, new Response(body, { headers: { 'Content-Type': answer.headers.get('Content-Type') || 'application/octet-stream' } }));
  }));
})()));

// It takes over when nobody uses the old one any more, or when the page says so because the app was just left (see js/start.js).
addEventListener('message', e => { if (e.data === 'take over') skipWaiting(); });
addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => k.startsWith(OURS) && k !== CACHE).map(k => caches.delete(k))))));

addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(HOME)) return;
  const name = url.pathname.slice(HOME.length) || 'index.html';
  if (name in FILES) e.respondWith(caches.open(CACHE).then(c => c.match(name)).then(kept => kept || fetch(e.request)));
});

// Run this after every change, before uploading:  node tools/stamp.mjs
// It writes the list of files with their checksums into sw.js, so that phones notice the new version and take it only when it is complete,
// and the list of modules into index.html, so that they load side by side on the first visit.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url), read = name => readFileSync(new URL(name, root)), text = name => read(name).toString();
const put = (name, from, to) => { const old = text(name), now = old.replace(from, () => to); if (!from.test(old)) throw new Error(`${name}: the place for the list is gone`); if (now !== old) writeFileSync(new URL(name, root), now); };
const modules = readdirSync(new URL('js/', root)).filter(f => f.endsWith('.js')).sort().map(f => `js/${f}`);

put('index.html', /<!-- modules -->[^]*?<!-- \/modules -->/, `<!-- modules -->\n${modules.map(m => `<link rel="modulepreload" href="${m}">`).join('\n')}\n<!-- /modules -->`);

const sum = body => createHash('sha256').update(body).digest('base64').slice(0, 22);
const files = Object.fromEntries(['index.html', 'app.css', 'app.webmanifest', 'icon.png', 'icon-512.png', ...modules].map(name => [name, sum(read(name))]));
const version = sum(JSON.stringify(files)).replace(/[^A-Za-z0-9]/g, '').slice(0, 8);
put('sw.js', /const FILES = \{[^]*?\};/, `const FILES = {\n${Object.entries(files).map(([name, s]) => `  '${name}': '${s}',`).join('\n')}\n};`);
put('sw.js', /const VERSION = '[^']*';/, `const VERSION = '${version}';`);
console.log(`Version ${version}, ${Object.keys(files).length} files.`);

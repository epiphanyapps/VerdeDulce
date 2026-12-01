// Gives each built page its language in <html lang> and hreflang alternates to its other-language twin (#76).
// Exact writes app.json's one `lang` on every page and has no head entry for alternates; the app's root view
// carries `lang=locale` too, which stays right when the reader switches language without a page load.
//
//   bun scripts/locale-head.mjs dist           rewrite dist/**/index.html (the build runs this)
//   bun scripts/locale-head.mjs dist --check   fail if a page lacks them (CI)
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const app = resolve(import.meta.dir, '..');
const dist = resolve(app, process.argv[2] ?? 'dist');
const check = process.argv.includes('--check');
const origin = JSON.parse(readFileSync(resolve(app, 'app.json'), 'utf8')).app.origin.replace(/\/$/, '');
const LOCALES = ['es', 'en'];
const DEFAULT = 'es';

const pages = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name.startsWith('.')) continue; // .exact/: install and auth pages
    if (statSync(p).isDirectory()) walk(p);
    else if (name === 'index.html') pages.push(p);
  }
};
walk(dist);

// /es/menu/x ⇄ /en/menu/x, when both were built.
const urlOf = (file) => '/' + relative(dist, file).replace(/(^|\/)index\.html$/, '');
const fileOf = (url) => join(dist, url, 'index.html');
const twin = (url, l) => url.replace(/^\/(es|en)(?=\/|$)/, `/${l}`);

let changed = 0, bad = [];
for (const file of pages) {
  const url = urlOf(file);
  const m = url.match(/^\/(es|en)(\/|$)/);
  if (!m) continue; // `/`, the language choice, keeps the default
  const lang = m[1];
  const alternates = LOCALES.map((l) => [l, twin(url, l)]).filter(([, u]) => existsSync(fileOf(u)));
  let html = readFileSync(file, 'utf8');
  const before = html;
  html = html.replace(/(<html\b[^>]*\blang=")[^"]*(")/, `$1${lang}$2`);
  html = html.replace(/\n?<link rel="alternate" hreflang="[^"]*" href="[^"]*" data-locale-head>/g, '');
  if (alternates.length > 1) {
    const links = [...alternates, ['x-default', twin(url, DEFAULT)]]
      .map(([l, u]) => `<link rel="alternate" hreflang="${l}" href="${origin}${u}" data-locale-head>`).join('\n');
    // Exact omits </head>; the alternates go beside the canonical link it always writes.
    if (!/<link rel="canonical"[^>]*>/.test(html)) throw new Error(`locale-head: ${url} has no canonical link to place alternates by`);
    html = html.replace(/(<link rel="canonical"[^>]*>)/, `$1\n${links}`);
  }
  if (html !== before) {
    if (check) bad.push(url);
    else { writeFileSync(file, html); changed++; }
  }
}
if (check && bad.length) {
  console.error(`locale-head: ${bad.length} page(s) lack their lang or hreflang: ${bad.slice(0, 5).join(', ')}…; build with \`bun run build\``);
  process.exit(1);
}
console.log(check ? `locale-head: ${pages.length} pages checked` : `locale-head: ${changed} of ${pages.length} pages given their lang and alternates`);

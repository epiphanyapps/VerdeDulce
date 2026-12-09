// Stops the footer marquee before first paint for readers who asked for less motion (#77).
// The contract switches the animation off from exactViewport().prefersReducedMotion, but a page built ahead
// (render=build) is made without a reader, so its HTML ships the animation running until the app starts.
// Exact's @media takes width queries only, so this adds the one media query it can't express to each page.
//
//   bun scripts/reduced-motion.mjs dist           rewrite dist/**/index.html (the build runs this)
//   bun scripts/reduced-motion.mjs dist --check   fail if a page with the marquee lacks the rule (CI)
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const dist = resolve(import.meta.dir, '..', process.argv[2] ?? 'dist');
const check = process.argv.includes('--check');
const RULE =
  '<style data-reduced-motion>@media (prefers-reduced-motion: reduce){[data-testid="marquee"] *{animation:none!important}}</style>';

const pages = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name.startsWith('.')) continue;
    if (statSync(p).isDirectory()) walk(p);
    else if (name.endsWith('.html')) pages.push(p);
  }
};
walk(dist);

let changed = 0, withMarquee = 0;
const bad = [];
for (const file of pages) {
  let html = readFileSync(file, 'utf8');
  if (!html.includes('data-testid="marquee"')) continue;
  withMarquee++;
  const before = html;
  html = html.replace(/\n?<style data-reduced-motion>[^<]*<\/style>/g, '');
  // Exact omits </head> (and on some pages <body>); every page opens with its charset, so the rule follows it.
  html = html.replace(/(<meta charset="utf-8">)/, `$1\n${RULE}`);
  if (!html.includes(RULE)) throw new Error(`reduced-motion: nowhere to put the rule in ${relative(dist, file)}`);
  if (html !== before) {
    if (check) bad.push(relative(dist, file));
    else { writeFileSync(file, html); changed++; }
  }
}
if (check && bad.length) {
  console.error(`reduced-motion: ${bad.length} page(s) lack the rule: ${bad.slice(0, 5).join(', ')}…; build with \`bun run build\``);
  process.exit(1);
}
console.log(check ? `reduced-motion: ${withMarquee} pages checked` : `reduced-motion: ${changed} of ${withMarquee} marquee pages given the rule`);

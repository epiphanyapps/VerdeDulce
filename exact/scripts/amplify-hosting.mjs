// The Amplify Hosting rules and headers the Exact site needs, made from the build's own dist/routes.json, so the
// static host answers what `bun exact.mjs serve dist` answers. Written to exact/amplify-hosting.json, which the
// preview app's CDK stack (infra/exact-preview) applies. Committed, so a change to the routes shows in review.
//
//   bun scripts/amplify-hosting.mjs           rewrite amplify-hosting.json from dist/
//   bun scripts/amplify-hosting.mjs --check   fail if amplify-hosting.json is not what dist/ needs (CI)
//
// - A page built ahead (render=build) is dist/<path>/index.html. Amplify answers /<path> with a 301 to /<path>/,
//   and Exact's router treats a trailing slash as not found, so each gets a 200 rewrite to its index.html.
// - A page drawn in the browser (render=client) has no file: the host answers it with shell.html, status 200.
// - A page rendered per request (render=request, render=cached) needs a server; a static host can't serve it, so
//   this refuses it.
// - `/` is the language choice; like the live site's rule (`/` → `/es/`), the host sends readers to /es (302).
// - The live site's URLs end in `/` (Next's trailingSlash), and Exact sends `/x/` to notfound, so each page's old
//   `/x/` is a 301 to `/x`, listed before the rewrites. They keep indexed links and bookmarks working (#76).
// - No catch-all: a path no route matches stays a real 404 (as the live app's amplify.yml explains).
// - /.exact/auth/callback is the web sign-in's return page (docs/contract-for-agents.md, "Web sign-in callback"):
//   no fallback, no store, no referrer. Amplify redirects a file with no extension to a directory, so the build
//   copies it to callback.html (package.json) and a 200 rewrite serves that copy at the callback's own URL.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const app = resolve(import.meta.dir, '..');
const routesFile = resolve(app, 'dist/routes.json');
const outFile = resolve(app, 'amplify-hosting.json');
if (!existsSync(routesFile)) {
  console.error('amplify-hosting: dist/routes.json is missing; run `bun run build` first');
  process.exit(1);
}
const { routes } = JSON.parse(readFileSync(routesFile, 'utf8'));

const served = routes.filter((r) => !r.notfound);
const serverOnly = served.filter((r) => r.render === 'request' || r.render === 'cached');
if (serverOnly.length) {
  console.error(`amplify-hosting: a static host can't render ${serverOnly.map((r) => `${r.name} (${r.render})`).join(', ')}; make it render=build or render=client`);
  process.exit(1);
}

// Exact's `:param` is Amplify's `<param>`.
const amplifyPattern = (pattern) => pattern.replace(/:([A-Za-z0-9_]+)/g, '<$1>');
const CALLBACK = '/.exact/auth/callback';
if (!existsSync(resolve(app, `dist${CALLBACK}.html`))) {
  console.error(`amplify-hosting: dist${CALLBACK}.html is missing; build with \`bun run build\`, which copies it`);
  process.exit(1);
}
const pages = served.filter((r) => r.pattern !== '/');
const customRules = [
  { source: '/', target: '/es', status: '302' },
  ...pages.map((r) => ({ source: `${amplifyPattern(r.pattern)}/`, target: amplifyPattern(r.pattern), status: '301' })),
  { source: CALLBACK, target: `${CALLBACK}.html`, status: '200' },
  ...pages
    .map((r) => {
      const source = amplifyPattern(r.pattern);
      return { source, target: r.render === 'client' ? '/shell.html' : `${source}/index.html`, status: '200' };
    }),
];

const customHeaders = [
  {
    pattern: '/.exact/auth/callback*',
    headers: [
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
    ],
  },
];

const text = JSON.stringify({ customRules, customHeaders }, null, 2) + '\n';
if (process.argv.includes('--check')) {
  const had = existsSync(outFile) ? readFileSync(outFile, 'utf8') : '';
  if (had !== text) {
    console.error('amplify-hosting: amplify-hosting.json is out of date for this build; run `bun scripts/amplify-hosting.mjs` and commit it');
    console.error(text);
    process.exit(1);
  }
  console.log('amplify-hosting: amplify-hosting.json matches the build');
} else {
  writeFileSync(outFile, text);
  console.log(`amplify-hosting: wrote amplify-hosting.json (${customRules.length} rules)`);
}

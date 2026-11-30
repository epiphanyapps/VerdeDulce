// Benchmarks the Next.js build (web/out) against the Exact build (exact/dist) on matched pages.
//
//   node bench/run.mjs [--runs 5] [--form mobile,desktop] [--pages menu,dish-photo] [--label "<why>"]
//
// Fair terms, for both builds alike:
// - each site is served by bench/serve.mjs (brotli/gzip, Amplify-style paths), never a dev server;
// - Lighthouse 12.8.2 (pinned) on Playwright's pinned Chromium, its default throttling per form factor;
// - runs alternate between the sites (A, B, A, B…) so a machine slowing down hits both;
// - the median of N runs is reported, and every run is kept in the result file;
// - each page also records what it carries (bytes by type, requests, DOM size, visible text, images),
//   so a score is read beside how much the page does. `comparable` (bench/pages.json) says whether
//   the two pages are at UI parity; until they are, a result is a baseline, not a verdict.
//
// Build both sites first (bench/pages.json's `build` commands). Results go to bench/results/ and the
// summary is rewritten into bench/RESULTS.md.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, rmSync } from "node:fs";
import { cpus, totalmem, platform, release, tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..");
const LIGHTHOUSE = "lighthouse@12.8.2";
const CHROME =
  process.env.CHROME_PATH ??
  `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}
const runs = Number(arg("runs", "5"));
const forms = arg("form", "mobile,desktop").split(",");
const config = JSON.parse(readFileSync(join(here, "pages.json"), "utf8"));
const only = arg("pages", "");
const pages = config.pages.filter((p) => !only || only.split(",").includes(p.id));
const label = arg("label", "");

const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: "utf8", ...opts }).trim();
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// What a page carries, read from its built HTML: the visible text's length (scripts, styles and tags
// stripped) and how many <img> it has. Lighthouse's own figures come from the run.
function content(dir, path) {
  const file = [join(dir, path, "index.html"), join(dir, `${path.replace(/\/$/, "")}.html`)].find(existsSync);
  if (!file) throw new Error(`${dir} has no page for ${path}`);
  const html = readFileSync(file, "utf8");
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { htmlBytes: Buffer.byteLength(html), textChars: text.length, imgTags: (html.match(/<img\b/gi) ?? []).length };
}

function lighthouse(url, form) {
  const out = join(tmpdir(), `bench-${process.pid}-${Date.now()}.json`);
  const flags = [
    "-y", LIGHTHOUSE, url, "--quiet", "--output=json", `--output-path=${out}`,
    "--only-categories=performance,accessibility,best-practices,seo",
    `--chrome-flags=--headless=new`,
  ];
  if (form === "desktop") flags.push("--preset=desktop");
  else flags.push("--form-factor=mobile");
  execFileSync("npx", flags, { env: { ...process.env, CHROME_PATH: CHROME }, stdio: "ignore" });
  const r = JSON.parse(readFileSync(out, "utf8"));
  rmSync(out);
  const a = r.audits;
  const byType = Object.fromEntries(
    a["resource-summary"].details.items.map((i) => [i.resourceType, { requests: i.requestCount, bytes: i.transferSize }]),
  );
  return {
    performance: Math.round(r.categories.performance.score * 100),
    accessibility: Math.round(r.categories.accessibility.score * 100),
    bestPractices: Math.round(r.categories["best-practices"].score * 100),
    seo: Math.round(r.categories.seo.score * 100),
    fcpMs: Math.round(a["first-contentful-paint"].numericValue),
    lcpMs: Math.round(a["largest-contentful-paint"].numericValue),
    tbtMs: Math.round(a["total-blocking-time"].numericValue),
    cls: Number(a["cumulative-layout-shift"].numericValue.toFixed(3)),
    speedIndexMs: Math.round(a["speed-index"].numericValue),
    domElements: a["dom-size"]?.numericValue ?? null,
    byType,
  };
}

const METRICS = ["performance", "accessibility", "bestPractices", "seo", "fcpMs", "lcpMs", "tbtMs", "cls", "speedIndexMs", "domElements"];
function summarise(list) {
  const m = Object.fromEntries(METRICS.map((k) => [k, median(list.map((r) => r[k] ?? 0))]));
  const types = new Set(list.flatMap((r) => Object.keys(r.byType)));
  m.byType = Object.fromEntries(
    [...types].map((t) => [t, { requests: median(list.map((r) => r.byType[t]?.requests ?? 0)), bytes: median(list.map((r) => r.byType[t]?.bytes ?? 0)) }]),
  );
  return m;
}

// ---- run
for (const [name, site] of Object.entries(config.sites)) {
  if (!existsSync(join(repo, site.dir))) throw new Error(`${name}: ${site.dir} is missing. Build it first: ${site.build}`);
}
// Each server is its own process: Lighthouse runs through a blocking execFileSync here, which would
// stall a server sharing this event loop.
const ports = { next: 3101, exact: 3102 };
const servers = Object.entries(config.sites).map(([name, s]) =>
  spawn(process.execPath, [join(here, "serve.mjs"), join(repo, s.dir), String(ports[name])], { stdio: "ignore" }),
);
for (const port of Object.values(ports)) {
  for (let i = 0; ; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/`);
      break;
    } catch {
      if (i > 50) throw new Error(`the server on ${port} did not start`);
      await new Promise((ok) => setTimeout(ok, 100));
    }
  }
}

const git = (...a) => sh("git", ["-C", repo, ...a]);
const exactLink = join(repo, "exact/.exact/checkout");
const meta = {
  date: new Date().toISOString(),
  label,
  gitCommit: git("rev-parse", "--short", "HEAD"),
  gitDirty: git("status", "--porcelain", "--", "web", "exact", "bench") !== "",
  exactCommit: existsSync(exactLink) ? sh("git", ["-C", exactLink, "rev-parse", "--short", "HEAD"]) : null,
  lighthouse: LIGHTHOUSE,
  chrome: sh(CHROME, ["--version"]),
  machine: `${cpus()[0].model}, ${cpus().length} cores, ${Math.round(totalmem() / 2 ** 30)} GB, ${platform()} ${release()}`,
  node: process.version,
  runs,
  serving: "bench/serve.mjs: brotli q11 / gzip 9, no-cache, Amplify-style paths",
};

const results = [];
try {
  for (const page of pages) {
    for (const form of forms) {
      const raw = { next: [], exact: [] };
      for (let i = 0; i < runs; i++) {
        for (const name of i % 2 ? ["exact", "next"] : ["next", "exact"]) {
          raw[name].push(lighthouse(`http://localhost:${ports[name]}${page.path}`, form));
        }
        process.stdout.write(`\r${page.id} ${form} run ${i + 1}/${runs}   `);
      }
      for (const name of ["next", "exact"]) {
        results.push({
          page: page.id, path: page.path, comparable: page.comparable, missing: page.missing ?? "",
          site: name, form, content: content(join(repo, config.sites[name].dir), page.path),
          median: summarise(raw[name]), runs: raw[name],
        });
      }
      console.log(`\r${page.id} ${form}: next ${summarise(raw.next).performance}, exact ${summarise(raw.exact).performance}        `);
    }
  }
} finally {
  servers.forEach((s) => s.kill());
}

const dir = join(here, "results");
mkdirSync(dir, { recursive: true });
const name = `${meta.date.slice(0, 10)}-${meta.gitCommit}${meta.gitDirty ? "-dirty" : ""}.json`;
writeFileSync(join(dir, name), JSON.stringify({ meta, results }, null, 2) + "\n");
console.log(`wrote bench/results/${name}`);
execFileSync("node", [join(here, "report.mjs")], { stdio: "inherit" });

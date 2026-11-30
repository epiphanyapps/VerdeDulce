// Rewrites bench/RESULTS.md from every file in bench/results/, newest first.
//   node bench/report.mjs
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, "results");
const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort().reverse();

const kb = (b) => (b / 1024).toFixed(0);
const s = (ms) => (ms / 1000).toFixed(2);
const bytes = (m, t) => m.byType[t]?.bytes ?? 0;

let md = `# Benchmarks: Next.js (\`web/\`) vs Exact (\`exact/\`)

Written by \`node bench/report.mjs\` from \`bench/results/\`; don't edit by hand. Run with
\`node bench/run.mjs\` after building both sites (see \`bench/README.md\`).

**Read the "Comparable" column first.** A page is comparable only once the Exact page carries the same UI as
the Next page. Until then a row is a baseline that shows where each build starts, not which is faster.

Medians of each run's Lighthouse figures. JS / Img / Total are transferred bytes (compressed). Text is the
page's visible characters, a rough check that both pages say the same.
`;

for (const f of files) {
  const { meta, results } = JSON.parse(readFileSync(join(dir, f), "utf8"));
  md += `\n## ${meta.date.slice(0, 16).replace("T", " ")} UTC · \`${meta.gitCommit}\`${meta.gitDirty ? " (uncommitted changes)" : ""}${meta.label ? ` · ${meta.label}` : ""}\n\n`;
  md += `Exact \`${meta.exactCommit}\` · ${meta.lighthouse} · ${meta.chrome} · ${meta.runs} runs each · ${meta.machine}\n\n`;
  md += `| Page | Form | Site | Comparable | Perf | FCP s | LCP s | TBT ms | CLS | SI s | JS KB | Img KB | Total KB | Requests | DOM | Text | A11y | SEO |\n`;
  md += `|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
  for (const r of results) {
    const m = r.median;
    const total = Object.entries(m.byType).find(([t]) => t === "total")?.[1] ?? { bytes: 0, requests: 0 };
    md += `| ${r.page} | ${r.form} | ${r.site} | ${r.comparable ? "yes" : "no"} | ${m.performance} | ${s(m.fcpMs)} | ${s(m.lcpMs)} | ${m.tbtMs} | ${m.cls} | ${s(m.speedIndexMs)} | ${kb(bytes(m, "script"))} | ${kb(bytes(m, "image"))} | ${kb(total.bytes)} | ${total.requests} | ${m.domElements ?? "–"} | ${r.content.textChars} | ${m.accessibility} | ${m.seo} |\n`;
  }
  const gaps = [...new Map(results.filter((r) => !r.comparable && r.missing).map((r) => [r.page, r.missing])).entries()];
  if (gaps.length) md += `\nNot at parity: ${gaps.map(([p, why]) => `**${p}**: ${why}`).join("; ")}.\n`;
}

writeFileSync(join(here, "RESULTS.md"), md);
console.log(`wrote bench/RESULTS.md (${files.length} result file${files.length === 1 ? "" : "s"})`);

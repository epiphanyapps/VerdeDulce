# Benchmarks: Next.js (`web/`) vs Exact (`exact/`)

Written by `node bench/report.mjs` from `bench/results/`; don't edit by hand. Run with
`node bench/run.mjs` after building both sites (see `bench/README.md`).

**Read the "Comparable" column first.** A page is comparable only once the Exact page carries the same UI as
the Next page. Until then a row is a baseline that shows where each build starts, not which is faster.

Medians of each run's Lighthouse figures. JS / Img / Total are transferred bytes (compressed). Text is the
page's visible characters, a rough check that both pages say the same.

## 2026-11-30 23:50 UTC · `91a27ba` · baseline: spike #73, UI not at parity

Exact `1d43eaf8` · lighthouse@12.8.2 · Google Chrome for Testing 159.0.8154.6 · 5 runs each · Apple M1 Max, 10 cores, 64 GB, darwin 25.2.0

| Page | Form | Site | Comparable | Perf | FCP s | LCP s | TBT ms | CLS | SI s | JS KB | Img KB | Total KB | Requests | DOM | Text | A11y | SEO |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| menu | mobile | next | no | 97 | 0.75 | 2.57 | 23 | 0 | 0.75 | 119 | 1355 | 1640 | 25 | 319 | 2346 | 100 | 100 |
| menu | mobile | exact | no | 100 | 0.61 | 0.75 | 0 | 0 | 0.61 | 0 | 1355 | 1363 | 4 | 68 | 348 | 100 | 100 |
| menu | desktop | next | no | 100 | 0.20 | 0.55 | 0 | 0 | 0.20 | 288 | 1355 | 1890 | 41 | 319 | 2346 | 100 | 100 |
| menu | desktop | exact | no | 100 | 0.17 | 0.20 | 0 | 0 | 0.17 | 0 | 1355 | 1363 | 4 | 68 | 348 | 100 | 100 |
| dish-photo | mobile | next | no | 95 | 1.35 | 2.87 | 23 | 0 | 1.35 | 119 | 1355 | 1709 | 28 | 168 | 1185 | 100 | 100 |
| dish-photo | mobile | exact | no | 100 | 0.61 | 0.75 | 0 | 0 | 0.61 | 0 | 694 | 701 | 3 | 36 | 265 | 100 | 100 |
| dish-photo | desktop | next | no | 100 | 0.36 | 0.73 | 0 | 0 | 0.36 | 288 | 1355 | 1935 | 41 | 168 | 1185 | 100 | 100 |
| dish-photo | desktop | exact | no | 100 | 0.17 | 0.20 | 0 | 0 | 0.17 | 0 | 694 | 701 | 3 | 36 | 265 | 100 | 100 |
| dish-no-photo | mobile | next | no | 97 | 1.35 | 2.64 | 42 | 0 | 1.35 | 119 | 0 | 353 | 26 | 197 | 1454 | 100 | 100 |
| dish-no-photo | mobile | exact | no | 100 | 0.61 | 0.75 | 20 | 0 | 0.61 | 0 | 0 | 7 | 2 | 37 | 305 | 100 | 100 |
| dish-no-photo | desktop | next | no | 100 | 0.28 | 0.55 | 0 | 0 | 0.28 | 288 | 0 | 588 | 40 | 197 | 1454 | 100 | 100 |
| dish-no-photo | desktop | exact | no | 100 | 0.17 | 0.20 | 0 | 0 | 0.17 | 0 | 0 | 7 | 2 | 37 | 305 | 100 | 100 |

Not at parity: **menu**: Exact spike: no header/footer/brand/fonts, no cart buttons, no nutrition bullets; **dish-photo**: Exact spike: no header/footer/brand/fonts, no add-to-cart, plain nutrition list; **dish-no-photo**: Exact spike: no header/footer/brand/fonts, no add-to-cart, plain nutrition list.

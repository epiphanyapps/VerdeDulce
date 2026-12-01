# bench: Next.js vs Exact, on equal terms

Measures the same pages on both builds and keeps every result in git, so the comparison can be re-run as
the Exact epic (#72) adds UI. Summary: [`RESULTS.md`](RESULTS.md).

```sh
(cd web && pnpm install --frozen-lockfile && pnpm build)   # web/out
(cd exact && bun run build)                                # exact/dist
node bench/run.mjs --label "after #77"                     # 5 runs, mobile + desktop, every page
```

Flags: `--runs N`, `--form mobile|desktop|mobile,desktop`, `--pages menu,dish-photo`, `--label <text>`.
`node bench/report.mjs` rewrites `RESULTS.md` from `results/` without measuring.

## What makes it fair

- **Same serving:** `serve.mjs` serves both builds like Amplify Hosting does: brotli or gzip, a directory's
  `index.html`, `404.html` with a 404. No dev servers, and no CDN on either side.
- **Same tools:** Lighthouse 12.8.2 (pinned), Playwright's pinned Chromium, and Lighthouse's default
  throttling for the form factor.
- **Same conditions:** runs alternate between the sites, so a machine slowing down hits both. The median of
  N runs is reported, and every run is kept in the result file.
- **Same content, or it says so:** each row records bytes by type, requests, DOM size and visible text.
  `pages.json` marks a page `comparable` only once the Exact page carries the same UI as the Next one.
  Until then a row is a **baseline, not a verdict**.

## Known differences that aren't design

- **Fonts.** Exact v1 accepts only TTF/OTF, where Next serves WOFF2, and Exact preloads every declared face on every
  page. `exact/` compensates by declaring only the weights it uses and stripping hinting. On `/es/menu` that's
  about 50 KB brotli of preloaded fonts, against about 82 KB of WOFF2 on the live Next site (measured 2026-12-01).
  If a later page adds a weight, it's added for every page, so check this figure after UI issues.

## When to run it

After each UI issue that changes a measured page, and flip `comparable` in `pages.json` when a page
reaches parity. The head-to-head that decides the cutover is #87's, run once every page is comparable.
Add pages to `pages.json` as they are built (home, cart, FAQ).

Both builds must come from the same commit for a row to mean anything. Each result records the git
commit, whether `web/`, `exact/` or `bench/` had uncommitted changes, and the Exact commit.

# Verde Dulce on Exact: the spike (#73)

A go/no-go spike for moving the site from Next.js (`web/`) to [Expo's Exact](https://github.com/expo/exact).
It covers only the three riskiest parts: the menu built ahead as static pages, sign-in against the existing
Cognito user pool, and a build any static host can serve. Spanish only. The live site is untouched.

## Exact version

Exact has no releases; an app uses a checkout of it by path. This spike is built on
**`expo/exact` main at `1d43eaf83f356f7b655ce5c42931e3a4c1e35781`** (2026-11-30).

Not the Softwear template's pin (`1cbce180d4`, 2026-11-10): at that commit a static build cannot render a
parameterised route's pages (`/es/menu/:slug render=build pages=…`), so every dish page would be an empty
shell. Main gained that on 2026-11-19 (`c4784c4b19`). #74 replaces this machine-local setup with a pinned,
scripted checkout.

## Running it

Needs Bun 1.4.2 and the checkout above, set up once with `bun scripts/exact.mjs setup --platform web`.

```sh
# point exact/.exact/checkout at the checkout (exact.mjs does this on first run)
bun exact.mjs test web                       # the Contract tests
bun run build                                # web-build --out dist, then the spike's callback page
npx http-server dist -a 127.0.0.1 -p 3000    # any static server; port 3000 is what Cognito allows
```

Then open <http://localhost:3000/es/menu/>, and <http://localhost:3000/es/spike-account/> to sign in.

## Files

| File | What it is |
|---|---|
| `app.contract` | Routes, the header and footer (#77), the menu grid, the dish page and the sign-in page |
| `app.ts` | The data module: the menu (from `menu.json`) and `@exact/oauth` against Cognito |
| `menu.json` | A copy of `web/src/content/menu.json` (#79 decides how the two stay one) |
| `assets/menu/` | The two menu photos we have (#56) |
| `tools/spike-callback.sh` | Spike only: serves Exact's sign-in callback page at `/es/login/` (below) |
| `app.test.contract` | 10 tests: the menu, a dish page, the header on a phone and a wide window, the language switch, the footer, the signed-out account page |
| `assets/qr/` | The footer's WhatsApp QR codes, one per language, made by `scripts/qr.mjs` (CI checks them against `messages/`) |
| `scripts/reduced-motion.mjs` | Adds a `prefers-reduced-motion` rule to built pages so the marquee never starts for readers who turned motion off (Exact's `@media` takes widths only) |
| `scripts/build-info.mjs` | Writes `build-info.json` (git-ignored): the build's year for the footer, since a page made at build can't read the clock |

## Sign-in without changing Cognito

On the web, `@exact/oauth` opens Cognito's hosted UI in a popup. The popup returns to a small static page that
hands the URL back to the app; that page works at any path. Cognito already lists
`http://localhost:3000/es/login/` (the live site's login page) as a callback, so the build copies the page
there and the spike needs no change to `amplify/auth/resource.ts`. #83 registers Exact's own callback,
`/.exact/auth/callback`, instead; Cognito answers it with `redirect_mismatch` today.

## Setup, CI and the preview (#74)

- **Pin:** `exact.json` names the `expo/exact` commit. `scripts/setup.sh` installs Bun at Exact's version, fetches
  that commit into `~/.cache/exact-src/`, links `.exact/checkout`, and runs Exact's web setup (Rust builds the tools
  from source until Exact publishes prebuilt sets; rustup must be installed). To upgrade, change the commit and
  run setup again.
- **CI:** `.github/workflows/exact.yml` runs `test web`, the build and `scripts/amplify-hosting.mjs --check` on every
  PR into `epic/exact`. Pushes to `epic/exact` then upload `dist/` to the preview.
- **Preview hosting:** a separate, Git-less Amplify app (`infra/exact-preview`, CDK) that GitHub Actions deploys to.
  We build in Actions, not on Amplify, because Exact's tools are Rust, as Exact's own docs site does. The live
  `VerdeDulce` app and `amplify.yml` stay untouched.
- **Hosting rules:** `scripts/amplify-hosting.mjs` writes `amplify-hosting.json` from `dist/routes.json`. It adds a
  `shell.html` rewrite for each `render=client` route and callback headers, and leaves out any catch-all, so unknown
  paths stay a real 404. The deploy job applies it to Amplify on every push to `epic/exact`.

## Routes and languages (#76)

Every page exists in both languages, at the live site's paths **without the trailing slash**. Exact's router sends
`/x/` to not-found, so each old `/x/` is a 301 to `/x` (`amplify-hosting.json`, generated from the routes). `/` sends
readers to `/es` (302), as the live site's rule does. The language comes from the URL. Strings are the live site's
tables (`scripts/messages.mjs` copies `web/src/messages` and types them in `messages.contract`; CI fails on drift).
A built page gets its `<html lang>` and hreflang alternates from `scripts/locale-head.mjs`. The root view carries
`lang`, so the language stays right after a switch without a page load.

Each row's paths come from `find web/src/app -name page.tsx`; ✓ means the page is built here today.

| Live page (`web/src/app/[locale]/…`) | Live URL | Exact URL | Here | Issue |
|---|---|---|---|---|
| `page.tsx` (home) | `/es/`, `/en/` | `/es`, `/en` | ✓ | content in #78 |
| `menu/page.tsx` | `/es/menu/`, `/en/menu/` | `/es/menu`, `/en/menu` | ✓ | grid in #79 |
| `menu/[slug]/page.tsx` | `/es/menu/<slug>/`, `/en/…` | `/es/menu/<slug>`, `/en/…` | ✓ | #79 |
| `faq/page.tsx` | `/es/faq/`, `/en/faq/` | `/es/faq`, `/en/faq` | | #80 |
| `loyalty/page.tsx` | `/es/loyalty/`, `/en/…` | `/es/loyalty`, `/en/…` | | #84 |
| `gift/page.tsx` | `/es/gift/`, `/en/…` | `/es/gift`, `/en/…` | | **none yet** |
| `cart/page.tsx` | `/es/cart/`, `/en/…` | `/es/cart`, `/en/…` | | #82 |
| `login/page.tsx` | `/es/login/`, `/en/…` | `/es/login`, `/en/…` | | #83 (Cognito callback, CONFIRM) |
| `account/page.tsx` | `/es/account/`, `/en/…` | `/es/account`, `/en/…` | | #84 |
| `settings/page.tsx` | `/es/settings/`, `/en/…` | `/es/settings`, `/en/…` | | #84 |
| `admin/page.tsx` | `/es/admin/`, `/en/…` | `/es/admin`, `/en/…` | | #85 |
| `app/page.tsx` (`/`) | `/` → `/es/` | `/` → `/es` | ✓ | |

Spike and review pages, Spanish only: `/es/spike-account` (goes with #83) and `/es/marca` (the brand sample).

**At cutover (#87):** the live app's `/` → `/es/` rule becomes `/` → `/es`, and `amplify-hosting.json`'s rules
replace the Next ones. `/es/login/` keeps its trailing slash until #83 moves the Cognito callback.

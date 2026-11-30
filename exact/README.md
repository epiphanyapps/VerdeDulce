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
| `app.contract` | Routes, the menu grid, the dish page and the sign-in page |
| `app.ts` | The data module: the menu (from `menu.json`) and `@exact/oauth` against Cognito |
| `menu.json` | A copy of `web/src/content/menu.json` (#79 decides how the two stay one) |
| `assets/menu/` | The two menu photos we have (#56) |
| `tools/spike-callback.sh` | Spike only: serves Exact's sign-in callback page at `/es/login/` (below) |
| `app.test.contract` | 4 tests: the menu, a dish page, navigation, the signed-out account page |

## Sign-in without changing Cognito

On the web, `@exact/oauth` opens Cognito's hosted UI in a popup. The popup returns to a small static page that
hands the URL back to the app; that page works at any path. Cognito already lists
`http://localhost:3000/es/login/` (the live site's login page) as a callback, so the build copies the page
there and the spike needs no change to `amplify/auth/resource.ts`. #83 registers Exact's own callback,
`/.exact/auth/callback`, instead; Cognito answers it with `redirect_mismatch` today.

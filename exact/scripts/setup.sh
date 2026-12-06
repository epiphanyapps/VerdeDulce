#!/usr/bin/env bash
# Sets up the Exact this app is pinned to (exact.json), on a laptop or in CI. Safe to run again.
#
#   exact/scripts/setup.sh
#
# 1. Bun at the version Exact pins, in ~/.bun-<version> (never replacing another Bun).
# 2. A checkout of the pinned commit, fetched alone, in $EXACT_CACHE/exact-<commit> (default ~/.cache/exact-src),
#    linked as exact/.exact/checkout, which exact.mjs uses.
# 3. Exact's web setup: its JS dependencies, Playwright's Chromium, and its tools from Rust. There is no published
#    prebuilt tool set yet, so they build from source: rustup must be installed (setup installs the toolchains the
#    checkout pins). CI caches the build as Exact's own docs workflow does (.github/workflows/exact.yml).
# 4. The app's own dependencies.
#
# EXACT_INSTALL_DEPS=1 also installs Chromium's system libraries (a bare Linux image; needs sudo).
set -euo pipefail

app=$(cd "$(dirname "$0")/.." && pwd)
field() { sed -n "s/.*\"$1\": *\"\([^\"]*\)\".*/\1/p" "$app/exact.json"; }
repo=$(field repository)
commit=$(field commit)
[ -n "$commit" ] || { echo "setup: exact.json names no commit" >&2; exit 1; }

cache=${EXACT_CACHE:-$HOME/.cache/exact-src}
checkout="$cache/exact-$commit"

# --- the checkout
if [ ! -f "$checkout/scripts/exact.mjs" ]; then
  echo "setup: fetching expo/exact $commit"
  rm -rf "$checkout.partial"
  mkdir -p "$checkout.partial"
  git -C "$checkout.partial" init -q
  git -C "$checkout.partial" remote add origin "$repo"
  git -C "$checkout.partial" fetch -q --depth 1 origin "$commit"
  git -C "$checkout.partial" checkout -q FETCH_HEAD
  mv "$checkout.partial" "$checkout"
fi
mkdir -p "$app/.exact"
ln -sfn "$checkout" "$app/.exact/checkout"

# --- Bun, at the version Exact's package.json pins
bun_version=$(sed -n 's/.*"packageManager": *"bun@\([^"]*\)".*/\1/p' "$checkout/package.json")
bun_dir=${EXACT_BUN_DIR:-$HOME/.bun-$bun_version}
if [ "$("$bun_dir/bin/bun" --version 2>/dev/null)" != "$bun_version" ]; then
  echo "setup: installing Bun $bun_version in $bun_dir"
  curl -fsSL https://bun.sh/install | BUN_INSTALL="$bun_dir" bash -s "bun-v$bun_version" >/dev/null
fi
export PATH="$bun_dir/bin:$PATH"

command -v rustup >/dev/null 2>&1 || { echo "setup: rustup is missing: https://rustup.rs" >&2; exit 1; }

# --- Exact's web setup
cd "$app"
if [ "${EXACT_INSTALL_DEPS:-}" = 1 ] && [ "$(uname)" = Linux ]; then
  (cd "$checkout" && bun install --frozen-lockfile >/dev/null)
  sudo "$bun_dir/bin/bun" "$checkout/node_modules/playwright-core/cli.js" install-deps chromium
fi
bun "$checkout/scripts/exact.mjs" setup --platform web

bun install --frozen-lockfile
bun scripts/build-info.mjs
echo "setup: ready. Exact $commit at .exact/checkout, Bun $bun_version"

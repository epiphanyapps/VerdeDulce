#!/bin/sh
# Spike only (#73): Cognito already allows http://localhost:3000/es/login/ as a callback (the live
# site's login page), so serve Exact's static auth callback page there instead of at
# /.exact/auth/callback, which Cognito does not list. #83 registers the real callback instead.
set -e
dist=${1:-dist}
mkdir -p "$dist/es/login"
sed 's#src="./callback.js"#src="/.exact/auth/callback.js"#' "$dist/.exact/auth/callback" > "$dist/es/login/index.html"

# A render=client route has no page of its own: a static host answers it with shell.html (dist/routes.json's rule;
# Amplify needs a rewrite for it, #74). http-server tries `<path>.html`, so the spike's account page is a copy.
cp "$dist/shell.html" "$dist/es/spike-account.html"

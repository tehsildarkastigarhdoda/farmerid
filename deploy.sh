#!/bin/sh
# Daftr client: build here, publish the site to daftr-app.github.io (the new address). This repo keeps the old address, which forwards.
set -e
node build.mjs
D=../daftr-app.github.io
git ls-files -co --exclude-standard | grep -v -E '^(src/|build\.mjs|deploy\.sh|package(-lock)?\.json|\.gitignore|index\.html)' | while read f; do mkdir -p "$D/$(dirname "$f")"; cp "$f" "$D/$f"; done
cp app.html "$D/index.html"
touch "$D/.nojekyll"
echo "published to $D"

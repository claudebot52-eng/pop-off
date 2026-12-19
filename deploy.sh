#!/usr/bin/env bash
# Publish to GitHub Pages (repo: pop-off). Runs the data lint and engine tests first.
set -euo pipefail
cd "$(dirname "$0")"
node tests/lint.js | tail -1
node tests/engine.test.js
gh auth status >/dev/null 2>&1 || { echo "Run: gh auth login"; exit 1; }
v=$(date +%Y%m%d%H%M)
sed -i '' -E "s/\?v=[0-9]+/?v=$v/g" index.html
[ -d .git ] || git init -q -b main
git add -A
git commit -q -m "deploy: $v" || true
if ! git remote get-url origin >/dev/null 2>&1; then
  gh repo view pop-off >/dev/null 2>&1 || gh repo create pop-off --public --source=. --remote=origin
  git remote get-url origin >/dev/null 2>&1 || git remote add origin "$(gh repo view pop-off --json url -q .url).git"
fi
git push -q -u origin main
owner=$(gh api user -q .login)
gh api "repos/$owner/pop-off/pages" >/dev/null 2>&1 || gh api -X POST "repos/$owner/pop-off/pages" -f "source[branch]=main" -f "source[path]=/" >/dev/null
echo "https://$owner.github.io/pop-off/"

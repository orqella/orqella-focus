#!/usr/bin/env bash
set -euo pipefail
work=$(realpath "$1")
version=$(jq -er .version release.json)
test "$version" = "$(jq -er .version shell.json)"
test "$version" = "$(jq -er .version package.json)"
export ORQELLA_SHELL_KIT="$work/kit" ORQELLA_TEST_DAEMON="$work/orqella"
export ORQELLA_CONNECT_SITE="$work/site" ORQELLA_HOME="$work/home"
for src in web/runtime/*.js; do cmp "$src" "$work/kit/${src##*/}"; done
node --test tests/*.test.mjs
sh tests/conformance.sh
bash scripts/verify.sh "shell-v$version" dist candidate
archive="$PWD/dist/orqella-shell-$version.tar.gz"
"$work/orqella" shell verify "$archive" >/dev/null
mkdir "$work/static"
tar -xzf "$archive" -C "$work/static" --no-same-owner
node "$work/kit/conformance/boundaries.mjs" product "$work/static/web"
node --test --test-name-pattern='Connect|pending sign-in' tests/placement.mjs
cat build/{browser,android,ios,desktop}.json > build/runs.jsonl
node "$work/kit/conformance/matrix.mjs" "$work/orqella" "$archive" build/runs.jsonl > build/matrix.json
jq -se '
  (map(.client) | sort) == ["android","browser","desktop","ios"] and
  all(.[]; .status == "passed" and
    (if .client == "browser" then .unassessed == []
     else .unassessed == ["connect-shared-origin"] end))
' build/runs.jsonl >/dev/null
jq -e '.connectEvidenceInArchive and all(.runs[]; .status == "passed")' build/matrix.json >/dev/null
bash scripts/verify.sh "shell-v$version" dist candidate

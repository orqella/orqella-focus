#!/usr/bin/env bash
# Authentication must precede extraction, including the conformance runner.
set -euo pipefail
root=$PWD
work=$(realpath "$1")
daemon=$(jq -er .daemon release.json)
cd "$work/downloads"
binary="orqella-$daemon-linux-x86_64.tar.gz"
key="$root/orqella-update.pub"
[[ $(sed -n '2p' "$key") =~ ^U0[wxyz][A-Za-z0-9+/]{53}$ ]] || { echo "expected a Minisign 2 SLH-DSA key" >&2; exit 1; }
comment=$(minisign -VHQ -p "$key" -m ORQELLA_UPDATE.json -x ORQELLA_UPDATE.json.minisig)
commit=$(jq -er --arg version "$daemon" '
  select(.schema == 2 and .channel == "stable" and .version == $version) | .commit
' ORQELLA_UPDATE.json)
[[ $commit =~ ^[0-9a-f]{40}$ && $comment == "version:$daemon commit:$commit channel:stable" ]]
test "$commit" = "$(jq -er .core_commit "$root/release.json")"
digest=$(jq -er --arg name "$binary" '
  [.archives[] | select(.name == $name)] | select(length == 1) | .[0].sha256
' ORQELLA_UPDATE.json)
[[ $digest =~ ^[0-9a-f]{64}$ ]]
printf '%s  %s\n' "$digest" "$binary" | sha256sum -c -
tar -xOzf "$binary" ./orqella > "$work/orqella"
chmod 700 "$work/orqella"
test "$("$work/orqella" --version)" = "orqella $daemon"

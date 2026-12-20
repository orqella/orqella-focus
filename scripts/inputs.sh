#!/usr/bin/env bash
# Authenticate each download independently before extracting it.
set -euo pipefail
work=$(realpath "$1")
kit=$(jq -er .kit release.json)
daemon=$(jq -er .daemon release.json)
for version in "$kit" "$daemon"; do
  [[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
done
archive="orqella-shell-kit-$kit.tar.gz"
binary="orqella-$daemon-linux-x86_64.tar.gz"
mkdir "$work/downloads"
gh release download "v$daemon" --repo orqella/orqella --dir "$work/downloads" \
  -p "$binary" -p ORQELLA_UPDATE.json -p ORQELLA_UPDATE.json.minisig
bash scripts/verify-inputs.sh "$work"

commit=$(jq -er .kit_commit release.json)
[[ $commit =~ ^[0-9a-f]{40}$ ]]
git init --quiet "$work/core"
git -C "$work/core" fetch --quiet --depth=1 --no-tags https://github.com/orqella/orqella.git "$commit"
git -C "$work/core" checkout --quiet --detach "$commit"
test "$(git -C "$work/core" rev-parse HEAD)" = "$commit"
gh release download "shell-kit-v$kit" --repo orqella/orqella --dir "$work/downloads" \
  -p "$archive" -p "$archive.sha256" -p "$archive.sha256.minisig"
key="$PWD/orqella-update.pub"
digest=$(jq -er .kit_sha256 release.json)
(
  cd "$work/downloads"
  test "$(minisign -VHQ -p "$key" -m "$archive.sha256" -x "$archive.sha256.minisig")" = "Orqella Shell Kit $kit"
  printf '%s  %s\n' "$digest" "$archive" | cmp - "$archive.sha256"
  sha256sum "$archive" | cmp - "$archive.sha256"
)
mkdir "$work/kit"
tar -xzf "$work/downloads/$archive" -C "$work/kit"
cp -R "$work/core/tests/fixtures/connect-v1" "$work/site"
jq -er .connect release.json | cmp - "$work/site/SOURCE"
(cd "$work/site" && sha256sum --strict -c SHA256SUMS)

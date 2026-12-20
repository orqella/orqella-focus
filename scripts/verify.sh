#!/usr/bin/env bash
# Check the release repository's reviewed pins independently of build output.
set -euo pipefail
tag=$1
root=$PWD
version=$(jq -er .version release.json)
kit=$(jq -er .kit release.json)
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && $tag == "shell-v$version" ]]
archive="orqella-shell-$version.tar.gz"
manifest=ORQELLA_SHELL_V2.json
files=("$archive" "$archive.sha256" "$manifest")
case $3 in
  signed) files+=("$manifest.minisig") ;;
  candidate) ;;
  *) exit 2 ;;
esac
cd "$2"
shopt -s dotglob nullglob
actual=(*)
test "${#actual[@]}" = "${#files[@]}"
for file in "${files[@]}"; do
  [[ -f $file && ! -L $file && -s $file ]]
done
printf '%s  %s\n' "$(jq -er .archive_sha256 "$root/release.json")" "$archive" | cmp - "$archive.sha256"
sha256sum "$archive" | cmp - "$archive.sha256"
test "$(sha256sum "$manifest" | cut -d ' ' -f1)" = "$(jq -er .manifest_sha256 "$root/release.json")"
tar -xOzf "$archive" manifest.json | cmp - "$manifest"
jq -e --arg v "$version" --arg kit "$kit" '
  .schema == 2 and .version == $v and .build.kit == $kit and
  .product.id == "io.orqella.focus" and
  (.product.clients | sort) == ["android","browser","connect","desktop","ios"] and
  .connect_report.product_id == .product.id and .connect_report.version == $v and
  .connect_report.tree_sha256 == .tree_sha256 and .connect_report.status == "passed"
' "$manifest" >/dev/null
if [[ $3 == signed || -e $root/focus.pub ]]; then
  # Compare key material, not the untrusted comment or changeable key ID.
  key=$(sed -n '2p' "$root/focus.pub")
  official=$(sed -n '2p' "$root/orqella-update.pub")
  [[ $key =~ ^U0[wxyz][A-Za-z0-9+/]{53}$ && $official =~ ^U0[wxyz][A-Za-z0-9+/]{53}$ ]]
  material() { printf '%s' "$1" | base64 -d | tail -c 32 | sha256sum; }
  test "$(material "$key")" != "$(material "$official")"
  if [[ $3 == signed ]]; then
    test "$(minisign -VHQ -P "$key" -m "$manifest" -x "$manifest.minisig")" = "version:$version"
  fi
fi

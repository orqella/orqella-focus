#!/usr/bin/env bash
# Rehearse with real signatures and a local stand-in for GitHub. Never
# grant this job the signing environment or access to a real release.
set -euo pipefail
unset FOCUS_MINISIGN_KEY_B64 FOCUS_MINISIGN_PASSWORD GH_TOKEN GITHUB_TOKEN
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/bin"
cp -R scripts dist release.json "$tmp/"
cd "$tmp"
git init -q
git add release.json
git -c user.name=Test -c user.email=test@example.invalid commit -qm Fixture
export GITHUB_REPOSITORY=orqella/orqella-focus
GITHUB_REF_NAME="shell-v$(jq -er .version release.json)"
GITHUB_SHA=$(git rev-parse HEAD)
export GITHUB_REF_NAME GITHUB_SHA
export PATH="$tmp/bin:$PATH"
cat > bin/gh <<'MOCK'
#!/usr/bin/env bash
set -euo pipefail
case "$1 $2" in
  "api repos/orqella/orqella-focus/commits/refs/tags/$GITHUB_REF_NAME")
    if [[ -e moved ]]; then echo wrong; else echo "$GITHUB_SHA"; fi ;;
  "release view")
    test -d draft
    echo 42 ;;
  "release create")
    [[ $3 == "$GITHUB_REF_NAME" && " $* " == *" --draft "* && " $* " == *" --verify-tag "* ]]
    mkdir draft
    cp dist/* draft/
    if [[ -e extra ]]; then touch draft/extra; fi ;;
  "api repos/orqella/orqella-focus/releases/42")
    (cd draft && printf '%s\n' *) | jq -Rs --arg tag "$GITHUB_REF_NAME" '
      {id:42,draft:true,prerelease:false,tag_name:$tag,assets:
        (split("\n")[:-1] | to_entries | map({name:.value,id:.key,size:1,state:"uploaded"}))}' ;;
  "release download")
    [[ $3 == "$GITHUB_REF_NAME" && $6 == --dir ]]
    cp draft/* "$7/"
    if [[ -e changed ]]; then echo changed >> "$7/ORQELLA_SHELL_V2.json"; fi
    if [[ -e race ]]; then touch draft/raced; fi
    if [[ -e retag ]]; then touch moved; fi ;;
  "api --method")
    [[ $3 == PATCH && $4 == repos/orqella/orqella-focus/releases/42 && $6 == draft=false ]]
    touch published ;;
  *) exit 2 ;;
esac
MOCK
chmod +x bin/gh
reject() {
  if "$@" > result 2>&1 || [[ -e published ]]; then
    echo "Unexpected acceptance: $*" >&2
    exit 1
  fi
}
minisign -G -W -s official.key -p orqella-update.pub >/dev/null
minisign -G -W -s focus.key -p dedicated.pub >/dev/null
sign() {
  FOCUS_MINISIGN_KEY_B64=$(base64 "$1") bash scripts/sign.sh "$GITHUB_REF_NAME"
}
check() { bash scripts/verify.sh "$GITHUB_REF_NAME" dist signed; }
publish() { bash scripts/publish.sh; }
manifest=dist/ORQELLA_SHELL_V2.json
archive="dist/orqella-shell-${GITHUB_REF_NAME#shell-v}.tar.gz"
reject sign focus.key
cp orqella-update.pub focus.pub
reject sign official.key
test ! -e "$manifest.minisig"
cp dedicated.pub focus.pub
reject sign official.key
rm "$manifest.minisig"
reject check
minisign -S -s focus.key -m "$manifest" -x "$manifest.minisig" -t "version:9.9.9"
reject check
rm "$manifest.minisig"
sign focus.key
check
reject bash scripts/verify.sh shell-v9.9.9 dist signed
cp -R dist clean
for file in "$archive" "$archive.sha256" "$manifest" "$manifest.minisig"; do
  truncate -s 12 "$file"
  reject check
  cp "clean/${file#dist/}" "$file"
done
printf 'changed' >> "$archive"
(cd dist && sha256sum *.tar.gz > "${archive#dist/}.sha256")
reject check
cp clean/* dist/
touch dist/extra
reject check
rm dist/extra
for fault in moved extra changed race retag; do
  touch "$fault"
  reject publish
  rm -rf draft "$fault" moved
done
publish
test -f published
rm published
reject publish
echo "Focus signing, rejected substitutions and simulated draft promotion passed"

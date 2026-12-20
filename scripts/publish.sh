#!/usr/bin/env bash
# Run only from the verified tag, after the protected signing step.
set -euo pipefail
repo=orqella/orqella-focus
test "$GITHUB_REPOSITORY" = "$repo"
tag=$GITHUB_REF_NAME
bash scripts/verify.sh "$tag" dist signed
check_tag() {
  test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
  test "$(gh api "repos/$repo/commits/refs/tags/$tag" --jq .sha)" = "$GITHUB_SHA"
}
check_tag
if gh release view "$tag" --repo "$repo" >/dev/null 2>&1; then
  echo "Refusing to reuse an existing Focus release or draft" >&2
  exit 1
fi
version=${tag#shell-v}
gh release create "$tag" dist/* --repo "$repo" --verify-tag --draft \
  --title "Orqella Focus $version" \
  --notes "Independent module-page shell for Orqella. Source: https://github.com/$repo/tree/$GITHUB_SHA"
id=$(gh release view "$tag" --repo "$repo" --json databaseId,isDraft --jq 'select(.isDraft) | .databaseId')
[[ $id =~ ^[0-9]+$ ]]
endpoint="repos/$repo/releases/$id"
snapshot() {
  gh api "$endpoint" | jq -ce --arg tag "$tag" --arg id "$id" '
    select(.draft == true and .prerelease == false and .tag_name == $tag and (.id|tostring) == $id) |
    select(all(.assets[]; .state == "uploaded")) | [.assets[] | [.name,.id,.size]] | sort'
}
before=$(snapshot)
names=$(cd dist && printf '%s\n' * | jq -R . | jq -sc sort)
test "$(jq -c 'map(.[0])' <<<"$before")" = "$names"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
gh release download "$tag" --repo "$repo" --dir "$tmp"
bash scripts/verify.sh "$tag" "$tmp" signed
for file in dist/*; do cmp "$file" "$tmp/${file#dist/}"; done
check_tag
test "$(snapshot)" = "$before"
gh api --method PATCH "$endpoint" -F draft=false --silent

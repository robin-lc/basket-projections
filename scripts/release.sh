#!/usr/bin/env bash
# Releases a version of the whole project: `scripts/release.sh <patch|minor|major|release>` previews it,
# `--execute` makes it. `release` keeps the version already in the files, for one that was never tagged (the first).
# Sets the same version in engine/ and web/, rewrites CHANGELOG.md with git-cliff (cliff.toml), commits, tags
# v<version> and pushes. Pushing the tag publishes the GitHub release (.github/workflows/release.yml).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

usage() {
	echo "usage: scripts/release.sh <patch|minor|major|release> [--execute]" >&2
	exit 2
}
die() {
	echo "release: $*" >&2
	exit 1
}

level=${1:-}
execute=false
case ${2:-} in
"") ;;
--execute) execute=true ;;
*) usage ;;
esac
[[ $# -le 2 ]] || usage

for tool in git-cliff uv npm; do
	command -v "$tool" >/dev/null || die "$tool is not installed"
done

current=$(uv version --short --project engine)
web=$(node -p 'require("./web/package.json").version')
[[ $current == "$web" ]] || die "engine is at $current and web at $web: align them first"
[[ $current =~ ^([0-9]+)\.([0-9]+)\.([0-9]+)$ ]] || die "unexpected version $current"
major=${BASH_REMATCH[1]} minor=${BASH_REMATCH[2]} patch=${BASH_REMATCH[3]}
case $level in
major) version=$((major + 1)).0.0 ;;
minor) version=$major.$((minor + 1)).0 ;;
patch) version=$major.$minor.$((patch + 1)) ;;
release) version=$current ;;
*) usage ;;
esac
tag=v$version

[[ $(git branch --show-current) == main ]] || die "releases are made from main"
[[ -z $(git status --porcelain) ]] || die "the working tree is not clean"
git fetch --quiet --tags origin main
[[ $(git rev-parse HEAD) == "$(git rev-parse origin/main)" ]] || die "main is not in sync with origin/main"
if git rev-parse --quiet --verify "refs/tags/$tag" >/dev/null; then
	die "$tag already exists"
fi

notes=$(git cliff --unreleased --tag "$tag" --strip header)
[[ $(head -n 1 <<<"$notes") == "## $version "* ]] || die "git-cliff did not produce a section for $tag"
grep -q '^- ' <<<"$notes" || die "nothing to release: no commit since the last version appears in the changelog"

if [[ $execute == false ]]; then
	echo "Preview of $tag (was $current). Run again with --execute to release it."
	echo
	echo "$notes"
	exit 0
fi

if [[ $version != "$current" ]]; then
	uv version --quiet --project engine --no-sync "$version"
	npm version --prefix web --no-git-tag-version "$version" >/dev/null
fi
git cliff --tag "$tag" --output CHANGELOG.md
git add CHANGELOG.md engine/pyproject.toml engine/uv.lock web/package.json web/package-lock.json
git commit --quiet --message "chore(release): $version"
git tag --annotate "$tag" --message "$version"
git push --atomic origin main "$tag"
echo "Released $tag."

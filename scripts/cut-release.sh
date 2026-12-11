#!/usr/bin/env bash
# Cuts a release, one step at a time, from the maintainer's machine with `gh` signed in
# (docs/RELEASING.md). A local script, not a workflow: a pull request opened with a workflow's
# GITHUB_TOKEN does not start the required checks.
set -euo pipefail

usage() {
  cat >&2 <<'USAGE'
usage: scripts/cut-release.sh X.Y.Z prepare
           bump the version and CHANGELOG.md in a pull request into develop (or hotfix/X.Y.Z)
       scripts/cut-release.sh X.Y.Z branch [--main-is-backported] [COMMIT]
           push release/X.Y.Z at COMMIT (default: develop) and open its pull request into main
       scripts/cut-release.sh X.Y.Z tag
           tag vX.Y.Z on the release or hotfix branch, once it is merged into main
USAGE
  exit 2
}

die() {
  printf 'cut-release: %s\n' "$*" >&2
  exit 1
}

release() { "$python" -I -B scripts/release.py "$@"; }

on_origin() { git rev-parse -q --verify "refs/remotes/origin/$1" >/dev/null; }

prepare() {
  local base=develop head start
  ! on_origin "hotfix/$version" || base="hotfix/$version"
  # Named for its base too: a second pull request for a version does not reuse the first's branch.
  head="chore/release-$version-$(git rev-parse --short "origin/$base")"
  start="$(git symbolic-ref -q --short HEAD || git rev-parse HEAD)"

  git switch --quiet --create "$head" --no-track "origin/$base"
  release bump "$version"
  release changelog "$version"
  if [ -z "$(git status --porcelain)" ]; then
    git switch --quiet "$start" 2>/dev/null || git switch --quiet --detach "$start"
    git branch --quiet -D "$head"
    echo "$base already carries $version; no pull request is needed."
    [ "$base" != develop ] || echo "Next: scripts/cut-release.sh $version branch"
    return
  fi
  git add --all
  git commit --quiet -m "chore(release): $version"
  git push --quiet --set-upstream origin "$head"
  gh pr create --base "$base" --head "$head" --title "chore(release): $version" \
    --body "The version and CHANGELOG.md for $version (docs/RELEASING.md)."
  if [ "$base" = develop ]; then
    gh pr merge "$head" --auto --squash
    echo "Next, once it has merged: scripts/cut-release.sh $version branch"
  else
    echo "Next: merge it, then open the pull request from $base into main."
  fi
  git switch --quiet "$start" 2>/dev/null || git switch --quiet --detach "$start"
}

branch() {
  local backported=false commit=origin/develop name="release/$version" tip merged
  for arg in "$@"; do
    case "$arg" in
      --main-is-backported) backported=true ;;
      -*) usage ;;
      *) commit="$arg" ;;
    esac
  done
  commit="$(git rev-parse --verify "$commit^{commit}")" || die "no such commit"
  git merge-base --is-ancestor "$commit" origin/develop || die "$commit is not on develop"
  release verify "$version" "$commit" ||
    die "run 'scripts/cut-release.sh $version prepare', or name the commit to release"
  echo "Releasing $(git log -1 --format='%h %s' "$commit")"

  if on_origin "$name"; then
    # An earlier run pushed it: the branch cannot be moved or deleted.
    git merge-base --is-ancestor "$commit" "origin/$name" &&
      git diff --quiet "$commit" "origin/$name" ||
      die "$name already exists and does not hold that content: name the commit it was cut from,
or release the next version number"
  else
    tip="$commit"
    # What is tagged must be what main holds after the merge.
    if ! merged="$(git merge-tree --write-tree origin/main "$commit")" ||
      [ "$merged" != "$(git rev-parse "$commit^{tree}")" ]; then
      if ! "$backported"; then
        git log --no-merges --format='  %h %s' "$commit..origin/main" >&2
        die "main has changes that merging would keep or conflict with (a hotfix: the commits above).
If develop already has every one of them, run again with --main-is-backported."
      fi
      # Develop's content, with main as a second parent, so main takes it without a conflict.
      tip="$(git commit-tree "$commit^{tree}" -p "$commit" -p origin/main -m "chore(release): $version")"
    fi
    git push --quiet origin "$tip:refs/heads/$name"
  fi

  gh pr create --base main --head "$name" --title "chore(release): $version" \
    --body "Release $version. Merge with a merge commit (docs/RELEASING.md)."
  echo "Next: once its checks pass, 'gh pr merge $name --merge', then:"
  echo "  scripts/cut-release.sh $version tag"
}

tag() {
  local name="release/$version"
  on_origin "$name" || name="hotfix/$version"
  on_origin "$name" || die "there is no release/$version or hotfix/$version on origin"
  git merge-base --is-ancestor "origin/$name" origin/main ||
    die "$name is not merged into main (with a merge commit) yet"
  release verify "$version" "origin/$name" --no-changelog
  git tag -a "v$version" -m "MoreCode $version" "origin/$name"
  git push --quiet origin "refs/tags/v$version" || {
    git tag -d "v$version" >/dev/null
    die "could not push v$version"
  }
  echo "Pushed v$version. CI builds and publishes it: gh run list --workflow package.yml"
}

main() {
  [ "$#" -ge 2 ] || usage
  version="$1"
  local step="$2"
  shift 2
  case "$step" in
    prepare | tag) [ "$#" -eq 0 ] || usage ;;
    branch) ;;
    *) usage ;;
  esac

  cd "$(dirname "$0")/.."
  python=runtime/python/bin/python3
  [ -x "$python" ] || die 'no bundled Python; run scripts/fetch-runtime.sh'
  local number='(0|[1-9][0-9]*)'
  [[ "$version" =~ ^$number\.$number\.$number(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$ ]] ||
    die "'$version' is not a version like 1.2.3 or 1.2.3-rc.1"
  [ -z "$(git status --porcelain)" ] || die 'the working tree is not clean'

  git fetch --quiet --tags --prune origin
  [ -z "$(git tag --list "v$version")" ] || die "v$version is already tagged"

  "$step" "$@"
}

# One line, so a step that switches branches cannot change what bash reads next.
main "$@"; exit

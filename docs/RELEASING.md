# Releasing

The maintainer cuts a release from their own machine, with `gh` signed in and the bundled runtime
fetched (`scripts/fetch-runtime.sh`). A local script and not a workflow, because a pull request
opened with a workflow's `GITHUB_TOKEN` does not start the required checks.

The release commit lands in `develop` first, then goes to `main`. So nothing has to be merged back,
and the tag is on a commit that both branches hold.

```
develop ──● chore(release): X.Y.Z
           \
            release/X.Y.Z ──(tag vX.Y.Z)──► main (merge commit)
```

## Before you cut

Run the app yourself and say go. Use packages built from `develop` (`npm run package --prefix
desktop`, into `desktop/out/`):

- [ ] The ten steps of [the plan's script](plan.md#wave-1-is-done-when-this-passes-it-is-the-end-to-end-test),
      by hand, offline.
- [ ] Learn opens, and a topic's lesson shows its progress.
- [ ] A set picked on Problems lists its problems with their marks, and `morecode sets` shows its
      progress (the app no longer draws a set's progress, since #398).
- [ ] A wiki page opens from a problem.
- [ ] A design problem can be submitted and is Accepted.
- [ ] For 0.2.0, the install block of the notes tells 0.1.x users to install it by hand once, as
      0.1.x has no updater (the template says so; read it on the draft's page after the tag).
- [ ] The README's "Install" section still matches the packages (names, commands, the FUSE fallback).
- [ ] The README's screenshots still look like the app (`npm run screenshots --prefix desktop` takes
      them again).

## The steps

`scripts/cut-release.sh X.Y.Z <step>` refuses a dirty working tree, a version that is not semver
(`1.2.3` or `1.2.3-rc.1`) and a version already tagged. It fetches `origin` itself.

1. **Prepare.** `scripts/cut-release.sh X.Y.Z prepare` sets the version everywhere it is written
   (`Cargo.toml`, `Cargo.lock`, the `desktop` and `ui` `package.json` and lockfiles,
   `docs/api/openapi.json`), records the spec's hash in `ui/src/api/schema.d.ts` as `npm run
   gen:api` does (it needs `node`, not `ui/node_modules`), writes the version's section of
   [`CHANGELOG.md`](../CHANGELOG.md), and opens `chore(release): X.Y.Z` into `develop`, queued to
   merge when its checks pass. When
   `develop` already has all of it, it says so and opens nothing: go on to the next step.

   To reword the notes, edit the section on that pull request's branch before it merges. Running
   `prepare` again regenerates the section.

2. **Branch.** Once that has merged, `scripts/cut-release.sh X.Y.Z branch` pushes `release/X.Y.Z` at
   `origin/develop` and opens its pull request into `main`. It refuses if the changelog section
   misses a `feat`, `fix`, `perf`, `revert` or breaking change that is in that commit: run `prepare`
   again, or name the commit to release (`… branch <commit>`).

   A release branch can be neither moved by a push nor deleted. A fix to it goes in by a pull request
   into `release/X.Y.Z`, and must then be ported to `develop` as a hotfix is.

3. **Merge into `main`**, with a merge commit, once the checks pass (they include the end-to-end
   test on the AppImage and the Docker image): `gh pr merge release/X.Y.Z --merge`.

4. **Tag.** `scripts/cut-release.sh X.Y.Z tag` checks that the branch is in `main`, then pushes
   `vX.Y.Z` on its tip. **A `v*` tag cannot be moved or deleted.**

## What CI does on the tag

[`package.yml`](../.github/workflows/package.yml):

1. builds and tries the AppImage and the .deb, and the Docker image, on x86_64 and aarch64;
2. pushes `ghcr.io/anydagorg/morecode:X.Y.Z` (both architectures), and `latest`;
3. creates the GitHub Release: the two AppImages, the two .debs, `SHA256SUMS` (of those four) and
   the update manifests `latest-linux.yml` (x86_64) and `latest-linux-arm64.yml`, with the version's
   section of `CHANGELOG.md` as its notes, and under it an **Install** block: which file to take,
   its one-line install, the FUSE fallback and a link to the README's
   [Install](../README.md#install). The block is one template, `install_notes` in
   `scripts/release.py`, for every release, release candidate and nightly (a nightly's has no Docker
   line), so the notes cannot drift from the packages' names; the README's section is written by hand,
   and a test of the template fails when the README loses the commands it relies on. The app's updater
   reads the manifests ([updates.md](architecture/updates.md#release-assets-and-manifests)).

A version with a `-` (`1.2.3-rc.1`) goes through the same steps, becomes a GitHub pre-release and
does not move `latest`.

If a job fails for a passing reason, run the whole run again (`gh run rerun <id>`; the images it
hands on are kept for one day only). If the code is at fault, fix it and release the next patch
version.

## Check the release

```sh
gh run watch "$(gh run list --workflow package.yml --branch vX.Y.Z --limit 1 --json databaseId -q '.[0].databaseId')"
gh release view vX.Y.Z                      # seven files, and the notes
dir="$(mktemp -d)"
gh release download vX.Y.Z --dir "$dir"
(cd "$dir" && sha256sum -c SHA256SUMS)
docker pull ghcr.io/anydagorg/morecode:X.Y.Z
docker run --rm -p 127.0.0.1:4400:4400 ghcr.io/anydagorg/morecode:X.Y.Z   # open the address it logs
```

Then run the AppImage from `$dir`. After the first release, check that `docker pull` also works
signed out (`docker logout ghcr.io`); if it is refused, make the package public in its settings on
GitHub.

## Nightly builds

[`nightly-build.yml`](../.github/workflows/nightly-build.yml) builds `develop` at 03:43 UTC when it
has commits that the newest nightly does not, and publishes the packages as a GitHub pre-release for
the app's Nightly channel ([updates.md](architecture/updates.md#nightly-builds)). Nobody cuts it, and
**a nightly is not a release**:

- no section of `CHANGELOG.md`: its notes are the commit subjects since the previous nightly, then
  the same Install block as a release's;
- no Docker image, and neither Docker's `latest` nor GitHub's "latest release" moves;
- its tag has no `v` (`0.2.0-nightly.20261211`, then `.2`, `.3` for more of the same day), so the
  rule that makes `v*` tags immutable does not hold it;
- only the last 7 are kept: older ones are deleted with their tags;
- the version is written into the build's checkout only, never committed.

Its version is the next minor after the highest release tag: after `v0.1.1`, `0.2.0-nightly.…`.

To build one now, if `develop` has changed since the last:

```sh
gh workflow run nightly-build.yml
gh run watch "$(gh run list --workflow nightly-build.yml --event workflow_dispatch --limit 1 --json databaseId -q '.[0].databaseId')"
```

(Give the run a few seconds to appear before the second command.)

If the build fails, nothing is published, and the next night tries again. If only the pruning failed,
the next nightly's run prunes what is left.

## Hotfixes

A hotfix starts from `main`, not from `develop`. For `0.1.1` after `0.1.0`:

1. `git fetch origin && git push origin origin/main:refs/heads/hotfix/0.1.1`
2. Branch from `origin/hotfix/0.1.1`, fix, and open a pull request into `hotfix/0.1.1`. Its title is
   the line in the changelog (`fix(judge): …`).
3. `scripts/cut-release.sh 0.1.1 prepare` opens the version and changelog pull request into
   `hotfix/0.1.1`. Merge it.
4. `gh pr create --base main --head hotfix/0.1.1 --title "chore(release): 0.1.1" --body "Hotfix."`,
   and merge it with a merge commit.
5. `scripts/cut-release.sh 0.1.1 tag`
6. Port it to `develop`, through the merge queue as any change:

   ```sh
   git switch -c fix/port-0.1.1 origin/develop
   git cherry-pick $(git rev-list --reverse --no-merges v0.1.0..origin/hotfix/0.1.1)
   ```

At the next release, `branch` stops and lists the hotfix's commits: `main` has them and `develop` has
its own copies. Check that all of them were ported, then run `… branch --main-is-backported`, which
makes the release branch hold `develop`'s content and merge into `main` without a conflict.

`latest` follows the last release tagged, so a hotfix of an older line moves it back.

"""Tests of scripts/release.py and scripts/cut-release.sh, each in a small repository of its own with
a local `origin` and a stand-in `gh`, so they need no network.

runtime/python/bin/python3 -I -B scripts/test_release.py
"""

import base64
import hashlib
import importlib.util
import json
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# A hook's GIT_DIR would point every command below at the real repository.
ENV = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
ENV |= {"GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1"}
for who in ("AUTHOR", "COMMITTER"):
    ENV |= {f"GIT_{who}_NAME": "Tester", f"GIT_{who}_EMAIL": "tester@example.invalid"}

GH = """#!/bin/sh
printf '%s\\n' "$*" >>"$GH_LOG"
# Keeps the notes: release.py removes the file when `gh` returns.
while [ $# -gt 0 ]; do
  [ "$1" != --notes-file ] || cp "$2" "$GH_LOG.notes"
  shift
done
"""

LOCK = """{{
  "name": "morecode-{name}",
  "version": "{version}",
  "packages": {{
    "": {{
      "name": "morecode-{name}",
      "version": "{version}"
    }},
    "node_modules/left-pad": {{
      "version": "0.1.0"
    }}
  }}
}}
"""


def files(version: str) -> dict[str, str]:
    """The files that hold the version, as little of each as the real one."""
    found = {
        "Cargo.toml": f'[workspace]\n\n[workspace.package]\nedition = "2024"\nversion = "{version}"\n\n'
        '[workspace.dependencies]\nserde = { version = "1" }\n',
        "crates/morecode/Cargo.toml": '[package]\nname = "morecode"\nversion.workspace = true\n',
        "Cargo.lock": f'[[package]]\nname = "morecode"\nversion = "{version}"\n\n'
        '[[package]]\nname = "serde"\nversion = "0.1.0"\n',
        "docs/api/openapi.json": '{\n  "openapi": "3.1.0",\n  "info": {\n    "title": "t",\n'
        f'    "license": {{\n      "name": "MIT"\n    }},\n    "version": "{version}"\n  }}\n}}\n',
    }
    for name in ("desktop", "ui"):
        package = {"name": f"morecode-{name}", "version": version}
        found[f"{name}/package.json"] = json.dumps(package, indent=2) + "\n"
        found[f"{name}/package-lock.json"] = LOCK.format(name=name, version=version)
    return found


class Repository(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.tmp = Path(temporary.name)
        self.repo = self.tmp / "repo"
        self.origin = self.tmp / "origin.git"
        bin_dir = self.tmp / "bin"
        bin_dir.mkdir()
        (bin_dir / "gh").write_text(GH)
        (bin_dir / "gh").chmod(0o755)
        self.gh_log = self.tmp / "gh.log"
        self.env = ENV | {"PATH": f"{bin_dir}:{ENV['PATH']}", "GH_LOG": str(self.gh_log)}

        subprocess.run(["git", "init", "--quiet", "--bare", self.origin], env=self.env, check=True)
        subprocess.run(["git", "init", "--quiet", "-b", "develop", self.repo], env=self.env, check=True)
        self.git("remote", "add", "origin", str(self.origin))
        for path, text in files("0.1.0").items():
            self.write(path, text)
        (self.repo / "scripts").mkdir()
        for name in ("release.py", "cut-release.sh"):
            shutil.copy2(ROOT / "scripts" / name, self.repo / "scripts" / name)
        self.write(".gitignore", "/runtime\n")
        python = self.repo / "runtime/python/bin/python3"
        python.parent.mkdir(parents=True)
        python.symlink_to(sys.executable)
        self.commit("chore: bootstrap")
        self.git("push", "--quiet", "origin", "develop", "develop:main")

    def write(self, path: str, text: str) -> None:
        file = self.repo / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text)

    def read(self, path: str) -> str:
        return (self.repo / path).read_text()

    def git(self, *args: str) -> str:
        done = subprocess.run(
            ["git", "-C", self.repo, *args], env=self.env, capture_output=True, text=True
        )
        self.assertEqual(done.returncode, 0, f"git {args}: {done.stderr}")
        return done.stdout.strip()

    def commit(self, subject: str, body: str = "") -> None:
        self.git("add", "--all")
        message = ["-m", subject] + (["-m", body] if body else [])
        self.git("commit", "--quiet", "--allow-empty", *message)

    def release(self, *args: str, ok: bool = True) -> str:
        done = subprocess.run(
            [sys.executable, "-I", "-B", self.repo / "scripts/release.py", *args],
            env=self.env, capture_output=True, text=True,
        )
        self.assertEqual(done.returncode == 0, ok, f"{args}: {done.stdout}{done.stderr}")
        return done.stdout + done.stderr

    def cut(self, *args: str, ok: bool = True) -> str:
        done = subprocess.run(
            [self.repo / "scripts/cut-release.sh", *args],
            env=self.env, capture_output=True, text=True,
        )
        self.assertEqual(done.returncode == 0, ok, f"{args}: {done.stdout}{done.stderr}")
        return done.stdout + done.stderr

    def gh_calls(self) -> list[str]:
        return self.gh_log.read_text().splitlines() if self.gh_log.exists() else []


class Changelog(Repository):
    def test_groups_by_type_and_scope_and_leaves_out_the_noise(self):
        self.commit("feat(ui): add a screen (#2)")
        self.commit("fix: stop a crash (#3)")
        self.commit("feat(core): add a store (#4)")
        self.commit("perf(core): search faster (#5)")
        for kind in ("chore", "ci", "test", "style", "docs", "refactor", "build"):
            self.commit(f"{kind}: noise (#6)")
        self.commit("Merge branch 'x'")
        self.commit("refactor(api)!: rename a route (#7)")
        self.commit("chore: drop old data (#8)", "BREAKING CHANGE: the store is new")
        self.release("changelog", "0.1.0")
        self.assertEqual(
            self.release("notes", "0.1.0"),
            "### Breaking changes\n\n- drop old data (#8)\n- **api:** rename a route (#7)\n\n"
            "### Features\n\n- **core:** add a store (#4)\n- **ui:** add a screen (#2)\n\n"
            "### Fixes\n\n- stop a crash (#3)\n\n"
            "### Performance\n\n- **core:** search faster (#5)\n",
        )

    def test_starts_after_the_last_release_and_keeps_the_older_sections(self):
        self.commit("feat: first (#1)")
        self.release("changelog", "0.1.0")
        self.commit("chore(release): 0.1.0")
        self.git("tag", "v0.1.0")
        self.commit("feat: second (#2)")
        self.release("changelog", "0.2.0-rc.1")
        self.git("add", "--all")
        self.commit("chore(release): 0.2.0-rc.1")
        self.git("tag", "v0.2.0-rc.1")
        self.commit("fix: third (#3)")

        # A release lists what its candidates did, and takes their place.
        self.release("changelog", "0.2.0")
        notes = self.release("notes", "0.2.0")
        self.assertIn("second", notes)
        self.assertIn("third", notes)
        self.assertNotIn("first", notes)
        changelog = self.read("CHANGELOG.md")
        self.assertNotIn("rc.1", changelog)
        self.assertLess(changelog.index("## 0.2.0"), changelog.index("## 0.1.0"))
        self.assertIn("first", self.release("notes", "0.1.0"))

        self.release("changelog", "0.2.0")
        self.assertEqual(self.read("CHANGELOG.md"), changelog, "a second run changed the file")

    def test_counts_a_release_tag_that_is_not_an_ancestor(self):
        self.commit("feat: first (#1)")
        self.git("switch", "--quiet", "-c", "hotfix/0.1.1")
        self.commit("fix: on the hotfix branch (#2)")
        self.git("tag", "v0.1.1")
        self.git("switch", "--quiet", "develop")
        self.commit("feat: second (#3)")
        self.release("changelog", "0.2.0")
        notes = self.release("notes", "0.2.0")
        self.assertIn("second", notes)
        self.assertNotIn("first", notes)

    def test_a_release_with_nothing_to_tell_still_has_notes(self):
        self.release("changelog", "0.1.0")
        self.assertEqual(self.release("notes", "0.1.0"), "No user-facing changes.\n")

    def test_notes_of_a_version_without_a_section_fail(self):
        self.release("changelog", "0.1.0")
        self.assertIn("no section for 0.2.0", self.release("notes", "0.2.0", ok=False))
        self.release("notes", "0.1", ok=False)


class Versions(Repository):
    def test_bump_sets_every_version_and_nothing_else(self):
        before = {path: self.read(path) for path in files("0.1.0")}
        self.assertEqual(self.release("bump", "0.1.0"), "")
        self.assertEqual(self.git("status", "--porcelain"), "")
        self.release("bump", "1.2.3-rc.1")
        self.assertEqual({path: self.read(path) for path in before}, files("1.2.3-rc.1") | {
            path: before[path] for path in before if path.startswith("crates/")
        })

    def test_verify_wants_the_versions_and_a_complete_changelog(self):
        self.commit("feat: first (#1)")
        self.release("changelog", "0.2.0")
        self.commit("chore(release): 0.2.0")
        self.assertIn("Cargo.toml says 0.1.0", self.release("verify", "0.2.0", ok=False))
        self.release("bump", "0.2.0")
        self.commit("chore: bump")
        self.release("verify", "0.2.0")
        self.commit("fix: late (#2)")
        self.assertIn("lacks '- late (#2)'", self.release("verify", "0.2.0", ok=False))
        self.release("verify", "0.2.0", "--no-changelog")
        self.release("verify", "0.2.0", "HEAD~1")


ENDS = ("x86_64.AppImage", "arm64.AppImage", "amd64.deb", "arm64.deb")
PAIRS = {
    "latest-linux.yml": ("x86_64.AppImage", "amd64.deb"),
    "latest-linux-arm64.yml": ("arm64.AppImage", "arm64.deb"),
}
DATE = re.compile(r'(?m)^releaseDate: "\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z"$')


def stand_ins(directory: Path, version: str, content=lambda end: end.encode()) -> Path:
    directory.mkdir(parents=True, exist_ok=True)
    for end in ENDS:
        (directory / f"MoreCode-{version}-{end}").write_bytes(content(end))
    return directory


def expected_manifest(directory: Path, version: str, ends: tuple[str, str]) -> str:
    """The manifest as docs/architecture/updates.md gives it, its date left out."""
    entries = []
    for end in ends:
        data = (directory / f"MoreCode-{version}-{end}").read_bytes()
        sha512 = base64.b64encode(hashlib.sha512(data).digest()).decode()
        entries.append((f"MoreCode-{version}-{end}", sha512, len(data)))
    listed = "".join(f"  - url: {u}\n    sha512: {h}\n    size: {n}\n" for u, h, n in entries)
    return (
        f"version: {version}\nfiles:\n{listed}"
        f"path: {entries[0][0]}\nsha512: {entries[0][1]}\nreleaseDate: DATE\n"
    )


class Manifests(unittest.TestCase):
    def check(self, directory: Path, version: str) -> None:
        for name, ends in PAIRS.items():
            text, dates = DATE.subn("releaseDate: DATE", (directory / name).read_text())
            self.assertEqual(dates, 1, name)
            self.assertEqual(text, expected_manifest(directory, version, ends), name)

    def test_any_packages_of_any_version_are_listed_with_their_sha512_and_size(self):
        spec = importlib.util.spec_from_file_location("release", ROOT / "scripts/release.py")
        release = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(release)
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        for seed in range(40):
            with self.subTest(seed=seed):
                rng = random.Random(seed)
                version = ".".join(str(rng.randrange(100)) for _ in range(3))
                version += rng.choice(["", "-rc.1", "-nightly.20261211", "-nightly.20261211.2"])
                # Empty files, and ones longer than hashlib reads at a time.
                sizes = [0, 1, rng.randrange(2, 5000), 300_000]
                directory = stand_ins(
                    Path(temporary.name) / str(seed), version, lambda _: rng.randbytes(rng.choice(sizes))
                )
                written = release.write_manifests(version, directory)
                self.assertEqual([path.name for path in written], list(PAIRS))
                self.check(directory, version)


class Manifest(Repository):
    def test_writes_one_manifest_for_each_architecture(self):
        directory = stand_ins(self.tmp / "dist", "0.2.1")
        self.release("manifest", "0.2.1", str(directory))
        Manifests.check(self, directory, "0.2.1")
        self.assertEqual(
            sorted(p.name for p in directory.glob("*.yml")), ["latest-linux-arm64.yml", "latest-linux.yml"]
        )
        self.assertEqual(self.gh_calls(), [])

    def test_refuses_a_missing_or_extra_package_and_writes_nothing(self):
        directory = stand_ins(self.tmp / "dist", "0.2.0")
        args = ("manifest", "0.2.0", str(directory))
        for extra in ("MoreCode-0.1.0-amd64.deb", "MoreCode-0.2.0-rc.1-arm64.AppImage", "other.deb"):
            (directory / extra).write_text("x")
            self.assertIn(f"unexpected {extra}", self.release(*args, ok=False))
            (directory / extra).unlink()
        for end in ENDS:
            package = directory / f"MoreCode-0.2.0-{end}"
            data = package.read_bytes()
            package.unlink()
            self.assertIn(f"missing {package.name}", self.release(*args, ok=False))
            package.write_bytes(data)
        self.release("manifest", "v0.2.0", str(directory), ok=False)
        self.assertEqual(list(directory.glob("*.yml")), [])


class Publish(Repository):
    def packages(self, version: str) -> Path:
        return stand_ins(self.tmp / "dist", version)

    def uploaded(self, call: str, directory: Path) -> list[str]:
        return sorted(Path(arg).name for arg in call.split() if arg.startswith(f"{directory}/"))

    def test_creates_the_release_with_the_packages_checksums_manifests_and_notes(self):
        self.commit("feat: first (#1)")
        self.release("changelog", "0.1.0")
        directory = self.packages("0.1.0")
        self.release("publish", "v0.1.0", str(directory))

        [call] = self.gh_calls()
        self.assertTrue(call.startswith("release create v0.1.0 --verify-tag --title MoreCode 0.1.0"))
        self.assertNotIn("--prerelease", call)
        packages = [f"MoreCode-0.1.0-{end}" for end in ENDS]
        self.assertEqual(self.uploaded(call, directory), sorted([*packages, "SHA256SUMS", *PAIRS]))
        Manifests.check(self, directory, "0.1.0")
        sums = (directory / "SHA256SUMS").read_text().splitlines()
        self.assertEqual(sorted(line.split("  ")[1] for line in sums), sorted(packages))
        for line in sums:
            digest, name = line.split("  ")
            self.assertEqual(digest, hashlib.sha256((directory / name).read_bytes()).hexdigest())
        self.assertEqual(
            Path(f"{self.gh_log}.notes").read_text(), "### Features\n\n- first (#1)\n"
        )

    def test_a_release_candidate_is_a_pre_release_with_manifests(self):
        self.release("bump", "0.2.0-rc.1")
        self.release("changelog", "0.2.0-rc.1")
        directory = self.packages("0.2.0-rc.1")
        self.release("publish", "v0.2.0-rc.1", str(directory))
        [call] = self.gh_calls()
        self.assertIn("--prerelease", call)
        self.assertTrue(set(PAIRS) <= set(self.uploaded(call, directory)))
        Manifests.check(self, directory, "0.2.0-rc.1")

    def test_refuses_a_missing_package_another_version_or_no_notes(self):
        directory = self.packages("0.1.0")
        self.assertIn("checkout of version 0.1.0", self.release("publish", "v0.2.0", str(directory), ok=False))
        self.release("changelog", "0.2.0")
        self.release("publish", "v0.1.0", str(directory), ok=False)  # no section
        self.release("changelog", "0.1.0")
        (directory / "MoreCode-0.1.0-arm64.deb").unlink()
        self.assertIn("missing MoreCode-0.1.0-arm64.deb", self.release("publish", "v0.1.0", str(directory), ok=False))
        self.assertEqual(self.gh_calls(), [])


class CutRelease(Repository):
    def setUp(self):
        super().setUp()
        self.commit("feat: first (#1)")
        self.git("push", "--quiet", "origin", "develop")

    def merge_on_origin(self, head: str, into: str, squash: bool) -> None:
        """What merging `head`'s pull request does."""
        self.git("fetch", "--quiet", "origin")
        self.git("switch", "--quiet", "--detach", f"origin/{into}")
        if squash:
            self.git("merge", "--quiet", "--squash", f"origin/{head}")
            self.git("commit", "--quiet", "-m", self.git("log", "-1", "--format=%s", f"origin/{head}"))
        else:
            self.git("merge", "--quiet", "--no-ff", "-m", f"Merge {head}", f"origin/{head}")
        self.git("push", "--quiet", "origin", f"HEAD:{into}")
        self.git("switch", "--quiet", "develop")
        self.git("fetch", "--quiet", "origin")
        self.git("merge", "--quiet", "--ff-only", "origin/develop")

    def prepare(self, version: str, into: str = "develop") -> None:
        self.cut(version, "prepare")
        [head] = [
            name.removeprefix("origin/")
            for name in self.git("branch", "-r", "--format=%(refname:short)").split()
            if name.startswith(f"origin/chore/release-{version}-")
        ]
        self.merge_on_origin(head, into, squash=True)

    def test_refuses_a_dirty_tree_and_a_bad_version(self):
        for version in ("1.0", "v1.0.0", "01.0.0", "1.0.0+build", "1.0.0 "):
            self.assertIn("is not a version", self.cut(version, "prepare", ok=False))
        self.write("stray", "x")
        self.assertIn("not clean", self.cut("0.1.0", "prepare", ok=False))
        self.assertEqual(self.gh_calls(), [])

    def test_a_release_from_prepare_to_tag(self):
        self.prepare("0.2.0")
        self.assertEqual(self.git("branch", "--show-current"), "develop")
        self.assertIn("--base develop", self.gh_calls()[0])
        self.assertIn("--auto --squash", self.gh_calls()[1])
        self.commit("ci: later")
        self.git("push", "--quiet", "origin", "develop")

        self.cut("0.2.0", "branch")
        self.assertIn("--base main --head release/0.2.0 --title chore(release): 0.2.0", self.gh_calls()[2])
        self.assertEqual(
            self.git("rev-parse", "origin/release/0.2.0"), self.git("rev-parse", "origin/develop")
        )
        self.cut("0.2.0", "branch")  # a second run pushes nothing

        self.assertIn("not merged into main", self.cut("0.2.0", "tag", ok=False))
        self.merge_on_origin("release/0.2.0", "main", squash=False)
        self.cut("0.2.0", "tag")
        tagged = self.git("rev-parse", "v0.2.0^{commit}")
        self.assertEqual(tagged, self.git("rev-parse", "origin/release/0.2.0"))
        self.assertIn("refs/tags/v0.2.0", self.git("ls-remote", "--tags", "origin"))
        self.assertIn("already tagged", self.cut("0.2.0", "tag", ok=False))

    def test_no_pull_request_when_develop_already_carries_the_version(self):
        self.release("changelog", "0.1.0")
        self.commit("ci: the changelog")
        self.git("push", "--quiet", "origin", "develop")
        self.assertIn("no pull request is needed", self.cut("0.1.0", "prepare"))
        self.assertEqual(self.gh_calls(), [])
        self.assertEqual(self.git("branch", "--list", "chore/*"), "")
        self.cut("0.1.0", "branch")

    def test_branch_refuses_a_changelog_that_misses_a_change(self):
        self.prepare("0.2.0")
        released = self.git("rev-parse", "HEAD")
        self.commit("fix: late (#9)")
        self.git("push", "--quiet", "origin", "develop")
        self.assertIn("lacks '- late (#9)'", self.cut("0.2.0", "branch", ok=False))
        self.cut("0.2.0", "branch", released)
        self.assertEqual(self.git("rev-parse", "origin/release/0.2.0"), released)

    def test_a_hotfix_and_the_release_after_it(self):
        self.release("changelog", "0.1.0")
        self.commit("ci: the changelog")
        self.git("push", "--quiet", "origin", "develop")
        self.cut("0.1.0", "branch")
        self.merge_on_origin("release/0.1.0", "main", squash=False)
        self.cut("0.1.0", "tag")

        # The hotfix, from main.
        self.git("push", "--quiet", "origin", "origin/main:refs/heads/hotfix/0.1.1")
        self.git("switch", "--quiet", "--detach", "origin/main")
        self.write("fixed", "yes")
        self.commit("fix: urgent (#5)")
        self.git("push", "--quiet", "origin", "HEAD:hotfix/0.1.1")
        self.git("switch", "--quiet", "develop")
        self.prepare("0.1.1", into="hotfix/0.1.1")
        notes = self.git("show", "origin/hotfix/0.1.1:CHANGELOG.md")
        self.assertIn("urgent", notes.split("## 0.1.0")[0])
        self.merge_on_origin("hotfix/0.1.1", "main", squash=False)
        self.cut("0.1.1", "tag")

        # Ported to develop as one squashed commit, then the next release.
        self.git("switch", "--quiet", "-c", "port")
        self.git("checkout", "origin/hotfix/0.1.1", "--", ".")
        self.commit("fix: urgent (#6)")
        self.git("push", "--quiet", "origin", "port")
        self.git("switch", "--quiet", "develop")
        self.merge_on_origin("port", "develop", squash=True)
        self.commit("feat: next (#7)")
        self.git("push", "--quiet", "origin", "develop")
        self.prepare("0.2.0")
        self.assertIn("main has changes", self.cut("0.2.0", "branch", ok=False))
        self.cut("0.2.0", "branch", "--main-is-backported")
        self.git("fetch", "--quiet", "origin")
        self.assertEqual(self.git("diff", "origin/develop", "origin/release/0.2.0"), "")
        self.merge_on_origin("release/0.2.0", "main", squash=False)
        self.assertEqual(self.git("diff", "origin/main", "origin/release/0.2.0"), "")
        self.cut("0.2.0", "tag")


if __name__ == "__main__":
    unittest.main()

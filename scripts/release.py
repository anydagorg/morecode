"""The release's mechanical work: the versions, CHANGELOG.md, the update manifests and the GitHub
Release; and the nightly builds of develop, which are not releases.
`scripts/cut-release.sh`, package.yml and nightly-build.yml call it; see docs/RELEASING.md.
Standard library only, plus `node` for the hash that the API types record (see `spec_hash`).

python3 -I -B scripts/release.py <command>

  changelog X.Y.Z     write the version's section of CHANGELOG.md from the commits since the last
                      release
  notes X.Y.Z         print that section
  bump X.Y.Z          set the version everywhere it is written, and the spec hash in the API types
  verify X.Y.Z [REF]  fail unless REF (default: HEAD) carries the version everywhere, its API types
                      match its OpenAPI spec, and its changelog section lists every change
                      (--no-changelog: only that it has one)
  manifest X.Y.Z DIR  write the update manifests of the packages in DIR, for electron-updater
  publish vX.Y.Z DIR  checksum the packages in DIR, write their manifests and create the GitHub
                      Release, with `gh`

  nightly version     print the version of a nightly built now (--date YYYYMMDD: on that day)
  nightly changed [REF]
                      print `false` if the newest nightly's tag is at REF (default: HEAD), else
                      `true`
  nightly publish VERSION DIR --target SHA
                      as `publish`, for the nightly of SHA: a GitHub pre-release whose tag has no `v`
  nightly prune       delete all but the newest nightlies and their tags, with `gh`
"""

import argparse
import base64
import datetime
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHANGELOG = "CHANGELOG.md"
API_SPEC = "docs/api/openapi.json"
API_TYPES = "ui/src/api/schema.d.ts"
SPEC_HASH_MODULE = "ui/codegen/spec-hash.mjs"
SPEC_HASH_LINE = r"(?m)^// spec-sha256: (\w+)$"
HEADER = """# Changelog

Generated from the commit subjects by `scripts/release.py` (see `docs/RELEASING.md`).
"""

# What a user of a release can tell apart. The other types are left out unless they break something.
SECTIONS = {"feat": "Features", "fix": "Fixes", "perf": "Performance", "revert": "Reverts"}
BREAKING = "Breaking changes"

# No build metadata: a Docker tag cannot hold a `+`.
NUMBER = r"(?:0|[1-9]\d*)"
SEMVER = re.compile(rf"({NUMBER})\.({NUMBER})\.({NUMBER})(-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?")
SUBJECT = re.compile(r"(?P<type>[a-z]+)(?:\((?P<scope>[^)]*)\))?(?P<bang>!)?: (?P<text>.+)")
# A nightly's version, which is also its tag. Only a tag that matches is ever deleted.
NIGHTLY = re.compile(r"(\d+)\.(\d+)\.(\d+)-nightly\.(\d{8})(?:\.(\d+))?", re.ASCII)
NIGHTLIES_KEPT = 7


class Failed(Exception):
    pass


def semver(version: str) -> re.Match:
    match = SEMVER.fullmatch(version)
    if not match:
        raise Failed(f"{version!r} is not a version like 1.2.3 or 1.2.3-rc.1")
    return match


def core(match: re.Match) -> tuple[int, int, int]:
    return int(match[1]), int(match[2]), int(match[3])


def git(*args: str) -> str:
    done = subprocess.run(["git", "-C", str(ROOT), *args], capture_output=True, text=True)
    if done.returncode != 0:
        raise Failed(f"git {' '.join(args)}: {done.stderr.strip()}")
    return done.stdout


def read(path: str, ref: str | None = None) -> str:
    if ref:
        return git("show", f"{ref}:{path}")
    return (ROOT / path).read_text(encoding="utf-8")


def releases() -> list[tuple[tuple[int, int, int], str]]:
    """Each release's version numbers and tag. Pre-releases and nightlies are not releases."""
    found = []
    for tag in git("tag", "--list", "v*").split():
        match = SEMVER.fullmatch(tag[1:])
        if match and not match[4]:
            found.append((core(match), tag))
    return found


# The changelog


def previous_release(version: str) -> str | None:
    """The tag of the newest release below `version`. Pre-releases do not count, so a release lists
    everything since the last one, whatever its release candidates did. The tag need not be an
    ancestor: a hotfix's is not one of develop's."""
    below = core(semver(version))
    older = [release for release in releases() if release[0] < below]
    return max(older)[1] if older else None


def entries(version: str, ref: str) -> dict[str, list[str]]:
    """The version's lines by section, in the order of the sections, then by scope, then by age."""
    previous = previous_release(version)
    span = f"{previous}..{ref}" if previous else ref
    fields = git("log", "--no-merges", "--reverse", "-z", "--format=%s%x00%b", span, "--").split("\0")
    found: dict[str, list[tuple[str, str]]] = {title: [] for title in [BREAKING, *SECTIONS.values()]}
    for subject, body in zip(fields[::2], fields[1::2]):
        match = SUBJECT.fullmatch(subject.strip())
        if not match:
            continue
        breaking = match["bang"] or re.search(r"(?m)^BREAKING[ -]CHANGE: ", body)
        title = BREAKING if breaking else SECTIONS.get(match["type"])
        if not title:
            continue
        scope = match["scope"] or ""
        prefix = f"**{scope}:** " if scope else ""
        found[title].append((scope, f"- {prefix}{match['text']}"))
    return {
        title: [line for _, line in sorted(lines, key=lambda pair: pair[0])]
        for title, lines in found.items()
        if lines
    }


def render(found: dict[str, list[str]]) -> str:
    if not found:
        return "No user-facing changes."
    return "\n\n".join(f"### {title}\n\n" + "\n".join(lines) for title, lines in found.items())


def split(changelog: str) -> tuple[str, list[tuple[str, str]]]:
    """The text above the first version, and each version with its section's body."""
    parts = re.split(r"(?m)^## (.+)\n", changelog)
    return parts[0], [(name.strip(), body.strip()) for name, body in zip(parts[1::2], parts[2::2])]


def section(changelog: str, version: str) -> str:
    for name, body in split(changelog)[1]:
        if name == version and body:
            return body
    raise Failed(f"{CHANGELOG} has no section for {version}")


def write_changelog(version: str) -> None:
    final = not semver(version)[4]
    path = ROOT / CHANGELOG
    header, sections = split(path.read_text(encoding="utf-8") if path.exists() else HEADER)
    new = (version, render(entries(version, "HEAD")))
    # A release replaces its own release candidates: it lists all they did.

    def replaced(name: str) -> bool:
        return name == version or (final and name.startswith(f"{version}-"))

    at = next((i for i, (name, _) in enumerate(sections) if replaced(name)), 0)
    sections = [pair for pair in sections if not replaced(pair[0])]
    sections.insert(min(at, len(sections)), new)
    text = "".join(f"\n## {name}\n\n{body}\n" for name, body in sections)
    path.write_text(f"{header.strip()}\n{text}", encoding="utf-8")


# The versions


def version_places() -> list[tuple[str, str]]:
    """Each file and pattern that holds the version; the pattern's group is the version."""
    places = [("Cargo.toml", r'(?m)^\[workspace\.package\]\n(?:(?!\[).*\n)*?version = "([^"]+)"')]
    for manifest in sorted(ROOT.glob("crates/*/Cargo.toml")):
        name = tomllib.loads(manifest.read_text(encoding="utf-8"))["package"]["name"]
        places.append(("Cargo.lock", rf'(?m)^name = "{re.escape(name)}"\nversion = "([^"]+)"'))
    for package in ("desktop", "ui"):
        top = r'(?m)^  "version": "([^"]+)"'
        root = r'(?m)^    "": \{\n      "name": "[^"]+",\n      "version": "([^"]+)"'
        places.append((f"{package}/package.json", top))
        places.append((f"{package}/package-lock.json", top))
        places.append((f"{package}/package-lock.json", root))
    places.append(("docs/api/openapi.json", r'(?m)^  "info": \{\n(?:    .*\n)*?    "version": "([^"]+)"'))
    return places


def find_version(text: str, path: str, pattern: str) -> re.Match:
    matches = list(re.finditer(pattern, text))
    if len(matches) != 1:
        raise Failed(f"{path}: expected one version, found {len(matches)} ({pattern})")
    return matches[0]


def spec_hash(spec: str) -> str:
    """The hash that `npm run gen:api` records in the API types, from the same function (ui's
    codegen/spec-hash.mjs). Not a port: JSON.stringify puts integer-like keys, such as response codes,
    first, so a Python rewrite would hash differently."""
    script = (
        'const { readFileSync } = await import("node:fs");\n'
        "const { specHash } = await import(process.argv[1]);\n"
        'process.stdout.write(specHash(readFileSync(0, "utf8")));\n'
    )
    try:
        done = subprocess.run(
            ["node", "--input-type=module", "-e", script, (ROOT / SPEC_HASH_MODULE).as_uri()],
            input=spec, capture_output=True, text=True, encoding="utf-8",
        )
    except OSError as error:
        raise Failed(f"node is needed to hash {API_SPEC} for {API_TYPES}: {error}") from error
    if done.returncode != 0:
        raise Failed(f"node could not hash {API_SPEC}: {done.stderr.strip()}")
    return done.stdout.strip()


def bump(version: str) -> None:
    semver(version)
    texts: dict[str, str] = {}
    # Every file is read and matched before any is written, so a failure changes nothing.
    for path, pattern in version_places():
        text = texts.get(path) or read(path)
        match = find_version(text, path, pattern)
        texts[path] = text[: match.start(1)] + version + text[match.end(1) :]
    # The API types record the hash of the spec, which the bump has just changed.
    types = read(API_TYPES)
    match = find_version(types, API_TYPES, SPEC_HASH_LINE)
    texts[API_TYPES] = types[: match.start(1)] + spec_hash(texts[API_SPEC]) + types[match.end(1) :]
    for path, text in texts.items():
        if text != read(path):
            (ROOT / path).write_text(text, encoding="utf-8")
            print(f"{path}: {version}" if path != API_TYPES else f"{path}: spec-sha256 updated")


def verify(version: str, ref: str, complete: bool) -> None:
    semver(version)
    problems = []
    for path, pattern in version_places():
        found = find_version(read(path, ref), path, pattern)[1]
        if found != version:
            problems.append(f"{path} says {found}")
    recorded = find_version(read(API_TYPES, ref), API_TYPES, SPEC_HASH_LINE)[1]
    if recorded != spec_hash(read(API_SPEC, ref)):
        problems.append(f"{API_TYPES} is not generated from {API_SPEC} (npm run gen:api)")
    written = section(read(CHANGELOG, ref), version).splitlines()
    if complete:
        for lines in entries(version, ref).values():
            problems += [f"{CHANGELOG} lacks '{line}'" for line in lines if line not in written]
    if problems:
        raise Failed(f"{ref} is not ready to be {version}:\n  " + "\n  ".join(dict.fromkeys(problems)))


# The packages and their update manifests (docs/architecture/updates.md, "Release assets and
# manifests"). The manifests are not electron-builder's: package.mjs runs it once for each package,
# so its second run overwrites the first one's.

# The AppImage and the .deb that each manifest lists, by how their names end.
MANIFESTS = {
    "latest-linux.yml": ("x86_64.AppImage", "amd64.deb"),
    "latest-linux-arm64.yml": ("arm64.AppImage", "arm64.deb"),
}


def packages(version: str, directory: Path) -> list[Path]:
    """The version's four packages in `directory`, which must hold no other."""
    wanted = {f"MoreCode-{version}-{end}" for ends in MANIFESTS.values() for end in ends}
    found = {path.name for kind in ("AppImage", "deb") for path in directory.glob(f"*.{kind}")}
    problems = [f"missing {name}" for name in sorted(wanted - found)]
    problems += [f"unexpected {name}" for name in sorted(found - wanted)]
    if problems:
        raise Failed(f"not the packages of {version} in {directory}: {', '.join(problems)}")
    return [directory / name for name in sorted(wanted)]


def digest(path: Path, algorithm: str) -> bytes:
    with path.open("rb") as file:
        return hashlib.file_digest(file, algorithm).digest()


def write_manifests(version: str, directory: Path) -> list[Path]:
    semver(version)
    packages(version, directory)
    now = datetime.datetime.now(datetime.UTC).isoformat(timespec="milliseconds")
    written = []
    for manifest, ends in MANIFESTS.items():
        files = []
        for end in ends:
            package = directory / f"MoreCode-{version}-{end}"
            sha512 = base64.b64encode(digest(package, "sha512")).decode("ascii")
            files.append((package.name, sha512, package.stat().st_size))
        # `path` and the top `sha512` are the AppImage's. No value needs YAML quotes but the date,
        # which would otherwise be read as a date and not as a string.
        name, sha512, _ = files[0]
        text = f"version: {version}\nfiles:\n"
        text += "".join(f"  - url: {u}\n    sha512: {h}\n    size: {n}\n" for u, h, n in files)
        text += f'path: {name}\nsha512: {sha512}\nreleaseDate: "{now.replace("+00:00", "Z")}"\n'
        (directory / manifest).write_text(text, encoding="utf-8")
        written.append(directory / manifest)
    return written


# The GitHub Release

INSTALL_GUIDE = "https://github.com/anydagorg/morecode#install"
IMAGE = "ghcr.io/anydagorg/morecode"


def install_notes(version: str) -> str:
    """The "Install" block under the notes of every GitHub Release, nightlies included: which file to
    take, the one line that installs it, and the README's "Install" section. The one template that
    all of them come from, so they do not drift apart. The file names are `packages`'."""
    appimage, deb, arm_appimage, arm_deb = (
        f"MoreCode-{version}-{end}" for ends in MANIFESTS.values() for end in ends
    )
    # A nightly has no Docker image, as RELEASING.md says.
    docker = "" if NIGHTLY.fullmatch(version) else f"""
**macOS and Windows**, with [Docker Desktop](https://www.docker.com/products/docker-desktop/), and
any Linux in a browser with no desktop app:

```sh
docker run -d --name morecode -p 127.0.0.1:4400:4400 -v morecode:/data {IMAGE}:{version}
```

then open the last address that `docker logs morecode` prints, token included.
"""
    return f"""## Install

**Ubuntu, Debian and other systems with `apt`** (the one to take on Ubuntu 24.04 and later): download
`{deb}` (`{arm_deb}` on arm64) and run

```sh
sudo apt install ./{deb}
```

**Any other Linux:** download `{appimage}` (`{arm_appimage}` on arm64) and run

```sh
chmod +x {appimage} && ./{appimage}
```

If it says `Cannot mount AppImage`, install `fuse3`, or run it with `--appimage-extract-and-run`.
The `morecode` command from an AppImage, and the command without FUSE, are in the guide below.
{docker}
`SHA256SUMS` checks the downloads: `sha256sum -c SHA256SUMS --ignore-missing`. MoreCode 0.1.x has no
updater: install this version by hand once, and from then on the app updates itself.

[Install guide: the `morecode` command, no FUSE and updates]({INSTALL_GUIDE})
"""


def create_release(version: str, directory: Path, notes: str, command: list[str]) -> None:
    """Checksums the version's packages in `directory`, writes their manifests, and runs `command`,
    a `gh release create` still without its notes and files. The notes are `notes`, then the
    install block."""
    assets = packages(version, directory)
    sums = directory / "SHA256SUMS"
    lines = [f"{digest(asset, 'sha256').hex()}  {asset.name}\n" for asset in assets]
    sums.write_text("".join(lines), encoding="utf-8")
    manifests = write_manifests(version, directory)

    with tempfile.TemporaryDirectory() as temporary:
        file = Path(temporary) / "notes.md"
        file.write_text(f"{notes}\n{install_notes(version)}", encoding="utf-8")
        command = [*command, "--notes-file", str(file)]
        command += [str(asset) for asset in [*assets, sums, *manifests]]
        gh(command)


def gh(command: list[str]) -> str:
    done = subprocess.run(["gh", *command], stdout=subprocess.PIPE, text=True)
    if done.returncode != 0:
        raise Failed(f"gh {' '.join(command[:3])} failed")
    return done.stdout


def publish(tag: str, directory: Path) -> None:
    if not tag.startswith("v"):
        raise Failed(f"{tag!r} is not a version tag")
    version = tag[1:]
    prerelease = bool(semver(version)[4])
    path, pattern = version_places()[0]
    built = find_version(read(path), path, pattern)[1]
    if built != version:
        raise Failed(f"tag {tag} is on a checkout of version {built}")

    notes = section(read(CHANGELOG), version) + "\n"
    command = ["release", "create", tag, "--verify-tag", "--title", f"MoreCode {version}"]
    if prerelease:
        command.append("--prerelease")
    create_release(version, directory, notes, command)


# The nightly builds (docs/architecture/updates.md, "Nightly builds")


def nightly_order(tag: str) -> tuple[int, ...] | None:
    """The key that sorts nightlies by version, or None for a tag that is not a nightly's."""
    match = NIGHTLY.fullmatch(tag)
    # The day's first build has no number: it is below the second, `.2`.
    return tuple(int(part or 1) for part in match.groups()) if match else None


def newest_first(tags: list[str]) -> list[str]:
    """The nightlies among `tags`, the newest version first."""
    return sorted(filter(nightly_order, tags), key=nightly_order, reverse=True)


def nightly_version(date: str | None) -> str:
    """The next minor version after the last release, so a nightly is above every release and below
    the one it leads to."""
    if date is None:
        date = datetime.datetime.now(datetime.UTC).strftime("%Y%m%d")
    try:
        valid = datetime.datetime.strptime(date, "%Y%m%d").strftime("%Y%m%d") == date
    except ValueError:
        valid = False
    if not valid:
        raise Failed(f"{date!r} is not a date like 20261211")
    released = releases()
    if not released:
        raise Failed("there is no release tag (vX.Y.Z) to put a nightly above: are the tags fetched?")
    major, minor, _ = max(released)[0]
    version = f"{major}.{minor + 1}.0-nightly.{date}"
    day = nightly_order(version)[:4]
    orders = map(nightly_order, git("tag", "--list").split())
    built = [order[4] for order in orders if order and order[:4] == day]
    return f"{version}.{max(built) + 1}" if built else version


def commit_of(ref: str) -> str:
    return git("rev-parse", "--verify", f"{ref}^{{commit}}").strip()


def nightly_changed(ref: str) -> bool:
    """Whether `ref` is another commit than the newest nightly's."""
    built = newest_first(git("tag", "--list").split())
    return not built or commit_of(f"refs/tags/{built[0]}") != commit_of(ref)


def nightly_notes(version: str, sha: str) -> str:
    """The commits since the previous nightly; for the first one, since the last release."""
    built = newest_first(git("tag", "--list").split())
    previous = f"refs/tags/{built[0]}" if built else previous_release(version)
    span = f"{previous}..{sha}" if previous else sha
    subjects = git("log", "--no-merges", "--format=%s", span, "--").splitlines()
    notes = f"A build of `develop` at `{sha}`. Not a release.\n"
    return notes + ("\n" + "".join(f"- {subject}\n" for subject in subjects) if subjects else "")


def publish_nightly(version: str, directory: Path, target: str) -> None:
    if not NIGHTLY.fullmatch(version):
        raise Failed(f"{version!r} is not a nightly's version, like 0.2.0-nightly.20261211")
    # `gh` would put the release on the tag as it is, whatever --target says.
    if git("tag", "--list", version):
        raise Failed(f"{version} is already tagged")
    sha = commit_of(target)
    command = ["release", "create", version, "--prerelease", "--latest=false", "--target", sha]
    command += ["--title", f"MoreCode {version} (nightly)"]
    create_release(version, directory, nightly_notes(version, sha), command)


def prune_nightlies() -> None:
    listed = json.loads(gh(["release", "list", "--limit", "1000", "--json", "tagName,isDraft"]))
    published = [release["tagName"] for release in listed if not release["isDraft"]]
    for tag in newest_first(published)[NIGHTLIES_KEPT:]:
        gh(["release", "delete", tag, "--cleanup-tag", "--yes"])
        print(f"deleted {tag}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("changelog", "notes", "bump"):
        commands.add_parser(name).add_argument("version")
    checking = commands.add_parser("verify")
    checking.add_argument("version")
    checking.add_argument("ref", nargs="?", default="HEAD")
    checking.add_argument("--no-changelog", action="store_true")
    manifesting = commands.add_parser("manifest")
    manifesting.add_argument("version")
    manifesting.add_argument("directory", type=Path)
    publishing = commands.add_parser("publish")
    publishing.add_argument("tag")
    publishing.add_argument("directory", type=Path)
    nightly = commands.add_parser("nightly").add_subparsers(dest="step", required=True)
    nightly.add_parser("version").add_argument("--date")
    nightly.add_parser("changed").add_argument("ref", nargs="?", default="HEAD")
    nightly_publishing = nightly.add_parser("publish")
    nightly_publishing.add_argument("version")
    nightly_publishing.add_argument("directory", type=Path)
    nightly_publishing.add_argument("--target", required=True)
    nightly.add_parser("prune")
    args = parser.parse_args()
    try:
        if args.command == "changelog":
            write_changelog(args.version)
        elif args.command == "notes":
            semver(args.version)
            print(section(read(CHANGELOG), args.version))
        elif args.command == "bump":
            bump(args.version)
        elif args.command == "verify":
            verify(args.version, args.ref, complete=not args.no_changelog)
        elif args.command == "manifest":
            write_manifests(args.version, args.directory)
        elif args.command == "publish":
            publish(args.tag, args.directory)
        elif args.step == "version":
            print(nightly_version(args.date))
        elif args.step == "changed":
            print("true" if nightly_changed(args.ref) else "false")
        elif args.step == "publish":
            publish_nightly(args.version, args.directory, args.target)
        else:
            prune_nightlies()
    except Failed as error:
        sys.exit(f"release: {error}")


if __name__ == "__main__":
    main()

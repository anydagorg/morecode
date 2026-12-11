"""The release's mechanical work: the versions, CHANGELOG.md, the update manifests and the GitHub
Release.
`scripts/cut-release.sh` and package.yml's `release` job call it; see docs/RELEASING.md.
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
"""

import argparse
import base64
import datetime
import hashlib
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


# The changelog


def previous_release(version: str) -> str | None:
    """The tag of the newest release below `version`. Pre-releases do not count, so a release lists
    everything since the last one, whatever its release candidates did. The tag need not be an
    ancestor: a hotfix's is not one of develop's."""
    below = core(semver(version))
    older = []
    for tag in git("tag", "--list", "v*").split():
        match = SEMVER.fullmatch(tag[1:])
        if match and not match[4] and core(match) < below:
            older.append((core(match), tag))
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


def publish(tag: str, directory: Path) -> None:
    if not tag.startswith("v"):
        raise Failed(f"{tag!r} is not a version tag")
    version = tag[1:]
    prerelease = bool(semver(version)[4])
    path, pattern = version_places()[0]
    built = find_version(read(path), path, pattern)[1]
    if built != version:
        raise Failed(f"tag {tag} is on a checkout of version {built}")

    assets = packages(version, directory)
    sums = directory / "SHA256SUMS"
    lines = [f"{digest(asset, 'sha256').hex()}  {asset.name}\n" for asset in assets]
    sums.write_text("".join(lines), encoding="utf-8")
    manifests = write_manifests(version, directory)

    with tempfile.TemporaryDirectory() as temporary:
        notes = Path(temporary) / "notes.md"
        notes.write_text(section(read(CHANGELOG), version) + "\n", encoding="utf-8")
        command = ["gh", "release", "create", tag, "--verify-tag", "--title", f"MoreCode {version}"]
        command += ["--notes-file", str(notes)]
        if prerelease:
            command.append("--prerelease")
        command += [str(asset) for asset in [*assets, sums, *manifests]]
        if subprocess.run(command).returncode != 0:
            raise Failed("gh release create failed")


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
        else:
            publish(args.tag, args.directory)
    except Failed as error:
        sys.exit(f"release: {error}")


if __name__ == "__main__":
    main()

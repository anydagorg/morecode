"""Records the visuals of a pack's wiki from their sources.

    runtime/python/bin/python3 -I -B scripts/content/build_visuals.py <pack> [name…]
    runtime/python/bin/python3 -I -B scripts/content/build_visuals.py --check

`content/<pack>/wiki/<name>.py` runs the algorithm it explains (see visuals.py) and becomes
`wiki/visuals/<name>.json` of the pack, plain data that a page shows with
`![what it shows](visuals/<name>.json)`. `--check`, part of scripts/checks.sh, writes nothing and
fails when a file is not what its source gives now, or has no source.

Whether the data is right is for `pack::validate` to say (`morecode pack check <dir>`).
"""

import argparse
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import common
import visuals

# The fixture pack of the tests and the development pack, which are not under packs/.
FIXTURES = {
    "example": common.ROOT / "crates/morecode-judge/tests/fixtures/example",
    "system-design": common.ROOT / "testdata/dev-packs/system-design",
}


def pack_dir(pack: str) -> Path:
    return FIXTURES.get(pack, common.ROOT / "packs" / pack)


def sources(pack: str) -> Path:
    return common.RECIPES / pack / "wiki"


def written(visual: dict) -> str:
    """One step or column to a line, so a change shows where it is."""
    parts = []
    for name, value in visual.items():
        if isinstance(value, list):
            items = ",\n".join(f"    {json.dumps(item, ensure_ascii=False)}" for item in value)
            parts.append(f'  "{name}": [\n{items}\n  ]')
        else:
            parts.append(f'  "{name}": {json.dumps(value, ensure_ascii=False)}')
    return "{\n" + ",\n".join(parts) + "\n}\n"


def build(pack: str, name: str) -> str:
    path = sources(pack) / f"{name}.py"
    try:
        return written(visuals.record(path.read_text(encoding="utf-8"), str(path)))
    except Exception as error:
        # Anything the source itself raises too: the author wants its name and the reason.
        raise visuals.VisualError(f"{pack}/{name}: {type(error).__name__}: {error}") from error


def stale(pack: str) -> list[str]:
    """What differs between the pack's visuals and their sources."""
    target = pack_dir(pack) / "wiki/visuals"
    names = {path.stem for path in sources(pack).glob("*.py")}
    found = [
        f"{path.relative_to(common.ROOT)}: has no source in {sources(pack).relative_to(common.ROOT)}"
        for path in sorted(target.glob("*.json"))
        if path.stem not in names
    ]
    for name in sorted(names):
        path = target / f"{name}.json"
        try:
            data = build(pack, name)
        except visuals.VisualError as error:
            found.append(str(error))
            continue
        if not path.is_file() or path.read_text(encoding="utf-8") != data:
            found.append(
                f"{path.relative_to(common.ROOT)}: is not what its source gives; run "
                f"build_visuals.py {pack} {name}"
            )
    return found


def packs() -> list[str]:
    """Every pack that has visuals, or sources of them."""
    bundled = {path.parent.parent.name for path in (common.ROOT / "packs").glob("*/wiki/visuals")}
    return sorted(bundled | {path.parent.name for path in common.RECIPES.glob("*/wiki")})


def main() -> int:
    if os.environ.get("PYTHONHASHSEED") != "0":
        # A set of strings must iterate the same in every build. `-I` would ignore the seed.
        command = [sys.executable, "-B", "-s", "-P", os.path.abspath(__file__), *sys.argv[1:]]
        os.execve(sys.executable, command, common.pinned_env())
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("pack", nargs="?", help="the pack's name (default: every pack)")
    parser.add_argument("names", nargs="*", help="visuals to record (default: every source)")
    parser.add_argument("--check", action="store_true", help="write nothing; fail if one is stale")
    args = parser.parse_args()
    failed = False
    for pack in [args.pack] if args.pack else packs():
        if args.check:
            for reason in stale(pack):
                failed = True
                print(reason, file=sys.stderr)
            continue
        names = args.names or sorted(path.stem for path in sources(pack).glob("*.py"))
        target = pack_dir(pack) / "wiki/visuals"
        for name in names:
            try:
                data = build(pack, name)
            except visuals.VisualError as error:
                failed = True
                print(error, file=sys.stderr)
                continue
            target.mkdir(parents=True, exist_ok=True)
            (target / f"{name}.json").write_text(data, encoding="utf-8")
            print(f"{pack}/{name}: {len(data)} bytes")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

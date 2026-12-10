#!/usr/bin/env python3
"""Writes a starter problem's tests/NNN.json from openleetcode's testcases/*.test.

A development tool: it downloads from the pinned commit below (or reads a local checkout) and
nothing at run time uses it or the network. Use the bundled Python:

    runtime/python/bin/python3 scripts/import-openleetcode.py --all
    runtime/python/bin/python3 scripts/import-openleetcode.py two-sum 3sum

An upstream case has one JSON value per line: the arguments in the signature's order, then the
expected value (for in-place methods, the argument after the call). The problem's meta.toml must
exist; the cases are checked against its signature by `morecode_judge::pack::validate`.

openleetcode is MIT licensed (packs/starter/NOTICE). Maximum Depth of Binary Tree is not in it;
its cases are written by hand and this script never touches them.
"""

import argparse
import io
import json
import random
import re
import sys
import tarfile
import tomllib
import urllib.request
from pathlib import Path

REPO = "https://github.com/mbucko/openleetcode"
COMMIT = "34abfc244a63864411366483ca3f2f3a27a240e0"
ROOT = Path(__file__).resolve().parent.parent

# Our slug -> openleetcode's directory under data/problems/.
UPSTREAM = {
    "two-sum": "TwoSum",
    "group-anagrams": "GroupAnagrams",
    "sort-colors": "SortColors",
    "remove-duplicates-from-sorted-array": "RemoveDuplicatesFromSortedArray",
    "3sum": "ThreeSum",
    "trapping-rain-water": "TrappingRainWater",
    "longest-substring": "LongestSubstringWithoutRepeatingCharacters",
    "valid-parentheses": "ValidParentheses",
    "median-of-two-sorted-arrays": "MedianOfTwoSortedArrays",
    "merge-two-sorted-lists": "MergeTwoSortedLists",
    "reverse-nodes-in-k-group": "ReverseNodesInKGroup",
    "validate-binary-search-tree": "ValidateBinarySearchTree",
    "n-queens": "NQueens",
    "climbing-stairs": "ClimbingStairs",
    "jump-game": "JumpGame",
    "merge-intervals": "MergeIntervals",
    "rotate-image": "RotateImage",
}


def convert(text: str, params: int) -> dict:
    """One upstream .test file as a case."""
    values = [json.loads(line) for line in text.splitlines() if line.strip()]
    if len(values) != params + 1:
        raise ValueError(f"has {len(values)} values, expected {params} and a result")
    return {"args": values[:-1], "expected": values[-1]}


def large_trapping_case() -> dict:
    """The 100,000-element case of Trapping Rain Water: heights from a fixed seed.

    The expected value comes from prefix and suffix maxima, not from reference.py's two pointers.
    """
    rng = random.Random(11)
    height = [rng.randrange(10_001) for _ in range(100_000)]
    suffix = height[:]
    for i in range(len(suffix) - 2, -1, -1):
        suffix[i] = max(suffix[i], suffix[i + 1])
    water = tallest = 0
    for h, right in zip(height, suffix):
        tallest = max(tallest, h)
        water += min(tallest, right) - h
    return {"args": [height], "expected": water}


# Cases of our own, added after the imported ones.
GENERATED = {"trapping-rain-water": [large_trapping_case]}


def upstream_cases(source: Path | None) -> dict[str, dict[int, str]]:
    """{upstream directory: {test number: text}} for every problem we import."""
    pattern = re.compile(r"data/problems/(\w+)/testcases/TestCase(\d+)\.test$")
    cases: dict[str, dict[int, str]] = {}

    def keep(path: str, read) -> None:
        match = pattern.search(path)
        if match and match[1] in UPSTREAM.values():
            cases.setdefault(match[1], {})[int(match[2])] = read().decode()

    if source:
        for path in source.glob("data/problems/*/testcases/*.test"):
            keep(path.as_posix(), path.read_bytes)
    else:
        url = f"{REPO}/archive/{COMMIT}.tar.gz"
        with urllib.request.urlopen(url, timeout=120) as response:
            archive = io.BytesIO(response.read())
        # Read in memory: nothing from the archive is written under its own name.
        with tarfile.open(fileobj=archive, mode="r:gz") as tar:
            for member in tar:
                if member.isfile():
                    keep(member.name, tar.extractfile(member).read)
    return cases


def write(problem: Path, texts: dict[int, str]) -> int:
    with open(problem / "meta.toml", "rb") as f:
        params = len(tomllib.load(f)["signature"]["params"])
    cases = [convert(texts[n], params) for n in sorted(texts)]
    cases += [make() for make in GENERATED.get(problem.name, [])]
    tests = problem / "tests"
    tests.mkdir(exist_ok=True)
    for old in tests.glob("*.json"):
        old.unlink()
    for n, case in enumerate(cases, 1):
        (tests / f"{n:03}.json").write_text(json.dumps(case) + "\n")
    return len(cases)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("slugs", nargs="*", help="problems to import")
    parser.add_argument("--all", action="store_true", help="every imported problem")
    parser.add_argument("--pack", type=Path, default=ROOT / "packs/starter")
    parser.add_argument(
        "--source",
        type=Path,
        help=f"a local openleetcode checkout at {COMMIT[:12]}, instead of downloading",
    )
    args = parser.parse_args()
    slugs = list(UPSTREAM) if args.all else args.slugs
    unknown = [s for s in slugs if s not in UPSTREAM]
    if not slugs or unknown:
        parser.error(
            f"no upstream tests for {unknown}" if unknown else "name a problem or --all"
        )
    cases = upstream_cases(args.source)
    for slug in slugs:
        texts = cases.get(UPSTREAM[slug])
        if not texts:
            print(f"{slug}: no cases found upstream", file=sys.stderr)
            return 1
        print(f"{slug}: {write(args.pack / 'problems' / slug, texts)} cases")
    return 0


if __name__ == "__main__":
    sys.exit(main())

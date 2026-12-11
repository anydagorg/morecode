#!/usr/bin/env python3
"""Builds a problem's tests/NNN.json from its recipe and the upstream inputs, cross-checked.

    runtime/python/bin/python3 -I -B scripts/content/build_cases.py neetcode-150 [slug …]

For each problem with a recipe, content/<pack>/<slug>.py:

1. Inputs, in this order: the recipe's EXAMPLES (the statement's examples, cases 1 to n), its
   CASES, openleetcode's cases, LeetCodeDataset's inputs, then the recipe's large(rng). Each
   argument is made canonical; inputs that fail the recipe's valid() (the constraints) or repeat
   an earlier one are dropped, and openleetcode's and LeetCodeDataset's together are capped at
   LIMIT (default 40), spread over their sizes.
2. Expected values come from the problem's reference.py: the return value, the named argument
   after the call for `in-place`, or what check.py's expected() makes of the call for `custom`.
3. Every case is cross-checked against the independent solutions: LeetCodeDataset's,
   NeetCode's, openleetcode's and the recipe's ALTERNATIVE, under the problem's checker. One that
   disagrees fails the build unless the recipe's SKIP names it with a reason; at least one other
   than LeetCodeDataset's, which reference.py is drafted from, must agree on every case. Upstream
   code runs inside bubblewrap with no network.
4. The statement must not share a run of STATEMENT_RUN words with LeetCode's.

Re-running writes the same files: the builder and the solutions run with PYTHONHASHSEED=0.
Nothing here runs at app run time.
"""

import argparse
import copy
import importlib.util
import json
import os
import random
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import common
from common import ROOT, canonical, key, matches

RUNNER = Path(__file__).resolve().parent / "runner.py"
LIMIT = 40
MAX_CASE_BYTES = 128 * 1024
STATEMENT_RUN = 10
# The upstream solution scaffold.py drafts reference.py from, so its agreement alone proves nothing.
DRAFTED_FROM = "lcd"


class BuildError(Exception):
    pass


@dataclass
class Collected:
    inputs: list[tuple[str, list]] = field(default_factory=list)
    invalid: int = 0
    duplicate: int = 0
    malformed: int = 0


def load_recipe(path: Path):
    spec = importlib.util.spec_from_file_location(path.stem.replace("-", "_"), path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    for name in ("EXAMPLES", "valid", "large"):
        if not hasattr(module, name):
            raise BuildError(f"{path.name}: the recipe has no {name}")
    if hasattr(module, "expected"):
        raise BuildError(f"{path.name}: expected() belongs in the problem's check.py")
    return module


def spread(items: list, count: int) -> list:
    """`count` of `items`, evenly spaced over them in the order given (all when there are fewer)."""
    if len(items) <= count:
        return list(items)
    if count <= 1:
        return items[:count]
    step = (len(items) - 1) / (count - 1)
    return [items[round(i * step)] for i in range(count)]


def collect(recipe, types: list, upstream: dict[str, list[list]], slug: str) -> Collected:
    """Every input of the problem, labelled with where it came from."""
    found = Collected()
    seen: set[str] = set()

    def take(label: str, args, strict: bool) -> bool:
        args = list(args)
        try:
            if len(args) != len(types):
                raise TypeError(f"{len(args)} arguments for {len(types)} parameters")
            args = [canonical(t, a) for t, a in zip(types, args)]
        except (TypeError, ValueError, IndexError) as error:
            if strict:
                raise BuildError(f"{label} input {args!r:.80}: {error}") from error
            found.malformed += 1
            return False
        if not recipe.valid(*copy.deepcopy(args)):
            if strict:
                raise BuildError(f"{label} input {args!r:.80} fails valid()")
            found.invalid += 1
            return False
        if key(args) in seen:
            if strict and label == "example":
                raise BuildError(f"example {args!r:.80} is given twice")
            found.duplicate += 1
            return False
        seen.add(key(args))
        found.inputs.append((label, args))
        return True

    for args in recipe.EXAMPLES:
        take("example", args, strict=True)
    for args in getattr(recipe, "CASES", []):
        take("own", args, strict=True)
    imported: list[tuple[str, list]] = []
    for label in ("openleetcode", "lcd"):
        before = len(found.inputs)
        for args in upstream.get(label, []):
            take(label, args, strict=False)
        imported += found.inputs[before:]
        del found.inputs[before:]
    limit = getattr(recipe, "LIMIT", LIMIT)
    ours = [i for i in imported if i[0] == "openleetcode"][:limit]
    lcd = sorted((i for i in imported if i[0] == "lcd"), key=lambda i: (len(key(i[1])), key(i[1])))
    found.inputs += ours + spread(lcd, limit - len(ours))
    seen = {key(args) for _, args in found.inputs}
    rng = random.Random(f"morecode:{slug}")
    large = 0
    for args in recipe.large(rng):
        large += take("large", args, strict=True)
    if not large:
        raise BuildError("large() gave no new input")
    return found


def python() -> str:
    bundled = ROOT / "runtime/python/bin/python3"
    return str(bundled) if bundled.exists() else sys.executable


def run(
    source: str, meta: dict, inputs: list[list], sandbox: bool, timeout: int = 900
) -> list[dict]:
    """What `source`'s method did on each input (see runner.py)."""
    signature = meta["signature"]
    returns = None if signature["returns"] == "None" else signature["returns"]
    job = {
        "source": source,
        "class": signature.get("class", "Solution"),
        "method": signature["method"],
        "types": [p["type"] for p in signature["params"]],
        "returns": returns,
        "inputs": inputs,
        # The arguments after the call, only for the checkers that read them (as in the judge).
        "after": meta.get("checker", {}).get("kind") in ("in-place", "custom"),
        "harness": common.harness_spec(meta),
    }
    # Not -I: it would ignore the hash seed.
    command = [python(), "-P", "-s", "-B", str(RUNNER)]
    if sandbox:
        if not shutil.which("bwrap"):
            raise BuildError("bubblewrap (bwrap) is needed to run upstream code; or --no-sandbox")
        command = [
            "bwrap", "--unshare-all", "--die-with-parent", "--new-session",
            "--ro-bind", "/", "/", "--dev", "/dev", "--proc", "/proc", "--tmpfs", "/tmp",
            "--",
        ] + command  # fmt: skip
    try:
        done = subprocess.run(
            command,
            input=json.dumps(job),
            capture_output=True,
            text=True,
            timeout=timeout,
            env=common.pinned_env(),
        )
    except subprocess.TimeoutExpired as error:
        raise BuildError(f"did not finish in {timeout} s") from error
    lines = done.stdout.splitlines()
    if len(lines) != len(inputs):
        raise BuildError(f"did not run: {done.stderr.strip()[-600:]}")
    return [json.loads(line) for line in lines]


def expected_of(meta: dict, script: dict, args: list, result: dict):
    """A case's `expected` from the reference's call. `script` is check.py's namespace."""
    checker = meta.get("checker", {})
    if "error" in result:
        raise BuildError(f"reference.py on {args!r:.100}: {result['error']}")
    if "round_trip" in meta:
        # The expected value of a round trip is the argument itself, whatever the reference gave.
        if not matches(checker, result["output"], args[0]):
            raise BuildError(f"reference.py on {args!r:.100}: decoding did not give it back")
        return args[0]
    if checker.get("kind") == "in-place":
        names = [p["name"] for p in meta["signature"]["params"]]
        return result["after"][names.index(checker["arg"])]
    if checker.get("kind") == "custom" and "expected" in script:
        # As the judge's check/driver.py calls it, and as strict JSON, which a case holds.
        call = copy.deepcopy((args, result["after"], result["output"]))
        try:
            return json.loads(json.dumps(script["expected"](*call), allow_nan=False))
        except Exception as error:
            raise BuildError(f"check.py's expected() on {args!r:.100}: {error!r}") from error
    return result["output"]


def agrees(meta: dict, check, args: list, expected, result: dict) -> str | None:
    """None when `result` passes against `expected`, or why not."""
    if "error" in result:
        return result["error"]
    checker = meta.get("checker", {})
    kind = checker.get("kind", "exact")
    if kind == "custom":
        return check(copy.deepcopy(args), result["after"], result["output"], expected)
    got = result["output"]
    if kind == "in-place":
        names = [p["name"] for p in meta["signature"]["params"]]
        got = result["after"][names.index(checker["arg"])]
    if matches(checker, got, expected):
        return None
    return f"got {json.dumps(got)[:100]}, expected {json.dumps(expected)[:100]}"


def cross_check(meta, recipe, check, inputs, expected, results: dict[str, list[dict] | str]):
    """(names that agreed on every case, errors). A str result means the solution did not run."""
    skip = getattr(recipe, "SKIP", {})
    agreed, errors = [], []
    for name, outcome in results.items():
        if name in skip:
            continue
        if isinstance(outcome, str):
            errors.append(f"{name} did not run: {outcome}")
            continue
        wrong = [
            (n, why)
            for n, (args, want, got) in enumerate(zip(inputs, expected, outcome), 1)
            if (why := agrees(meta, check, args, want, got)) is not None
        ]
        if wrong:
            shown = "; ".join(f"case {n}: {why}" for n, why in wrong[:3])
            errors.append(f"{name} disagrees on {len(wrong)} of {len(inputs)} cases: {shown}")
        else:
            agreed.append(name)
    if not errors and not any(name != DRAFTED_FROM for name in agreed):
        errors.append(
            "no solution independent of reference.py agreed (it is drafted from "
            "LeetCodeDataset's): add an ALTERNATIVE to the recipe"
        )
    return agreed, errors


def prose(text: str) -> str:
    """A statement without its examples' layout: code blocks, and Example/Input/Output lines."""
    text = re.sub(r"```.*?```", " ", text, flags=re.S)
    lines = text.splitlines()
    kept = [ln for ln in lines if not re.match(r"\W*(example \d+|input|output)\b", ln, re.I)]
    return "\n".join(kept)


def words(text: str) -> list[str]:
    return re.findall(r"[a-z]+", prose(text).lower())


def shared_run(ours: str, theirs: str) -> list[str]:
    """The longest run of words both texts contain."""
    a, b = words(ours), words(theirs)
    best, end = 0, 0
    previous = [0] * (len(b) + 1)
    for i in range(1, len(a) + 1):
        current = [0] * (len(b) + 1)
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                current[j] = previous[j - 1] + 1
                if current[j] > best:
                    best, end = current[j], i
        previous = current
    return a[end - best : end]


@dataclass
class Upstream:
    """Where a problem is in each source; None where the source does not have it."""

    record: dict | None  # LeetCodeDataset's
    openleetcode: str | None  # its directory
    neetcode: Path | None  # its solution file


def locate(slug: str, recipe) -> Upstream:
    """The problem in each source, under the slug's name or the recipe's SOURCES. A name SOURCES
    gives must exist; None there drops that source, and only that one."""
    sources = getattr(recipe, "SOURCES", {})
    if unknown := set(sources) - {"lcd", "openleetcode", "neetcode"}:
        raise BuildError(f"SOURCES has no source named {', '.join(sorted(unknown))}")

    def missing(name: str) -> BuildError:
        return BuildError(f"SOURCES[{name!r}]: there is no {sources[name]!r}")

    lcd = sources.get("lcd", slug)
    record = common.lcd().get(lcd) if lcd else None
    if "lcd" in sources and lcd is not None and record is None:
        raise missing("lcd")

    directory = sources.get("openleetcode", common.openleetcode_dirs().get(common.squash(slug)))
    named = sources.get("openleetcode")
    if named is not None and named not in common.openleetcode_dirs().values():
        raise missing("openleetcode")

    path = None
    if "neetcode" in sources:
        if sources["neetcode"] is not None:
            path = common.neetcode() / "python" / sources["neetcode"]
            if not path.is_file():
                raise missing("neetcode")
    elif site := common.neetcode_site().get(lcd or slug):
        # NeetCode lists problems it has no Python solution for.
        path = common.neetcode() / "python" / f"{site['code']}.py"
        path = path if path.is_file() else None
    return Upstream(record, directory, path)


def independents(recipe, found_in: Upstream) -> dict[str, str]:
    """The source of every independent solution, by name."""
    found = {}
    if found_in.record:
        found["lcd"] = found_in.record["completion"]
    if found_in.neetcode:
        found["neetcode"] = found_in.neetcode.read_text()
    if found_in.openleetcode:
        path = common.openleetcode() / found_in.openleetcode / "python/solution_expected.py"
        if path.exists():
            found["openleetcode"] = path.read_text()
    if hasattr(recipe, "ALTERNATIVE"):
        found["alternative"] = recipe.ALTERNATIVE
    return found


def build(pack: Path, slug: str, sandbox: bool) -> str:
    problem = pack / "problems" / slug
    recipe = load_recipe(common.RECIPES / pack.name / f"{slug}.py")
    meta = common.meta(problem)
    params = meta["signature"]["params"]
    types = common.arg_types(meta)
    found_in = locate(slug, recipe)
    record = found_in.record
    upstream = {"lcd": common.lcd_inputs(record["test"]) if record else []}
    if found_in.openleetcode:
        upstream["openleetcode"] = common.openleetcode_inputs(found_in.openleetcode, len(params))

    examples = meta.get("examples", [1, 2, 3])
    if examples != list(range(1, len(recipe.EXAMPLES) + 1)):
        raise BuildError(
            f"meta.toml shows cases {examples} as examples, the recipe has "
            f"{len(recipe.EXAMPLES)}: set examples = [1, …, {len(recipe.EXAMPLES)}]"
        )
    collected = collect(recipe, types, upstream, slug)
    inputs = [args for _, args in collected.inputs]

    reference = run((problem / "reference.py").read_text(), meta, inputs, sandbox)
    custom = meta.get("checker", {}).get("kind") == "custom"
    script: dict = {}
    if custom:
        exec((problem / "check.py").read_text(), script)
    expected = [expected_of(meta, script, a, r) for a, r in zip(inputs, reference)]
    check = None
    if custom:
        check = script["check"]
        for n, (args, want, got) in enumerate(zip(inputs, expected, reference), 1):
            if (why := agrees(meta, check, args, want, got)) is not None:
                raise BuildError(f"reference.py fails its own check.py on case {n}: {why}")

    results: dict[str, list[dict] | str] = {}
    for name, source in independents(recipe, found_in).items():
        if name in getattr(recipe, "SKIP", {}):
            continue
        try:
            results[name] = run(source, meta, inputs, sandbox)
        except BuildError as error:
            results[name] = str(error)
    agreed, errors = cross_check(meta, recipe, check, inputs, expected, results)
    if record and (problem / "problem.md").exists():
        run_ = shared_run((problem / "problem.md").read_text(), record["problem_description"])
        if len(run_) >= STATEMENT_RUN:
            errors.append(f"problem.md shares {len(run_)} words with LeetCode's: {' '.join(run_)}")
    if errors:
        raise BuildError("\n  ".join(errors))

    cases = [{"args": a, "expected": e} for a, e in zip(inputs, expected)]
    texts = [json.dumps(case) + "\n" for case in cases]
    for n, text in enumerate(texts, 1):
        if len(text.encode()) > MAX_CASE_BYTES:
            raise BuildError(f"case {n} is {len(text) // 1024} KiB; keep each under 128 KiB")
    tests = problem / "tests"
    tests.mkdir(exist_ok=True)
    for old in tests.glob("*.json"):
        old.unlink()
    for n, text in enumerate(texts, 1):
        (tests / f"{n:03}.json").write_text(text)

    counts = {}
    for label, _ in collected.inputs:
        counts[label] = counts.get(label, 0) + 1
    made = ", ".join(f"{v} {k}" for k, v in counts.items())
    dropped = f"dropped {collected.invalid} invalid, {collected.duplicate} repeated"
    if collected.malformed:
        dropped += f", {collected.malformed} malformed"
    skipped = getattr(recipe, "SKIP", {})
    note = f"; skipped {', '.join(skipped)}" if skipped else ""
    return f"{len(cases)} cases ({made}); {dropped}; agreed: {', '.join(agreed)}{note}"


def pin_hashing() -> None:
    """Restarts the builder with a fixed hash seed: a recipe's large() or a check.py may iterate
    a set too, and the seed is read only when Python starts."""
    if sys.flags.hash_randomization:
        command = [sys.executable, "-P", "-s", "-B", *sys.argv]
        os.execve(sys.executable, command, common.pinned_env())


def main() -> int:
    pin_hashing()
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("pack", help="the pack's name, under packs/")
    parser.add_argument("slugs", nargs="*", help="problems to build (default: every recipe)")
    parser.add_argument("--no-sandbox", action="store_true", help="run upstream code directly")
    args = parser.parse_args()
    pack = ROOT / "packs" / args.pack
    slugs = args.slugs or sorted(p.stem for p in (common.RECIPES / args.pack).glob("*.py"))
    failed = 0
    for slug in slugs:
        try:
            print(f"{slug}: {build(pack, slug, not args.no_sandbox)}")
        except BuildError as error:
            print(f"{slug}: FAILED\n  {error}", file=sys.stderr)
            failed += 1
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""TEMPORARY: runs every reference.py of a pack against every one of its cases.

A stand-in for the judge's harness (#7) and checkers (#8). Once the judge can run a pack itself
(#9), replace this with a test through it, and delete this file, its tests and their lines in
scripts/checks.sh. It runs the pack's own code with no sandbox, so only for packs in this
repository.

    runtime/python/bin/python3 -I -B scripts/check-starter.py [PACK_DIR]
"""

import inspect
import json
import sys
import tomllib
from collections import deque
from pathlib import Path


class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def decode(ty: str, value):
    """A case's JSON as the Python value of type `ty`."""
    if ty.startswith("list["):
        return [decode(ty[5:-1], item) for item in value]
    if ty == "ListNode":
        head = None
        for item in reversed(value):
            head = ListNode(item, head)
        return head
    if ty == "TreeNode":
        if not value:
            return None
        root = TreeNode(value[0])
        open_nodes, rest = deque([root]), iter(value[1:])
        while open_nodes:
            node = open_nodes.popleft()
            for side in ("left", "right"):
                item = next(rest, None)
                if item is not None:
                    child = TreeNode(item)
                    setattr(node, side, child)
                    open_nodes.append(child)
        return root
    return float(value) if ty == "float" else value


def encode(ty: str, value):
    """A Python value of type `ty` as canonical JSON; TypeError when it is not of that type."""
    if ty == "ListNode":
        out, seen = [], set()
        while value is not None:
            if id(value) in seen:
                raise TypeError("the linked list has a cycle")
            seen.add(id(value))
            out.append(value.val)
            value = value.next
        return out
    if ty == "TreeNode":
        out, queue = [], deque([value])
        while queue:
            node = queue.popleft()
            out.append(None if node is None else node.val)
            if node is not None:
                queue += [node.left, node.right]
        while out and out[-1] is None:
            out.pop()
        return out
    if ty.startswith("list[") and type(value) is list:
        return [encode(ty[5:-1], item) for item in value]
    if ty == "float" and type(value) in (int, float):
        return float(value)
    if type(value).__name__ == ty and ty in ("int", "bool", "str"):
        return value
    raise TypeError(f"expected {ty}, got {value!r:.80}")


def key(value) -> str:
    return json.dumps(value, sort_keys=True)


def close(got, want, tolerance: float, relative: bool) -> bool:
    if type(want) is float:
        return abs(got - want) <= tolerance * (abs(want) if relative else 1)
    if type(want) is list:
        return len(got) == len(want) and all(
            close(g, w, tolerance, relative) for g, w in zip(got, want)
        )
    return key(got) == key(want)


def matches(checker: dict, got, want) -> bool:
    """Whether `got` passes against `want`, both canonical JSON; `custom` is check.py's."""
    kind = checker.get("kind", "exact")
    if kind == "unordered":
        return sorted(map(key, got)) == sorted(map(key, want))
    if kind == "unordered-nested":

        def groups(value):
            return sorted(key(sorted(inner, key=key)) for inner in value)

        return groups(got) == groups(want)
    if kind == "float":
        tolerance = checker.get("tolerance", 1e-5)
        return close(got, want, tolerance, checker.get("relative", False))
    return key(got) == key(want)  # exact and in-place


def load(path: Path, source: str | None = None) -> dict:
    """The globals of a Python file of a problem, without writing a __pycache__ into the pack."""
    namespace = {"__name__": path.stem, "ListNode": ListNode, "TreeNode": TreeNode}
    exec(compile(source or path.read_text(), str(path), "exec"), namespace)
    return namespace


def check_problem(problem: Path, source: str | None = None) -> list[str]:
    """What is wrong when the reference (or `source` instead) runs against the cases."""
    meta = tomllib.loads((problem / "meta.toml").read_text())
    signature, checker = meta["signature"], meta.get("checker", {})
    class_name, method = signature.get("class", "Solution"), signature["method"]
    names = [p["name"] for p in signature["params"]]
    types = [p["type"] for p in signature["params"]]
    returns = signature["returns"]
    solution = load(problem / "reference.py", source)[class_name]
    failures = []
    for file, cls in (
        ("reference.py", solution),
        ("starter.py", load(problem / "starter.py")[class_name]),
    ):
        found = list(inspect.signature(getattr(cls, method)).parameters)[1:]
        if found != names:
            failures.append(f"{file}: parameters are {found}, meta.toml says {names}")
    custom = None
    if checker.get("kind") == "custom":
        custom = load(problem / "check.py")["check"]

    cases = sorted((problem / "tests").glob("*.json"), key=lambda p: int(p.stem))
    if not cases:
        failures.append("tests: no cases")
    for path in cases:
        case = json.loads(path.read_text())
        args = [decode(t, a) for t, a in zip(types, case["args"], strict=True)]
        try:
            returned = getattr(solution(), method)(*args)
            output = None if returns == "None" else encode(returns, returned)
            if custom:
                after = [encode(t, a) for t, a in zip(types, args)]
                original = json.loads(path.read_text())["args"]
                reason = custom(original, after, output, case["expected"])
                if reason is not None:
                    failures.append(f"{path.name}: {reason}")
                continue
            want_type = returns
            if checker.get("kind") == "in-place":
                index = names.index(checker["arg"])
                want_type, output = types[index], encode(types[index], args[index])
            want = encode(want_type, decode(want_type, case["expected"]))
            if not matches(checker, output, want):
                failures.append(
                    f"{path.name}: got {output!r:.100}, expected {want!r:.100}"
                )
        except Exception as error:
            failures.append(f"{path.name}: {type(error).__name__}: {error}")
    return failures


def main() -> int:
    default = Path(__file__).resolve().parent.parent / "packs/starter"
    pack = Path(sys.argv[1]) if len(sys.argv) > 1 else default
    problems = sorted(p for p in (pack / "problems").iterdir() if p.is_dir())
    failed = 0
    for problem in problems:
        for failure in check_problem(problem):
            print(f"{problem.name}: {failure}")
            failed += 1
    cases = len(list(pack.glob("problems/*/tests/*.json")))
    print(f"{len(problems)} problems, {cases} cases, {failed} failures")
    return 1 if failed or not problems else 0


if __name__ == "__main__":
    sys.exit(main())

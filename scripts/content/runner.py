"""Runs one solution on many inputs; build_cases.py starts it, inside bubblewrap for upstream code.

Reads a job as JSON on stdin and writes one JSON line per input on stdout:
`{"output": …, "after": […]}`, or `{"error": "…"}` when the method raised or returned a value
that is not of the return type. A design problem, a round trip or a node-identity type (the job's
`harness`) runs through the judge's own harness, so it is built and read as the judge does it.
"""

import json
import os
import sys
import threading
import types
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import ListNode, TreeNode, decode, encode

# What LeetCodeDataset's and NeetCode's solutions assume is already imported: more than the judge's
# prelude, but a built-in's name still means the built-in, as in the judge (`math` and `operator`
# have a `pow` of their own).
PRELUDE = """
import bisect, collections, functools, heapq, itertools, math, operator, random, re, string
from typing import *
from bisect import *
from collections import *
from functools import *
from heapq import *
from itertools import *
from math import *
from operator import *
from builtins import abs, pow
inf = float("inf")
"""


def provide_node_modules() -> None:
    """openleetcode's solutions import `treenode` and `listnode`, its own helper modules."""
    for name in ("treenode", "listnode"):
        module = types.ModuleType(name)
        module.TreeNode, module.ListNode = TreeNode, ListNode
        sys.modules[name] = module


HARNESS = Path(__file__).resolve().parents[2] / "crates/morecode-judge/src/harness/harness.py"
RECURSION_LIMIT = 1_000_000


def deepen() -> None:
    """Replaces `functools.cache` and `lru_cache` as the judge's harness does.

    The C cache fails at about 3,300 levels of recursion, which the judge's pure-Python one does
    not; without the same replacement, the build would reject a solution the judge accepts. The
    harness is a template and cannot be imported, so its "Deep recursion" section runs here.
    """
    import functools
    import importlib.util

    source = HARNESS.read_text(encoding="utf-8")
    start = source.index("# --- Deep recursion")
    end = source.index("# --- ", start + 1)
    namespace = {
        "functools": functools,
        "importlib": importlib,
        "sys": sys,
        "types": types,
        "RECURSION_LIMIT": RECURSION_LIMIT,
    }
    exec(compile(source[start:end], str(HARNESS), "exec"), namespace)  # noqa: S102 - our harness
    namespace["deepen"]()


def judge(spec: dict, namespace: dict) -> dict:
    """The judge's harness for `spec` as a namespace; its node classes are added to `namespace`."""
    harness = {
        "__name__": "morecode_harness",
        "__file__": str(HARNESS),
        "__MORECODE_SPEC__": json.dumps(spec),
    }
    exec(compile(HARNESS.read_text("utf-8"), str(HARNESS), "exec"), harness)  # noqa: S102
    namespace.update(
        ListNode=harness["ListNode"], TreeNode=harness["TreeNode"], Node=harness["node_class"]()
    )
    return harness


def run_judged(harness: dict, cls, inputs: list) -> list[dict]:
    """The inputs run by the harness's `run_case`, its lines as this file's."""
    lines: list[dict] = []
    harness["emit"] = lines.append
    harness["_harness_pid"] = os.getpid()
    for index, args in enumerate(inputs):
        harness["run_case"](index, cls, args, "solution.py")
    return [
        {"error": line["rejected"]}
        if "rejected" in line
        else {"output": line["output"], "after": line.get("after")}
        if line["status"] == "ok"
        else {"error": f"{line['type']}: {line['message']}"[:300]}
        for line in lines
    ]


def method_of(cls, name: str):
    if hasattr(cls, name):
        return name
    public = [n for n, v in vars(cls).items() if callable(v) and not n.startswith("_")]
    if len(public) == 1:
        return public[0]
    raise AttributeError(f"{cls.__name__} has no method {name}")


def main() -> None:
    job = json.load(sys.stdin)
    provide_node_modules()
    # Solutions may print; their output goes to stderr so stdout holds only the results.
    results, sys.stdout = sys.stdout, sys.stderr
    namespace = {"__name__": "solution", "ListNode": ListNode, "TreeNode": TreeNode}
    harness = judge(job["harness"], namespace) if job.get("harness") else None
    exec(compile(PRELUDE + job["source"], "solution.py", "exec"), namespace)
    cls = namespace[job.get("class", "Solution")]
    if harness:
        lines = run_judged(harness, cls, job["inputs"])
        results.write("".join(json.dumps(line) + "\n" for line in lines))
        return
    method = method_of(cls, job["method"])
    types, returns = job["types"], job["returns"]
    lines = []
    for args in job["inputs"]:
        values = [decode(t, a) for t, a in zip(types, args, strict=True)]
        try:
            returned = getattr(cls(), method)(*values)
            output = None if returns is None else encode(returns, returned)
            after = [encode(t, v) for t, v in zip(types, values)] if job["after"] else None
            lines.append({"output": output, "after": after})
        except BaseException as error:  # noqa: BLE001 - every failure is reported, not raised
            lines.append({"error": f"{type(error).__name__}: {error}"[:300]})
    results.write("".join(json.dumps(line) + "\n" for line in lines))


if __name__ == "__main__":
    deepen()
    threading.stack_size(512 * 1024 * 1024)
    worker = threading.Thread(target=main)
    worker.start()
    worker.join()

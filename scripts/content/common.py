"""What the content tools share: the pinned sources, their cache, and the case codec.

A development tool, like scripts/import-openleetcode.py: it downloads the sources below at pinned
revisions into .cache/content/ (git-ignored) and nothing at run time uses it or the network.
"""

import ast
import hashlib
import io
import json
import os
import re
import tarfile
import tomllib
import urllib.request
from collections import deque
from functools import cache
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
CACHE = ROOT / ".cache/content"
STAGING = CACHE / "staging"
RECIPES = ROOT / "content"

# Repository, commit, and the SHA-256 of GitHub's tarball of that commit.
OPENLEETCODE = (
    "https://github.com/mbucko/openleetcode",
    "34abfc244a63864411366483ca3f2f3a27a240e0",
    "a2a52770c7a8c8f852c18b54832b86698c7e8eefcba51bb75b93d1a5c3f489d1",
)
NEETCODE = (
    "https://github.com/neetcode-gh/leetcode",
    "92556571dc26bfd5dc3b3d6fbda45a8edf117f27",
    "9f07d3c7b633e7053ede5e6ef17a9ecad8b40fa1d2f6a6e3ebd3f18ecf8395bf",
)
LCD_URL = "https://huggingface.co/datasets/newfacade/LeetCodeDataset/resolve"
LCD_REVISION = "215604aeed660029df7de2fea5a4d7b6ed476a08"
LCD_FILES = {
    "LeetCodeDataset-train.jsonl": "ef7d64d34b092859607c1010bdd23540860a8cfff2ed7aeb0fe82e0ad524919b",
    "LeetCodeDataset-test.jsonl": "aec951945feb555b4c72783519452a7a0437ca8c6e5624a83d0ae888718fa4ed",
}


def pinned_env() -> dict[str, str]:
    """The environment the builder and runner run in: no PYTHON* settings of the caller's, and one
    hash seed, so a set of strings iterates the same in every build. `-I` would ignore the seed."""
    kept = {k: v for k, v in os.environ.items() if not k.startswith("PYTHON")}
    return kept | {"PYTHONHASHSEED": "0"}


def _download(url: str) -> bytes:
    with urllib.request.urlopen(url, timeout=300) as response:
        return response.read()


def _verified(url: str, digest: str, name: str) -> bytes:
    data = _download(url)
    if hashlib.sha256(data).hexdigest() != digest:
        raise SystemExit(f"{name}: checksum mismatch")
    return data


def _github(repo: tuple[str, str, str]) -> Path:
    """The repository at its pinned commit, extracted once under the cache."""
    url, commit, digest = repo
    target = CACHE / f"{url.rsplit('/', 1)[1]}-{commit[:12]}"
    if not (target / ".complete").exists():
        print(f"fetching {url} at {commit[:12]}")
        data = _verified(f"{url}/archive/{commit}.tar.gz", digest, url)
        target.mkdir(parents=True, exist_ok=True)
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
            for member in tar.getmembers():
                # Drop the archive's top directory; keep plain files and directories only.
                parts = member.name.split("/", 1)
                if len(parts) < 2 or not parts[1] or not (member.isfile() or member.isdir()):
                    continue
                member.name = parts[1]
                tar.extract(member, target, filter="data")
        (target / ".complete").touch()
    return target


def openleetcode() -> Path:
    return _github(OPENLEETCODE) / "data/problems"


def neetcode() -> Path:
    return _github(NEETCODE)


@cache
def lcd() -> dict[str, dict]:
    """LeetCodeDataset, by LeetCode slug (its `task_id`)."""
    folder = CACHE / f"LeetCodeDataset-{LCD_REVISION[:12]}"
    folder.mkdir(parents=True, exist_ok=True)
    records = {}
    for name, digest in LCD_FILES.items():
        path = folder / name
        if not path.exists():
            print(f"fetching {name} at {LCD_REVISION[:12]}")
            path.write_bytes(_verified(f"{LCD_URL}/{LCD_REVISION}/{name}", digest, name))
        for line in path.read_text().split("\n"):
            if not line.strip():
                continue
            record = json.loads(line)
            records[record["task_id"]] = record
    return records


@cache
def neetcode_site() -> dict[str, dict]:
    """NeetCode's problem list, by LeetCode slug."""
    data = json.loads((neetcode() / ".problemSiteData.json").read_text())
    return {item["link"].strip("/"): item for item in data}


def squash(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", name.lower())


@cache
def openleetcode_dirs() -> dict[str, str]:
    """openleetcode's problem directories, by squashed LeetCode slug."""
    alias = {"ThreeSum": "3sum", "FourSum": "4sum"}
    return {alias.get(d.name, squash(d.name)): d.name for d in openleetcode().iterdir()}


# Parsing LeetCodeDataset's tests ----------------------------------------------------------------


def _literal(node: ast.expr):
    """A test argument as JSON: list_node([...]) and tree_node([...]) become their lists."""
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
        if node.func.id in ("list_node", "tree_node") and len(node.args) == 1:
            return ast.literal_eval(node.args[0])
        raise ValueError(f"unsupported call {node.func.id}")
    return ast.literal_eval(node)


def lcd_inputs(test: str) -> list[list]:
    """The arguments of every `candidate(...)` call in a LeetCodeDataset `check` function."""
    calls = []
    for node in ast.walk(ast.parse(test)):
        if isinstance(node, ast.Call) and getattr(node.func, "id", None) == "candidate":
            try:
                args = [_literal(a) for a in node.args] + [_literal(k.value) for k in node.keywords]
            except (ValueError, SyntaxError):
                continue
            calls.append((node.lineno, node.col_offset, args))
    return [args for _, _, args in sorted(calls, key=lambda c: c[:2])]


def openleetcode_inputs(directory: str, params: int) -> list[list]:
    """The arguments of openleetcode's cases, in its test order."""
    tests = openleetcode() / directory / "testcases"
    found = []
    for path in tests.glob("TestCase*.test"):
        values = [json.loads(line) for line in path.read_text().splitlines() if line.strip()]
        if len(values) == params + 1:
            found.append((int(path.stem[8:]), values[:-1]))
    return [args for _, args in sorted(found)]


# The case codec, as in the judge (docs/architecture/content.md, "Types") --------------------------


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
            out.append(encode("int", value.val))
            value = value.next
        return out
    if ty == "TreeNode":
        out, queue = [], deque([value])
        while queue:
            node = queue.popleft()
            out.append(None if node is None else encode("int", node.val))
            if node is not None:
                queue += [node.left, node.right]
        while out and out[-1] is None:
            out.pop()
        return out
    if ty.startswith("list[") and isinstance(value, (list, tuple)):
        return [encode(ty[5:-1], item) for item in value]
    if ty == "float" and type(value) in (int, float):
        return float(value)
    if ty == "int" and type(value) is int:
        if not -(2**63) <= value < 2**63:
            raise TypeError(f"{value} is outside 64 bits")
        return value
    if type(value).__name__ == ty and ty in ("bool", "str"):
        return value
    raise TypeError(f"expected {ty}, got {value!r:.80}")


# The types and problems only the judge's harness can run (see runner.py); `decode` and `encode`
# above do not take them.
NODE_IDENTITY = ("CyclicListNode", "RandomListNode", "GraphNode", "TreeNode in ")


def arg_types(meta: dict) -> list:
    """The type of each of a case's arguments. A design problem's last one, its calls, is given
    as `{method: [type of each parameter]}`."""
    types = [p["type"] for p in meta["signature"]["params"]]
    if "design" in meta:
        methods = meta["design"]["methods"]
        types.append({m["name"]: [p["type"] for p in m.get("params", [])] for m in methods})
    return types


def harness_spec(meta: dict) -> dict | None:
    """What the judge's harness needs to run the problem, or None for a plain method call."""
    signature = meta["signature"]
    params = signature["params"]
    methods = meta.get("design", {}).get("methods", [])
    names = [p["type"] for p in params] + [signature["returns"]]
    special = "design" in meta or "round_trip" in meta
    if not special and not any(kind in name for name in names for kind in NODE_IDENTITY):
        return None

    def spec(ty: str):
        if ty == "None":
            return None
        if ty.startswith("list["):
            return {"list": spec(ty[5:-1])}
        if ty.startswith("TreeNode in "):
            return {"node_in": [p["name"] for p in params].index(ty[len("TreeNode in ") :])}
        return ty

    design = {
        m["name"]: {
            "params": [spec(p["type"]) for p in m.get("params", [])],
            "returns": spec(m["returns"]),
        }
        for m in methods
    }
    return {
        "class": signature.get("class", "Solution"),
        "method": signature["method"],
        "params": [spec(p["type"]) for p in params],
        "returns": spec(signature["returns"]),
        "after": meta.get("checker", {}).get("kind") in ("in-place", "custom"),
        "design": design if "design" in meta else None,
        "decode": meta.get("round_trip", {}).get("decode"),
    }


def canonical(ty, value):
    """A case value in canonical form, or TypeError. `ty` is a type name or a design's calls."""
    if isinstance(ty, dict):
        calls = []
        for name, *args in value:
            if name not in ty or len(args) != len(ty[name]):
                raise TypeError(f"no method {name!r} taking {len(args)} arguments")
            calls.append([name, *map(canonical, ty[name], args)])
        return calls
    if ty.startswith("TreeNode in "):
        return canonical("int", value)
    if ty == "CyclicListNode":
        cyclic = isinstance(value, dict)
        values = canonical("list[int]", value["values"] if cyclic else value)
        pos = value["pos"] if cyclic else -1
        if not -1 <= pos < len(values):
            raise TypeError(f"pos {pos} is not a node of the list")
        return values if pos == -1 else {"values": values, "pos": pos}
    if ty == "GraphNode":
        graph = canonical("list[list[int]]", value)
        if any(not 1 <= v <= len(graph) for neighbors in graph for v in neighbors):
            raise TypeError("a neighbour is not a node of the graph")
        return graph
    if ty == "RandomListNode":
        for _, random in value:
            if random is not None and not 0 <= random < len(value):
                raise TypeError(f"random {random} is not a node of the list")
        return [[canonical("int", v), random] for v, random in value]
    return encode(ty, decode(ty, value))


def key(value) -> str:
    return json.dumps(value, sort_keys=True)


def close(got, want, tolerance: float, relative: bool) -> bool:
    if type(want) is float:
        return type(got) in (int, float) and abs(got - want) <= tolerance * (
            abs(want) if relative else 1
        )
    if type(want) is list:
        return (
            type(got) is list
            and len(got) == len(want)
            and all(close(g, w, tolerance, relative) for g, w in zip(got, want))
        )
    return key(got) == key(want)


def matches(checker: dict, got, want) -> bool:
    """Whether `got` passes against `want`, both canonical JSON (not for `custom`)."""
    kind = checker.get("kind", "exact")
    try:
        if kind == "unordered":
            return sorted(map(key, got)) == sorted(map(key, want))
        if kind == "unordered-nested" and type(got) is list and type(want) is list:
            # As the judge: only an inner list is sorted, not a string's characters.
            def groups(value):
                return sorted(
                    key(sorted(inner, key=key) if type(inner) is list else inner) for inner in value
                )

            return groups(got) == groups(want)
        if kind == "float":
            return close(got, want, checker.get("tolerance", 1e-5), checker.get("relative", False))
    except TypeError:
        return False
    return key(got) == key(want)


def meta(problem: Path) -> dict:
    with open(problem / "meta.toml", "rb") as f:
        return tomllib.load(f)

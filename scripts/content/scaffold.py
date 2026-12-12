#!/usr/bin/env python3
"""Writes the mechanical files of new problems and stages the upstream material for their author.

    runtime/python/bin/python3 -I -B scripts/content/scaffold.py neetcode-150 contains-duplicate …

For each LeetCode slug it writes, under packs/<pack>/problems/<slug>/ and never over an existing
file: meta.toml (title, difficulty, NeetCode's topic as the main one, the video link, the signature
parsed from LeetCodeDataset's starter code, a checker guess), starter.py, and drafts of
reference.py, hints.md and solution.md; and the recipe content/<pack>/<slug>.py to fill in.

It also copies what the author works from to .cache/content/staging/<slug>/ (git-ignored, never
committed): LeetCode's statement (to read, not to copy: problem.md is written in our own words),
openleetcode's statement and cases, NeetCode's article and hints, and every upstream solution.
Drafts are a starting point: the author rewrites problem.md, checks the checker, shortens the
hints and the article, and makes the reference typed and clean.
"""

import argparse
import ast
import html
import json
import re
import shutil
import subprocess
import sys
import tomllib
from functools import cache
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import common
from common import ROOT

LIST_NODE = """# Definition for a singly linked list node.
# class ListNode:
#     def __init__(self, val=0, next=None):
#         self.val = val
#         self.next = next
"""
TREE_NODE = """# Definition for a binary tree node.
# class TreeNode:
#     def __init__(self, val=0, left=None, right=None):
#         self.val = val
#         self.left = left
#         self.right = right
"""
SCALARS = {"int": "int", "str": "str", "bool": "bool", "float": "float"}


def pack_type(node: ast.expr) -> str:
    """A Python annotation as a pack type: `List[Optional[ListNode]]` is `list[ListNode]`."""
    if isinstance(node, ast.Constant) and node.value is None:
        return "None"
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return pack_type(ast.parse(node.value, mode="eval").body)
    if isinstance(node, ast.Name):
        if node.id in SCALARS:
            return SCALARS[node.id]
        if node.id in ("ListNode", "TreeNode"):
            return node.id
    if isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name):
        if node.value.id in ("List", "list"):
            return f"list[{pack_type(node.slice)}]"
        if node.value.id == "Optional":
            inner = pack_type(node.slice)
            if inner in ("ListNode", "TreeNode"):
                return inner
    if isinstance(node, ast.BinOp) and isinstance(node.op, ast.BitOr):
        sides = {pack_type(node.left), pack_type(node.right)} - {"None"}
        if len(sides) == 1 and sides <= {"ListNode", "TreeNode"}:
            return sides.pop()
    raise ValueError(f"no pack type for `{ast.unparse(node)}`")


def signature(starter_code: str) -> dict:
    """The class, method, parameters and return type of LeetCodeDataset's starter code."""
    tree = ast.parse(starter_code + "pass\n")
    cls = next(n for n in tree.body if isinstance(n, ast.ClassDef))
    method = next(n for n in cls.body if isinstance(n, ast.FunctionDef))
    params = [{"name": a.arg, "type": pack_type(a.annotation)} for a in method.args.args[1:]]
    returns = pack_type(method.returns) if method.returns is not None else "None"
    return {"class": cls.name, "method": method.name, "params": params, "returns": returns}


def annotation(ty: str) -> str:
    """A pack type as the annotation our starter and reference files use."""
    if ty in ("ListNode", "TreeNode"):
        return f'"{ty} | None"'
    if ty.startswith("list[") and ("ListNode" in ty or "TreeNode" in ty):
        return (
            f'"{ty.replace("ListNode", "ListNode | None").replace("TreeNode", "TreeNode | None")}"'
        )
    return ty


def header(sig: dict) -> str:
    types = [p["type"] for p in sig["params"]] + [sig["returns"]]
    blocks = [LIST_NODE] * any("ListNode" in t for t in types)
    blocks += [TREE_NODE] * any("TreeNode" in t for t in types)
    params = "".join(f", {p['name']}: {annotation(p['type'])}" for p in sig["params"])
    head = "\n".join(blocks) + ("\n\n" if blocks else "")
    returns = annotation(sig["returns"])
    return f"{head}class {sig['class']}:\n    def {sig['method']}(self{params}) -> {returns}:\n"


def toml_string(text: str) -> str:
    return json.dumps(text, ensure_ascii=False)


def meta_toml(record: dict, site: dict, sig: dict) -> str:
    title = site["problem"] if site else record["task_id"].replace("-", " ").title()
    lines = [f"title = {toml_string(title)}", f'difficulty = "{record["difficulty"]}"']
    lines.append(f"topics = [{toml_string(site['pattern'])}]" if site else "topics = []")
    if site and site.get("video"):
        lines.append(f'video = "https://www.youtube.com/watch?v={site["video"]}"')
    lines += ["", "[signature]"]
    if sig["class"] != "Solution":
        lines.append(f'class = "{sig["class"]}"')
    lines += [f'method = "{sig["method"]}"', f'returns = "{sig["returns"]}"', "params = ["]
    lines += [f'  {{ name = "{p["name"]}", type = "{p["type"]}" }},' for p in sig["params"]]
    lines.append("]")
    # A guess for the author to check. Never `unordered-nested`: whether order inside each inner
    # list matters (a subset's does not; a permutation's or a point's does) is not in the text, and
    # a checker too strict fails the cross-check loudly where one too loose passes wrong answers.
    if sig["returns"] == "None":
        lines += ["", "[checker]", 'kind = "in-place"', f'arg = "{sig["params"][0]["name"]}"']
    elif "any order" in record["problem_description"] and sig["returns"].startswith("list["):
        lines += ["", "[checker]", 'kind = "unordered"']
    return "\n".join(lines) + "\n"


@cache
def articles() -> dict[str, list[str]]:
    """NeetCode's article names by the method names of their Python solutions."""
    found: dict[str, list[str]] = {}
    for path in sorted((common.neetcode() / "articles").glob("*.md")):
        text = path.read_text()
        for name in set(re.findall(r"```python\n(?:.*\n)*?\s+def (\w+)\(self", text)):
            found.setdefault(name, []).append(path.stem)
    return found


@cache
def neetcode_names() -> dict[str, str]:
    with open(common.RECIPES / "neetcode-names.toml", "rb") as f:
        return tomllib.load(f)


def neetcode_name(slug: str, title: str, method: str) -> str | None:
    """NeetCode's own slug for a problem (its articles and hints use it, not LeetCode's).

    content/neetcode-names.toml has the NeetCode 150; others are guessed by method name.
    """
    if slug in neetcode_names():
        return neetcode_names()[slug]
    if (common.neetcode() / "articles" / f"{slug}.md").exists():
        return slug
    candidates = articles().get(method, [])
    if len(candidates) <= 1:
        return candidates[0] if candidates else None
    title_words = set(common.squash(w) for w in title.split())
    return max(candidates, key=lambda c: len(title_words & set(c.split("-"))))


def hints_markdown(source: str) -> str:
    """NeetCode's hint accordions as `## Hint N` sections."""
    blocks = re.findall(r"<summary>(.*?)</summary>\s*<p>(.*?)</p>", source, re.DOTALL)
    out = []
    for summary, body in blocks:
        body = re.sub(r"<code>(.*?)</code>", r"`\1`", body, flags=re.DOTALL)
        body = html.unescape(re.sub(r"<[^>]+>", "", body))
        body = re.sub(r"\s+", " ", body).strip()
        if "Complexity" in summary:
            body = f"Aim for this: {body}"
        out.append(body)
    return "".join(f"## Hint {n}\n\n{body}\n\n" for n, body in enumerate(out, 1)).rstrip() + "\n"


def article_markdown(source: str) -> str:
    """NeetCode's article with Python as the only language, its prerequisites dropped."""
    source = re.sub(r"## Prerequisites\n.*?(?=\n## )", "", source, flags=re.DOTALL)
    source = re.sub(r"^## \d+\. ", "## ", source, flags=re.MULTILINE)

    def python_only(match: re.Match) -> str:
        fences = re.findall(r"```(\w+)\n(.*?)```", match[1], re.DOTALL)
        chosen = [f for f in fences if f[0] == "python"] or fences[:1]
        lang, code = chosen[0] if chosen else ("python", "# convert to Python\n")
        note = "" if lang == "python" else "<!-- convert to Python -->\n"
        return f"{note}```python\n{code}```"

    source = re.sub(r"::tabs-start\n(.*?)::tabs-end", python_only, source, flags=re.DOTALL)
    return source.strip() + "\n"


RECIPE = '''"""{title}: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    # [{params}],
]


def valid({params}) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    raise NotImplementedError


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield from ()
'''


def stage(slug: str, record: dict, site: dict | None, nc: str | None, directory: str | None):
    folder = common.STAGING / slug
    if folder.exists():
        shutil.rmtree(folder)
    (folder / "solutions").mkdir(parents=True)
    note = "LeetCode's statement: read it for the constraints; never copy its wording.\n\n"
    (folder / "leetcode-statement.md").write_text(note + record["problem_description"])
    (folder / "solutions/lcd.py").write_text(record["completion"])
    (folder / "lcd-tests.py").write_text(record["test"])
    if site and (path := common.neetcode() / "python" / f"{site['code']}.py").exists():
        shutil.copy(path, folder / "solutions/neetcode.py")
    if nc:
        for kind in ("articles", "hints"):
            path = common.neetcode() / kind / f"{nc}.md"
            if path.exists():
                shutil.copy(path, folder / f"neetcode-{kind[:-1]}.md")
    if directory:
        source = common.openleetcode() / directory
        shutil.copy(source / "description.md", folder / "openleetcode-statement.md")
        shutil.copy(source / "python/solution_expected.py", folder / "solutions/openleetcode.py")
        shutil.copytree(source / "testcases", folder / "openleetcode-tests")
    return folder


def write_new(path: Path, text: str, made: list[str]) -> None:
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
        made.append(path.name)


def scaffold(pack: Path, slug: str) -> str:
    record = common.lcd().get(slug)
    if not record:
        raise SystemExit(f"{slug}: not in LeetCodeDataset; write its files by hand")
    site = common.neetcode_site().get(slug)
    sig = signature(record["starter_code"])
    title = site["problem"] if site else slug
    nc = neetcode_name(slug, title, sig["method"])
    directory = common.openleetcode_dirs().get(common.squash(slug))
    problem = pack / "problems" / slug
    made: list[str] = []
    write_new(problem / "meta.toml", meta_toml(record, site, sig), made)
    write_new(problem / "starter.py", header(sig) + "        pass\n", made)
    body = ast.parse(record["completion"]).body
    cls = next(n for n in body if isinstance(n, ast.ClassDef))
    method = next(n for n in cls.body if isinstance(n, ast.FunctionDef))
    code = "\n".join(ast.unparse(s) for s in method.body)
    indented = "".join(f"        {line}\n" for line in code.splitlines())
    write_new(problem / "reference.py", header(sig) + indented, made)
    if nc and (path := common.neetcode() / "hints" / f"{nc}.md").exists():
        write_new(problem / "hints.md", hints_markdown(path.read_text()), made)
    if nc and (path := common.neetcode() / "articles" / f"{nc}.md").exists():
        write_new(problem / "solution.md", article_markdown(path.read_text()), made)
    params = ", ".join(p["name"] for p in sig["params"])
    recipe = common.RECIPES / pack.name / f"{slug}.py"
    write_new(recipe, RECIPE.format(title=title, params=params), made)
    ruff = ROOT / "runtime/ruff/ruff"
    for name in ("starter.py", "reference.py"):
        if name in made and ruff.exists():
            subprocess.run([str(ruff), "format", "-q", str(problem / name)], check=False)
    folder = stage(slug, record, site, nc, directory)
    return f"wrote {', '.join(made) or 'nothing new'}; staged {folder.relative_to(ROOT)}"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("pack", help="the pack's name, under packs/")
    parser.add_argument("slugs", nargs="+", help="LeetCode slugs")
    args = parser.parse_args()
    pack = ROOT / "packs" / args.pack
    for slug in args.slugs:
        print(f"{slug}: {scaffold(pack, slug)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

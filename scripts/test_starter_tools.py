"""Tests of the starter pack's import script, and of every problem's `starter.py` and `reference.py`:
both parse, define the class, and give the method the parameters `meta.toml` names, in order.
That the pack's reference solutions pass, and that wrong ones do not, is tested through the judge
in crates/morecode-judge/tests/starter_pack.rs.

runtime/python/bin/python3 -I -B scripts/test_starter_tools.py
"""

import ast
import importlib.util
import json
import tempfile
import tomllib
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROBLEMS = ROOT / "packs/starter/problems"


def script(name: str):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts" / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


importer = script("import-openleetcode")


def signature_problems(problem: Path) -> list[str]:
    """What is wrong with `starter.py` and `reference.py` against `meta.toml`'s signature: a file
    that does not parse, a missing class or method, or parameters other than those named."""
    signature = tomllib.loads((problem / "meta.toml").read_text())["signature"]
    class_name = signature.get("class", "Solution")
    method = signature["method"]
    names = [param["name"] for param in signature["params"]]
    failures = []
    for file in ("starter.py", "reference.py"):
        try:
            tree = ast.parse((problem / file).read_text(), filename=file)
        except (OSError, SyntaxError, ValueError) as error:
            failures.append(f"{file}: {type(error).__name__}: {error}")
            continue
        classes = [
            node
            for node in tree.body
            if isinstance(node, ast.ClassDef) and node.name == class_name
        ]
        if not classes:
            failures.append(f"{file}: no class {class_name}")
            continue
        methods = [
            node
            for node in classes[-1].body
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
            and node.name == method
        ]
        if not methods:
            failures.append(f"{file}: class {class_name} has no method {method}")
            continue
        args = methods[-1].args
        found = [a.arg for a in args.posonlyargs + args.args][1:]
        if found != names or args.vararg or args.kwarg or args.kwonlyargs:
            failures.append(
                f"{file}: {method}'s parameters are {found}, meta.toml says {names}"
            )
    return failures


class Signatures(unittest.TestCase):
    def test_every_starter_and_reference_matches_its_signature(self):
        problems = sorted(p for p in PROBLEMS.iterdir() if p.is_dir())
        self.assertTrue(problems)
        failures = [
            f"{p.name}: {failure}"
            for p in problems
            for failure in signature_problems(p)
        ]
        self.assertEqual(failures, [])

    def test_a_broken_starter_is_caught(self):
        two_sum = PROBLEMS / "two-sum"
        starter = (two_sum / "starter.py").read_text()
        broken = {
            "a syntax error": starter.replace("pass", "return (", 1),
            "a renamed parameter": starter.replace("target", "goal"),
            "a missing parameter": starter.replace(", target: int", ""),
            "no method": starter.replace("def twoSum", "def two_sum"),
            "no class": starter.replace("class Solution", "class Answer"),
        }
        for what, source in broken.items():
            with self.subTest(what), tempfile.TemporaryDirectory() as tmp:
                problem = Path(tmp)
                for name in ("meta.toml", "reference.py"):
                    (problem / name).write_text((two_sum / name).read_text())
                (problem / "starter.py").write_text(source)
                self.assertNotEqual(source, starter)
                failures = signature_problems(problem)
                self.assertEqual(len(failures), 1, failures)
                self.assertTrue(failures[0].startswith("starter.py: "), failures)


class Importer(unittest.TestCase):
    def test_lines_are_the_arguments_then_the_result(self):
        case = importer.convert("[1, 2]\n3\n[0, 1]\n\n", 2)
        self.assertEqual(case, {"args": [[1, 2], 3], "expected": [0, 1]})
        with self.assertRaises(ValueError):
            importer.convert("[1, 2]\n3\n", 2)

    def test_the_large_case_is_the_one_in_the_pack(self):
        stored = max((PROBLEMS / "trapping-rain-water/tests").glob("*.json"))
        case = importer.large_trapping_case()
        self.assertEqual(len(case["args"][0]), 100_000)
        self.assertEqual(json.loads(stored.read_text()), case)


if __name__ == "__main__":
    unittest.main()

"""Tests of the starter pack's import script. That the pack's reference solutions pass, and that
wrong ones do not, is tested through the judge in crates/morecode-judge/tests/starter_pack.rs.

runtime/python/bin/python3 -I -B scripts/test_starter_tools.py
"""

import importlib.util
import json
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

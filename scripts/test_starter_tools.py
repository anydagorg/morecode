"""Tests of the starter pack's two scripts. check-starter.py is temporary; its tests go with it.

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
checker = script("check-starter")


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


class Checker(unittest.TestCase):
    def test_comparisons(self):
        unordered = {"kind": "unordered"}
        self.assertTrue(checker.matches(unordered, [2, 1], [1, 2]))
        self.assertFalse(checker.matches(unordered, [1, 1], [1, 2]))
        self.assertFalse(checker.matches(unordered, [["b", "a"]], [["a", "b"]]))
        nested = {"kind": "unordered-nested"}
        self.assertTrue(
            checker.matches(nested, [["b", "a"], ["c"]], [["c"], ["a", "b"]])
        )
        self.assertFalse(checker.matches(nested, [["a"], ["b"]], [["a", "b"]]))
        self.assertTrue(checker.matches({"kind": "float"}, 2.000001, 2.0))
        self.assertFalse(checker.matches({"kind": "float"}, 2.001, 2.0))
        self.assertFalse(checker.matches({}, [1, 2], [2, 1]))

    def test_trees_and_lists_round_trip(self):
        for ty, value in (
            ("TreeNode", [1, None, 2, 3]),
            ("ListNode", [1, 2]),
            ("TreeNode", []),
        ):
            self.assertEqual(checker.encode(ty, checker.decode(ty, value)), value)

    def test_remove_duplicates_needs_both_k_and_the_prefix(self):
        check = checker.load(PROBLEMS / "remove-duplicates-from-sorted-array/check.py")[
            "check"
        ]
        self.assertIsNone(check([[1, 1, 2]], [[1, 2, 9]], 2, [1, 2]))
        self.assertIn("k = 3", check([[1, 1, 2]], [[1, 2, 2]], 3, [1, 2]))
        self.assertIn("nums[1]", check([[1, 1, 2]], [[1, 1, 2]], 2, [1, 2]))
        self.assertIsNotNone(check([[1, 1, 2]], [[1]], 2, [1, 2]))
        self.assertIsNotNone(check([[1, 1, 2]], [[1, 2]], None, [1, 2]))

    def test_a_wrong_solution_fails(self):
        wrong = {
            "two-sum": "def twoSum(self, nums, target): return [0, 0]",
            "sort-colors": "def sortColors(self, nums): pass",
            "remove-duplicates-from-sorted-array": "def removeDuplicates(self, nums): return 1",
            "merge-two-sorted-lists": "def mergeTwoLists(self, list1, list2): return list1",
            "median-of-two-sorted-arrays": (
                "def findMedianSortedArrays(self, nums1, nums2): return 0.0"
            ),
        }
        for slug, method in wrong.items():
            with self.subTest(slug):
                source = f"class Solution:\n    {method}\n"
                self.assertTrue(checker.check_problem(PROBLEMS / slug, source))


if __name__ == "__main__":
    unittest.main()

"""Tests of the content tools; none of them needs the network or the upstream sources.

runtime/python/bin/python3 -I -B scripts/content/test_content_tools.py
"""

import sys
import types
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import build_cases
import common
import scaffold

LCD_TEST = """
def check(candidate):
    assert candidate(nums = [3, 3],target = 6) == [0, 1]
    assert candidate(head = list_node([1, None]), s = "a, b") == None
    assert candidate(root = tree_node([1, None, 2]), grid = [['1', '0'], ['0', '1']]) == True
    assert candidate(x = -5, flag = False, f = 2.5) == 1
    assert is_same_list(candidate(l = list_node([])), list_node([]))
"""


def recipe(**fields):
    module = types.SimpleNamespace(
        EXAMPLES=[[[1, 2]]], valid=lambda nums: len(nums) <= 3, large=lambda rng: iter([[[9]]])
    )
    for name, value in fields.items():
        setattr(module, name, value)
    return module


class LeetCodeDatasetInputs(unittest.TestCase):
    def test_keyword_calls_become_json_arguments_in_order(self):
        self.assertEqual(
            common.lcd_inputs(LCD_TEST),
            [
                [[3, 3], 6],
                [[1, None], "a, b"],
                [[1, None, 2], [["1", "0"], ["0", "1"]]],
                [-5, False, 2.5],
                [[]],
            ],
        )

    def test_an_unknown_helper_drops_only_that_call(self):
        text = "def check(candidate):\n    assert candidate(a = foo(1)) == 1\n    assert candidate(a = 2) == 2\n"
        self.assertEqual(common.lcd_inputs(text), [[2]])


class Collect(unittest.TestCase):
    def test_invalid_repeated_and_malformed_inputs_are_dropped_in_order(self):
        upstream = {
            "openleetcode": [[[1, 2]], [[5]]],
            "lcd": [[[1, 2, 3, 4]], [[5]], [["x"]], [[6]], [[1, 2, 3]]],
        }
        found = build_cases.collect(recipe(), ["list[int]"], upstream, "demo")
        self.assertEqual(
            found.inputs,
            [
                ("example", [[1, 2]]),
                ("openleetcode", [[5]]),
                ("lcd", [[6]]),
                ("lcd", [[1, 2, 3]]),
                ("large", [[9]]),
            ],
        )
        self.assertEqual((found.invalid, found.duplicate, found.malformed), (1, 2, 1))

    def test_the_cap_spreads_over_sizes_and_is_deterministic(self):
        lcd = [[[i] * (i % 3 + 1)] for i in range(100)]
        r = recipe(LIMIT=5, valid=lambda nums: True)
        first = build_cases.collect(r, ["list[int]"], {"lcd": lcd}, "demo")
        again = build_cases.collect(r, ["list[int]"], {"lcd": list(reversed(lcd))}, "demo")
        self.assertEqual(first.inputs, again.inputs)
        imported = [args for label, args in first.inputs if label == "lcd"]
        self.assertEqual(len(imported), 5)
        self.assertEqual(len(imported[0][0]), 1)
        self.assertEqual(len(imported[-1][0]), 3)

    def test_a_bad_example_or_a_missing_large_case_is_an_error(self):
        with self.assertRaisesRegex(build_cases.BuildError, "fails valid"):
            build_cases.collect(recipe(EXAMPLES=[[[1, 2, 3, 4]]]), ["list[int]"], {}, "demo")
        with self.assertRaisesRegex(build_cases.BuildError, "large"):
            build_cases.collect(recipe(large=lambda rng: iter([])), ["list[int]"], {}, "demo")

    def test_values_are_made_canonical(self):
        r = recipe(EXAMPLES=[[[1, 2, None]]], valid=lambda root: True)
        found = build_cases.collect(r, ["TreeNode"], {}, "demo")
        self.assertEqual(found.inputs[0], ("example", [[1, 2]]))

    def test_spread(self):
        self.assertEqual(build_cases.spread(list(range(10)), 3), [0, 4, 9])
        self.assertEqual(build_cases.spread([1, 2], 5), [1, 2])


class CrossCheck(unittest.TestCase):
    meta = {"signature": {"params": [{"name": "nums", "type": "list[int]"}]}}

    def test_one_disagreement_fails_and_names_the_case(self):
        inputs, expected = [[[1]], [[2]]], [1, 2]
        results = {
            "lcd": [{"output": 1}, {"output": 2}],
            "neetcode": [{"output": 1}, {"output": 3}],
        }
        agreed, errors = build_cases.cross_check(
            self.meta, recipe(), None, inputs, expected, results
        )
        self.assertEqual(agreed, ["lcd"])
        self.assertEqual(len(errors), 1)
        self.assertIn("case 2: got 3, expected 2", errors[0])

    def test_skip_and_no_independent_solution(self):
        results = {"lcd": [{"error": "ValueError: no"}]}
        agreed, errors = build_cases.cross_check(
            self.meta, recipe(SKIP={"lcd": "wrong upstream"}), None, [[[1]]], [1], results
        )
        self.assertEqual((agreed, len(errors)), ([], 1))
        self.assertIn("ALTERNATIVE", errors[0])

    def test_checkers_apply(self):
        meta = {
            "signature": {"params": [{"name": "nums", "type": "list[int]"}]},
            "checker": {"kind": "in-place", "arg": "nums"},
        }
        ok = {"output": None, "after": [[1, 2]]}
        self.assertIsNone(build_cases.agrees(meta, None, [[2, 1]], [1, 2], ok))
        unordered = {"signature": self.meta["signature"], "checker": {"kind": "unordered"}}
        self.assertIsNone(build_cases.agrees(unordered, None, [[]], [1, 2], {"output": [2, 1]}))


class Runner(unittest.TestCase):
    meta = {
        "signature": {"method": "f", "returns": "int", "params": [{"name": "x", "type": "int"}]}
    }

    def test_prints_do_not_reach_the_results(self):
        source = (
            "print('at import')\n"
            "class Solution:\n"
            "    def f(self, x):\n"
            "        print('debug', x)\n"
            "        return x * 2\n"
        )
        got = build_cases.run(source, self.meta, [[1], [2]], sandbox=False)
        self.assertEqual(got, [{"output": 2, "after": None}, {"output": 4, "after": None}])

    def test_openleetcode_node_modules_import(self):
        source = "from treenode import TreeNode\nclass Solution:\n    def f(self, x):\n        return x\n"
        self.assertEqual(build_cases.run(source, self.meta, [[3]], sandbox=False)[0]["output"], 3)

    def test_cached_recursion_goes_as_deep_as_in_the_judge(self):
        # The C `functools.cache` fails near 3,300 levels; the judge's harness replaces it.
        source = (
            "class Solution:\n"
            "    def f(self, x):\n"
            "        @cache\n"
            "        def down(i):\n"
            "            return 0 if i == 0 else down(i - 1) + 1\n"
            "        @functools.lru_cache(maxsize=None)\n"
            "        def also(i):\n"
            "            return 0 if i == 0 else also(i - 1) + 1\n"
            "        return down(x) + also(x)\n"
        )
        got = build_cases.run(source, self.meta, [[20_000]], sandbox=False)
        self.assertEqual(got, [{"output": 40_000, "after": None}])


class DesignRoundTripAndNodes(unittest.TestCase):
    design = {
        "signature": {"class": "Bag", "method": "__init__", "params": [], "returns": "None"},
        "design": {
            "methods": [
                {"name": "add", "params": [{"name": "x", "type": "int"}], "returns": "None"},
                {"name": "mean", "returns": "float"},
            ]
        },
    }
    round_trip = {
        "signature": {
            "method": "pack",
            "returns": "str",
            "params": [{"name": "strs", "type": "list[str]"}],
        },
        "round_trip": {"decode": "unpack"},
    }

    @staticmethod
    def method(returns: str, *params: tuple[str, str]) -> dict:
        return {
            "signature": {
                "method": "f",
                "returns": returns,
                "params": [{"name": n, "type": t} for n, t in params],
            }
        }

    def test_calls_are_canonical_and_checked_against_the_methods(self):
        r = recipe(EXAMPLES=[[[["add", 1], ["mean"]]]], valid=lambda calls: True)
        r.large = lambda rng: iter([[[["add", 2]]]])
        found = build_cases.collect(r, common.arg_types(self.design), {}, "demo")
        self.assertEqual([args for _, args in found.inputs][0], [[["add", 1], ["mean"]]])
        calls = common.arg_types(self.design)[0]
        for bad in ([["drop"]], [["add"]], [["add", "x"]]):
            with self.assertRaises(TypeError):
                common.canonical(calls, bad)

    def test_node_identity_values_are_canonical(self):
        acyclic = {"values": [1, 2], "pos": -1}
        self.assertEqual(common.canonical("CyclicListNode", acyclic), [1, 2])
        cyclic = {"pos": 0, "values": [1, 2]}
        self.assertEqual(
            list(common.canonical("CyclicListNode", cyclic).items()),
            [("values", [1, 2]), ("pos", 0)],
        )
        self.assertEqual(common.canonical("GraphNode", [[2], [1]]), [[2], [1]])
        self.assertEqual(common.canonical("TreeNode in root", 5), 5)
        for ty, bad in (
            ("CyclicListNode", {"values": [1], "pos": 1}),
            ("GraphNode", [[2]]),
            ("RandomListNode", [[1, 1]]),
        ):
            with self.assertRaises(TypeError):
                common.canonical(ty, bad)

    def test_a_design_case_is_one_instance_and_its_calls(self):
        source = (
            "class Bag:\n"
            "    def __init__(self):\n        self.items = []\n"
            "    def add(self, x):\n        self.items.append(x)\n        return 'ignored'\n"
            "    def mean(self):\n        return sum(self.items) // len(self.items)\n"
        )
        inputs = [[[["add", 2], ["add", 4], ["mean"]]], [[["mean"]]]]
        first, second = build_cases.run(source, self.design, inputs, sandbox=False)
        self.assertEqual(first["output"], [None, None, 3.0])
        self.assertIn("ZeroDivisionError", second["error"])

    def test_a_round_trip_decodes_with_another_instance(self):
        source = (
            "class Solution:\n"
            "    def pack(self, strs):\n        self.kept = strs\n        return ''\n"
            "    def unpack(self, data):\n        return getattr(self, 'kept', [])\n"
        )
        got = build_cases.run(source, self.round_trip, [[["a"]]], sandbox=False)
        self.assertEqual(got[0]["output"], [])
        with self.assertRaisesRegex(build_cases.BuildError, "did not give it back"):
            build_cases.expected_of(self.round_trip, recipe(), [["a"]], got[0])
        right = {"output": ["a"], "after": None}
        self.assertEqual(build_cases.expected_of(self.round_trip, recipe(), [["a"]], right), ["a"])

    def test_node_identity_runs_as_in_the_judge(self):
        meta = self.method("TreeNode in root", ("root", "TreeNode"), ("p", "TreeNode in root"))
        source = "class Solution:\n    def f(self, root, p):\n        return p\n"
        self.assertEqual(build_cases.run(source, meta, [[[2, 1, 3], 3]], False)[0]["output"], 3)
        source = "class Solution:\n    def f(self, root, p):\n        return TreeNode(p.val)\n"
        got = build_cases.run(source, meta, [[[2, 1, 3], 3]], False)[0]
        self.assertIn("not a node of the tree", got["error"])

        meta = self.method("GraphNode", ("node", "GraphNode"))
        source = "class Solution:\n    def f(self, node):\n        return node\n"
        got = build_cases.run(source, meta, [[[[2], [1]]]], False)[0]
        self.assertIn("shares nodes", got["error"])
        source = (
            "class Solution:\n"
            "    def f(self, node):\n"
            "        a, b = Node(1), Node(2)\n"
            "        a.neighbors, b.neighbors = [b], [a]\n"
            "        return a\n"
        )
        got = build_cases.run(source, meta, [[[[2], [1]]]], False)[0]
        self.assertEqual(got["output"], [[2], [1]])


class Statements(unittest.TestCase):
    def test_the_longest_shared_run_of_words(self):
        ours = "Return true if a value appears twice; otherwise false."
        theirs = "Given nums, return true if any value appears at least twice."
        self.assertEqual(build_cases.shared_run(ours, theirs), ["return", "true", "if"])

    def test_the_examples_layout_is_not_prose(self):
        ours = "Add them.\n\n**Example 1**\n\n```\nInput: a = 1, b = 2\nOutput: 3\n```\n"
        theirs = "Sum them.\nExample 1:\nInput: a = 1, b = 2\nOutput: 3\nExample 2:\nInput: a = 2\n"
        self.assertEqual(build_cases.shared_run(ours, theirs), ["them"])


class Scaffold(unittest.TestCase):
    def test_signatures_become_pack_types(self):
        code = (
            "class Solution:\n"
            "    def f(self, a: List[List[int]], b: Optional[TreeNode], c: List[Optional[ListNode]],"
            " d: str) -> Optional[ListNode]:\n        "
        )
        self.assertEqual(
            scaffold.signature(code),
            {
                "class": "Solution",
                "method": "f",
                "params": [
                    {"name": "a", "type": "list[list[int]]"},
                    {"name": "b", "type": "TreeNode"},
                    {"name": "c", "type": "list[ListNode]"},
                    {"name": "d", "type": "str"},
                ],
                "returns": "ListNode",
            },
        )
        with self.assertRaises(ValueError):
            scaffold.signature(
                "class Solution:\n    def f(self, a: Dict[int, int]) -> int:\n        "
            )

    def test_the_header_annotates_nodes_as_strings(self):
        sig = {
            "class": "Solution",
            "method": "f",
            "params": [{"name": "h", "type": "ListNode"}],
            "returns": "int",
        }
        text = scaffold.header(sig)
        self.assertIn("# class ListNode:", text)
        self.assertIn('def f(self, h: "ListNode | None") -> int:', text)

    def test_hints_become_numbered_sections(self):
        source = (
            '<details class="hint-accordion"><summary>Recommended Time &amp; Space Complexity</summary>'
            "<p>Aim for <code>O(n)</code>.</p></details>"
            "<details><summary>Hint 1</summary>\n<p>\n Use a <b>set</b> &amp; win.\n</p></details>"
        )
        self.assertEqual(
            scaffold.hints_markdown(source),
            "## Hint 1\n\nAim for this: Aim for `O(n)`.\n\n## Hint 2\n\nUse a set & win.\n",
        )

    def test_articles_keep_only_python(self):
        source = (
            "## Prerequisites\n\n- sets\n\n## 1. Hash Set\n\n::tabs-start\n\n```python\nx = 1\n```\n\n"
            "```java\nint x;\n```\n\n::tabs-end\n\n## 2. Other\n\n::tabs-start\n```cpp\nint y;\n```\n::tabs-end\n"
        )
        self.assertEqual(
            scaffold.article_markdown(source),
            "## Hash Set\n\n```python\nx = 1\n```\n\n## Other\n\n"
            "<!-- convert to Python -->\n```python\nint y;\n```\n",
        )


if __name__ == "__main__":
    unittest.main()

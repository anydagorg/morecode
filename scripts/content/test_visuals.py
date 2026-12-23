"""Tests of scripts/content/visuals.py and build_visuals.py, which record a wiki's visuals.

runtime/python/bin/python3 -I -B scripts/content/test_visuals.py
"""

import itertools
import json
import random
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))

import build_visuals
import common
import visuals

TOTAL = """
    from visuals import array, play, show

    def total(nums):
        best = 0
        for i, x in enumerate(nums):
            before = best  # hide
            best += x
            show(f"{before} + {x} = {best}.", array(nums, now=i), best=best)
        return best

    show(f"The sum is {play(total, [3, 1, 2])}.", array([3, 1, 2]))
"""


def record(source):
    return visuals.record(textwrap.dedent(source), "source.py")


class Recording(unittest.TestCase):
    def wrong(self, source, reason):
        with self.assertRaisesRegex(visuals.VisualError, reason):
            record(source)

    def test_shows_the_code_without_what_only_records_it(self):
        visual = record(TOTAL)
        self.assertEqual(
            visual["code"],
            "def total(nums):\n    best = 0\n    for i, x in enumerate(nums):\n"
            "        best += x\n    return best",
        )
        self.assertEqual(
            [step["say"] for step in visual["steps"]],
            ["0 + 3 = 3.", "3 + 1 = 4.", "4 + 2 = 6.", "The sum is 6."],
        )

    def test_marks_the_lines_that_ran_since_the_step_before(self):
        self.assertEqual(
            [step["lines"] for step in record(TOTAL)["steps"]], [[2, 3, 4], [3, 4], [3, 4], [5]]
        )

    def test_a_step_keeps_the_picture_of_its_moment(self):
        visual = record("""
            from visuals import array, play, show

            def fill(cells):
                for i in range(2):
                    cells[i] = i
                    show("Fill.", array(cells))

            play(fill, [None, None])
        """)
        self.assertEqual(
            [step["picture"]["cells"] for step in visual["steps"]], [["0", "None"], ["0", "1"]]
        )

    def test_at_marks_lines_that_run_before_the_next_step_only(self):
        source = """
            from visuals import array, play, show

            def double(x):
                show("First.", array([x]), at="{at}")
                y = x + x
                show("Then.", array([y]))
                return y

            play(double, 2)
        """
        self.assertEqual(record(source.format(at="y = "))["steps"][0]["lines"], [2])
        self.wrong(source.format(at="return"), "step 1 marks line 3 .*runs neither")
        self.wrong(source.format(at="x"), "lines 1, 2 of the code shown; it must name one")
        self.wrong(source.format(at="z ="), "no line of the code shown")

    def test_the_code_shown_must_work_by_itself(self):
        source = """
            from visuals import array, play, show

            def double(x):
                y = x + x{hide}
                z = y
                show("Twice.", array([z]))
                return z

            play(double, 2)
        """
        self.assertIn("y = x + x", record(source.format(hide=""))["code"])
        self.wrong(source.format(hide="  # hide"), "does not run without the lines left out")
        self.wrong(
            """
            from visuals import array, play, show

            def double(x):
                x = x + x  # hide
                y = x
                show("Twice.", array([y]))
                return y

            play(double, 2)
            """,
            "gives another answer",
        )

    def test_waiting_calls_are_those_that_have_not_returned(self):
        visual = record("""
            from visuals import array, play, show, waiting

            def down(n):
                if n == 0:
                    show("The last one.", array(waiting()))
                    return 0
                down(n - 1)
                show(f"Back in `{n}`.", array(waiting()), at="return n")
                return n

            play(down, 2)
        """)
        self.assertEqual(
            [step["picture"]["cells"] for step in visual["steps"]],
            [["2", "1", "0"], ["2", "1"], ["2"]],
        )

    def test_a_source_has_one_visual(self):
        self.wrong("x = 1", "none of play")
        self.wrong(
            """
            from visuals import array, column, still

            for _ in range(2):
                still("One.", column(array([1])))
            """,
            r"one play\(\.\.\.\) or one still",
        )
        self.wrong(
            "from visuals import array, show\nshow('No.', array([1]))", r"given to play\(\.\.\.\)"
        )


class Trees(unittest.TestCase):
    def test_an_edge_takes_the_mark_of_its_child_and_a_wrong_name_is_said(self):
        tree = visuals.tree([2, 1, 3])
        self.assertEqual(
            tree.draw(now=1, done=[3])["marks"], {"1": "now", "3": "done", "2-1": "open", "2-3": "done"}
        )
        with self.assertRaisesRegex(visuals.VisualError, "no node 4"):
            tree.draw(now=4)
        with self.assertRaisesRegex(visuals.VisualError, "no edge joins 1 and 3"):
            tree.draw(now=(1, 3))

    def test_a_layout_has_children_on_their_sides_and_room_between_nodes(self):
        rng = random.Random(7)
        for _ in range(300):
            values = [rng.randrange(5)]
            values += [rng.choice([None, rng.randrange(5)]) for _ in range(rng.randrange(20))]
            tree = visuals.tree(values)
            places = {id(node): tree.places[id(node)] for node in tree}
            for node in tree:
                x, y = places[id(node)]
                if node.left:
                    self.assertLess(places[id(node.left)][0], x, values)
                    self.assertEqual(places[id(node.left)][1], y + 1)
                if node.right:
                    self.assertGreater(places[id(node.right)][0], x, values)
            rows = {}
            for x, y in places.values():
                rows.setdefault(y, []).append(x)
            for row in rows.values():
                row.sort()
                for a, b in itertools.pairwise(row):
                    self.assertGreaterEqual(round(b - a, 2), 0.99, values)
            ids = [node["id"] for node in tree.nodes]
            self.assertEqual(len(ids), len(set(ids)), values)


class Links(unittest.TestCase):
    def test_each_step_takes_its_edges_from_next(self):
        rng = random.Random(11)
        for _ in range(300):
            heads = [visuals.linked(range(rng.randrange(6))) for _ in range(rng.randrange(1, 3))]
            drawing = visuals.lists(*heads)
            order = list(drawing)
            before = drawing.draw()
            for node in order:
                node.next = rng.choice([None, *(other for other in order if other is not node)])
            after = drawing.draw()
            self.assertEqual(after["nodes"], before["nodes"])
            self.assertTrue(after["directed"])
            self.assertEqual(
                [(edge["from"], edge["to"]) for edge in after["edges"]],
                [(drawing.key(node), drawing.key(node.next)) for node in order if node.next],
            )

    def test_pointers_are_written_beside_their_nodes(self):
        head = visuals.linked([1, 2])
        drawing = visuals.lists(head)
        picture = drawing.draw(labels={head: "head"}, prev=None, curr=head, slow=head.next)
        self.assertEqual(picture["labels"], {"1": "head curr", "2": "slow"})

    def test_nodes_do_not_appear(self):
        head = visuals.linked([1, 2])
        drawing = visuals.lists(head)
        new = visuals.ListNode(3)
        with self.assertRaisesRegex(visuals.VisualError, "nodes cannot appear"):
            drawing.draw(curr=new)
        head.next.next = new
        with self.assertRaisesRegex(visuals.VisualError, "nodes cannot appear"):
            drawing.draw()

    def test_a_node_two_lists_reach_is_drawn_once(self):
        a, b = visuals.linked([1, 2, 3]), visuals.linked([4])
        b.next = a.next
        a.next.next.next = a
        drawing = visuals.lists(a, b, None)
        self.assertEqual(
            [(node["id"], node["x"], node["y"]) for node in drawing.draw()["nodes"]],
            [("1", 0, 0), ("2", 1, 0), ("3", 2, 0), ("4", 0, 1)],
        )

    def test_columns_place_the_nodes(self):
        a, b = visuals.linked([1, 3]), visuals.linked([2])
        drawing = visuals.lists(a, b, columns=[[0, 2], [1]])
        self.assertEqual([node["x"] for node in drawing.draw()["nodes"]], [0, 2, 1])
        with self.assertRaisesRegex(visuals.VisualError, "1 rows for 2 lists"):
            visuals.lists(a, b, columns=[[0, 2]])
        with self.assertRaisesRegex(visuals.VisualError, "1 for the 2 nodes of row 0"):
            visuals.lists(a, columns=[[0]])


class Documentation(unittest.TestCase):
    def test_the_example_records_the_data_shown(self):
        document = (common.ROOT / "docs/architecture/content.md").read_text(encoding="utf-8")
        section = document.split("\n### Visuals\n")[1]
        data, source = (
            section.split(f"```{language}\n")[1].split("```")[0] for language in ("json", "python")
        )
        shown, recorded = json.loads(data), record(source)
        self.assertEqual(shown["code"], recorded["code"])
        self.assertEqual(shown["steps"], recorded["steps"][: len(shown["steps"])])


MISS = """
    from visuals import at, go, scene, step

    s = scene(wide=(680, 250), narrow=(340, 330))
    s.part("app", "server", (120, 120), (170, 50), name="Server")
    s.part("db", "database", at(520, 180, 0.5), (264, 230))
    s.wire("read", "app", "db", shift=10, narrow={"bend": 146})
    step("It asks.", s.draw(now="read", moves=[go("-read", tag="row")]))
"""


class Systems(unittest.TestCase):
    def wrong(self, source, reason):
        with self.assertRaisesRegex(visuals.VisualError, reason):
            record(source)

    def test_steps_without_code_are_an_animation(self):
        visual = record(MISS)
        self.assertEqual(list(visual), ["steps"])
        [step] = visual["steps"]
        self.assertEqual(list(step), ["say", "picture"])
        picture = step["picture"]
        self.assertEqual(picture["marks"], {"read": "now"})
        self.assertEqual(
            picture["moves"], [{"along": [{"wire": "read", "back": True}], "tag": "row"}]
        )
        self.assertNotIn("badges", picture)

    def test_a_wire_goes_between_the_sides_that_face_each_other(self):
        picture = record(MISS)["steps"][0]["picture"]
        points = {
            name: [(p["x"], p["y"]) for p in picture[name]["routes"]["read"]["points"]]
            for name in ("wide", "narrow")
        }
        # From past the server's right side to before the smaller database's left one.
        self.assertEqual(points["wide"], [(154, 130), (326.5, 130), (326.5, 180), (499, 180)])
        # Down, from under the server's name, turning where it is told to.
        self.assertEqual(points["narrow"], [(170, 108), (170, 146), (264, 146), (264, 191)])

    def test_what_is_not_there_is_named(self):
        self.wrong(MISS.replace('"database"', '"robot"'), "no icon 'robot'")
        self.wrong(MISS.replace('"app", "db"', '"app", "dc"'), "names dc, which is no part")
        self.wrong(MISS.replace('now="read"', 'now="reads"'), "no part or wire reads")
        self.wrong(MISS.replace(", (264, 230)", ""), "db has no narrow place")

    def test_a_source_is_of_one_kind(self):
        self.wrong(MISS + "    from visuals import still\n    still('A', s)\n", "one play")
        self.wrong(TOTAL + MISS, "neither play")

    def test_records_name_the_column_looked_at(self):
        picture = visuals.records(["a", "b"], [[1, 2]], focus="b", bad=0, notes={0: "gone"})
        self.assertEqual(
            picture,
            {
                "kind": "records",
                "cols": ["a", "b"],
                "rows": [["1", "2"]],
                "marks": {"0": "bad"},
                "notes": {"0": "gone"},
                "focus": 1,
            },
        )

    def test_a_key_of_a_ring_belongs_to_the_first_server_clockwise(self):
        servers = visuals.ring(("a1", "a", 10), ("b1", "b", 40), ("a2", "a", 80))
        self.assertEqual([servers.owner(key) for key in (10, 11, 40, 81)], ["a1", "b1", "b1", "a1"])
        self.assertEqual(servers.owner(11, without=["b1"]), "a2")
        picture = servers.draw(keys=[5, (90, servers.at("a1"))], arcs=[(80, 10, "now")], now="a1")
        self.assertEqual(picture["keys"], [{"at": 5}, {"at": 90, "to": 10}])
        self.assertEqual(picture["arcs"], [{"from": 80, "to": 10, "mark": "now"}])
        self.assertEqual(picture["marks"], {"a1": "now"})
        self.assertNotIn("gone", picture)

    def test_a_curve_is_cut_where_it_leaves_at_the_top(self):
        picture = visuals.curves(
            ("items", 20), ("steps", 100), {"n²": lambda n: n * n, "n": lambda n: n}, bad="n²"
        )
        steep, straight = picture["lines"]
        self.assertEqual(steep["points"][-1], {"x": 10, "y": 100})
        self.assertEqual((steep["mark"], len(steep["points"])), ("bad", 41))
        self.assertEqual(straight, {"name": "n", "points": [{"x": 0, "y": 0}, {"x": 20, "y": 20}]})


class Building(unittest.TestCase):
    def test_check_finds_what_is_stale_what_is_wrong_and_what_has_no_source(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source, target = root / "content/p/wiki", root / "packs/p/wiki/visuals"
            source.mkdir(parents=True)
            target.mkdir(parents=True)
            (source / "total.py").write_text(textwrap.dedent(TOTAL))
            with (
                mock.patch.object(build_visuals.common, "ROOT", root),
                mock.patch.object(build_visuals.common, "RECIPES", root / "content"),
            ):
                self.assertEqual(build_visuals.packs(), ["p"])
                self.assertRegex(build_visuals.stale("p")[0], "run build_visuals.py p total")
                (target / "total.json").write_text(build_visuals.build("p", "total"))
                self.assertEqual(build_visuals.stale("p"), [])
                (target / "other.json").write_text("{}")
                (source / "total.py").write_text("1 / 0")
                self.assertEqual(
                    build_visuals.stale("p"),
                    [
                        "packs/p/wiki/visuals/other.json: has no source in content/p/wiki",
                        "p/total: ZeroDivisionError: division by zero",
                    ],
                )


if __name__ == "__main__":
    unittest.main()

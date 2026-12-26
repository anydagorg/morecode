"""What a wiki visual's source uses: it runs the algorithm it explains, and records its steps.

A source, `content/<pack>/wiki/<name>.py`, is a Python function with `show(...)` where a step is:

    from visuals import array, play, show

    def longest(s):
        seen = set()
        left = best = 0
        for right, ch in enumerate(s):
            while ch in seen:
                seen.remove(s[left])
                left += 1
            seen.add(ch)
            best = max(best, right - left + 1)
            show(f"Take in `{ch}`.", array(s, window=(left, right), left=left, right=right), best=best)
        return best

    play(longest, "abcbad")

The picture and the caption are made from the variables of the run, and the lines a step marks are
those that ran, so neither can disagree with the code. `build_visuals.py` writes the steps as plain
data into the pack; the app never runs a source. See docs/architecture/content.md, "Visuals".

A picture of a system has no code. Its source says where things are, and then its steps, or puts it
in a still:

    from visuals import go, scene, step

    s = scene(wide=(680, 160), narrow=(340, 240))
    s.part("app", "server", (120, 60), (60, 60), name="Server")
    s.part("db", "database", (560, 60), (280, 160), name="Database")
    s.wire("read", "app", "db")
    step("The server needs a row.", s.draw())
    step("It reads the **database**.", s.draw(now="read", moves=[go("read", tag="row?")]))
"""

import ast
import copy
import heapq
import inspect
import linecache
import math
import pickle
import sys
from collections import Counter

SHOW = "show"
HIDE = "# hide"


class VisualError(Exception):
    """What is wrong with a source, in words for its author."""


# ---------------------------------------------------------------- the pictures


def text(value) -> str:
    """A value as a cell shows it."""
    if isinstance(value, float) and math.isinf(value):
        return "∞" if value > 0 else "-∞"
    return str(value)


def _cell(value) -> str | None:
    return None if value is None else text(value)


def _key(of) -> str:
    """The key of a cell: its index, or `row,column`."""
    return ",".join(map(str, of)) if isinstance(of, tuple) else str(of)


def _marks(key, now, open, done, bad) -> dict:
    """`marks` from what each argument names: one thing, or a list or set of them. A later one wins,
    as an answer does over what led to it."""
    marks = {}
    for mark, things in (("open", open), ("now", now), ("done", done), ("bad", bad)):
        if things is None:
            continue
        many = isinstance(things, (list, set, frozenset, dict, range))
        for thing in things if many else [things]:
            marks[key(thing)] = mark
    return dict(sorted(marks.items()))


def _picture(kind: str, **fields) -> dict:
    """Leaves out what is empty; a reader of the data takes it as such."""
    optional = (
        *("window", "pointers", "marks", "arrows", "labels", "calls", "directed"),
        *("narrow", "wires", "filled", "badges", "values", "back", "hidden", "moves", "notes"),
        *("keys", "arcs", "gone", "title", "note"),
        *("equal", "groups", "points", "lines", "areas", "signs"),
    )
    kept = {
        k: v for k, v in fields.items() if k not in optional or (v or (k == "calls" and v == []))
    }
    return {"kind": kind, **kept}


def array(cells, window=None, broken=False, now=None, open=None, done=None, bad=None, **pointers):
    """Cells in a row. `window` is (first, last), both included, and is not drawn when `last` is
    before `first`; `broken` draws it in red. Every other name is a pointer to an index, left out
    when None. `now`, `open`, `done` and `bad` each take an index or a list of them."""
    frame = None
    if window is not None and window[0] <= window[1]:
        frame = {"first": window[0], "last": window[1]} | ({"broken": True} if broken else {})
    return _picture(
        "array",
        cells=[text(cell) for cell in cells],
        window=frame,
        pointers={name: at for name, at in pointers.items() if at is not None},
        marks=_marks(_key, now, open, done, bad),
    )


def _arrows(arrows) -> list[dict]:
    """Each arrow is (from, to), then optionally its label, then its mark; None for neither."""
    found = []
    for source, target, *rest in arrows:
        label, mark = [*rest, None, None][:2]
        arrow = {"from": _key(source), "to": _key(target)}
        if label is not None:
            arrow["label"] = text(label)
        if mark is not None:
            arrow["mark"] = mark
        found.append(arrow)
    return found


def row(
    cells, top, below, names=None, filled=None, arrows=(), now=None, open=None, done=None, bad=None
):
    """A table of one row. `top` says what the values are and `below` what the names under them are
    (0, 1, 2, … without `names`). Cells after the index `filled` are not filled in yet, and so is a
    None. `arrows` are (from, to, label, mark)."""
    values = list(cells)
    if filled is not None:
        values = [value if i <= filled else None for i, value in enumerate(values)]
    return _picture(
        "row",
        cells=[_cell(value) for value in values],
        names=[text(name) for name in (range(len(values)) if names is None else names)],
        top=top,
        below=below,
        marks=_marks(_key, now, open, done, bad),
        arrows=_arrows(arrows),
    )


def table(cells, rows, cols, filled=None, arrows=(), now=None, open=None, done=None, bad=None):
    """A table of two sides. `rows` and `cols` name them, "" for the row or column of the base case.
    `filled` is the (row, column) filled in last, going row by row: what comes after it is blank,
    but for the base case. A None is blank too. A cell is (row, column), and `arrows` are
    (from, to, None, mark)."""
    rows, cols = [text(name) for name in rows], [text(name) for name in cols]

    def value(i, j, of):
        blank = filled is not None and (i, j) > filled and rows[i] and cols[j]
        return None if blank else _cell(of)

    return _picture(
        "table",
        rows=rows,
        cols=cols,
        cells=[[value(i, j, of) for j, of in enumerate(line)] for i, line in enumerate(cells)],
        marks=_marks(_key, now, open, done, bad),
        arrows=_arrows(arrows),
    )


class Node:
    """A tree node, as a solution gets it."""

    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def _from_levels(values) -> Node | None:
    """A tree from its level order, as a case file writes it: None for a missing child."""
    values = list(values)
    if not values or values[0] is None:
        return None
    root = Node(values[0])
    waiting, at = [root], 1
    while waiting and at < len(values):
        node = waiting.pop(0)
        for side in ("left", "right"):
            if at < len(values) and values[at] is not None:
                child = Node(values[at])
                setattr(node, side, child)
                waiting.append(child)
            at += 1
    return root


def _names(values: list[str]) -> list[str]:
    """An id for each node: its value, where all of them can be ids and no two are the same."""
    plain = all(name.replace("_", "a").isalnum() and name.isascii() for name in values)
    unique = plain and max(Counter(values).values(), default=0) == 1
    return values if unique else [f"n{i}" for i in range(len(values))]


class Drawing:
    """Nodes and edges in their places; `draw` is a picture of them at one moment."""

    def __init__(self, nodes: list[dict], edges: list[tuple[str, str]], directed: bool):
        self.nodes = nodes
        self.edges = edges
        self.directed = directed
        self.ids = {node["id"] for node in nodes}

    def key(self, of) -> str:
        """A node, by its name, or an edge, by its two nodes. The order says which of two opposite
        edges; where there is one, either order names it."""
        if isinstance(of, tuple):
            a, b = map(self.key, of)
            for one in ((a, b), (b, a)):
                if one in self.edges:
                    return "-".join(one)
            raise VisualError(f"no edge joins {a} and {b}")
        name = text(of)
        if name not in self.ids:
            raise VisualError(f"there is no node {name}")
        return name

    def draw(self, now=None, open=None, done=None, bad=None, labels=None, calls=None):
        """`now`, `open`, `done` and `bad` each take a node, an edge as a tuple of its two nodes, or
        a list of them. `labels` is the text beside each node or edge. `calls` are the calls that
        wait for an answer, the first one first."""
        return _picture(
            "graph",
            nodes=self.nodes,
            edges=[{"from": a, "to": b} for a, b in self.edges],
            directed=self.directed,
            marks=self.marks(_marks(self.key, now, open, done, bad)),
            labels={self.key(of): text(label) for of, label in (labels or {}).items()},
            calls=None if calls is None else list(calls),
        )

    def marks(self, marks: dict) -> dict:
        return marks


def graph(places: dict, edges, directed=False) -> Drawing:
    """A graph. `places` is the (column, row) of each node, row 0 at the top, and `edges` are pairs
    of nodes: `graph({"a": (0, 0), "b": (1, 0)}, [("a", "b")])`."""
    nodes = [{"id": text(n), "text": text(n), "x": x, "y": y} for n, (x, y) in places.items()]
    return Drawing(nodes, [(text(a), text(b)) for a, b in edges], directed)


class Tree(Drawing):
    """A binary tree, laid out by itself. `root` is what to give the algorithm; iterating gives the
    nodes, the root first. `draw` takes nodes, or their values where no two are the same, and an
    edge is marked as the child it leads to."""

    def __init__(self, values):
        self.root = values if isinstance(values, Node) else _from_levels(values)
        self.order: list[Node] = []
        self.places: dict[int, tuple[float, int]] = {}
        self._leaves = 0
        if self.root:
            self._place(self.root, 0)
        self.order.sort(key=lambda node: (self.places[id(node)][1], self.places[id(node)][0]))
        names = [text(node.val) for node in self.order]
        self.names = dict(zip(map(id, self.order), _names(names), strict=True))
        nodes = [
            {"id": self.names[id(node)], "text": name}
            | dict(zip("xy", self.places[id(node)], strict=True))
            for node, name in zip(self.order, names, strict=True)
        ]
        edges = [
            (self.names[id(node)], self.names[id(child)])
            for node in self.order
            for child in (node.left, node.right)
            if child
        ]
        super().__init__(nodes, edges, directed=False)

    def __iter__(self):
        return iter(self.order)

    def _place(self, node: Node, depth: int) -> float:
        """A leaf takes the next column and a parent the middle of its children. An only child
        keeps the column of the missing one free, so it is seen to be a left or a right child."""
        if not (node.left or node.right):
            x = float(self._leaves)
            self._leaves += 1
        else:
            sides = []
            for child in (node.left, node.right):
                if child:
                    sides.append(self._place(child, depth + 1))
                else:
                    sides.append(float(self._leaves))
                    self._leaves += 1
            x = sum(sides) / 2
        x = round(x, 2)
        self.order.append(node)
        self.places[id(node)] = (int(x) if x == int(x) else x, depth)
        return x

    def key(self, of) -> str:
        return super().key(self.names[id(of)] if id(of) in self.names else of)

    def marks(self, marks: dict) -> dict:
        for parent, child in self.edges:
            mark = marks.get(child)
            if mark:
                marks.setdefault(f"{parent}-{child}", "open" if mark == "now" else mark)
        return marks


def tree(values) -> Tree:
    """A tree from its level order (`[3, 9, 20, None, None, 15, 7]`) or from its root `Node`."""
    return Tree(values)


class ListNode:
    """A node of a linked list, as a solution gets it."""

    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def linked(values) -> ListNode | None:
    """A linked list of these values; None when there are none."""
    head = None
    for value in reversed(list(values)):
        head = ListNode(value, head)
    return head


class Lists(Drawing):
    """Linked lists, one to a row. The nodes keep the places they have when it is made; each
    `draw` takes the edges from their `next` as it is then. Iterating gives the nodes, list by
    list."""

    def __init__(self, heads, columns):
        self.order: list[ListNode] = []
        places: list[tuple[float, int]] = []
        seen: set[int] = set()
        rows = [head for head in heads if head]
        if columns is not None and len(columns) != len(rows):
            raise VisualError(f"columns has {len(columns)} rows for {len(rows)} lists")
        for y, node in enumerate(rows):
            # A list that runs into one already placed, or back into itself, stops there.
            found = []
            while node and id(node) not in seen:
                seen.add(id(node))
                found.append(node)
                node = node.next
            at = range(len(found)) if columns is None else columns[y]
            if len(at) != len(found):
                raise VisualError(f"columns has {len(at)} for the {len(found)} nodes of row {y}")
            self.order += found
            places += [(x, y) for x in at]
        values = [text(node.val) for node in self.order]
        self.names = dict(zip(map(id, self.order), _names(values), strict=True))
        nodes = [
            {"id": self.names[id(node)], "text": value, "x": x, "y": y}
            for node, value, (x, y) in zip(self.order, values, places, strict=True)
        ]
        super().__init__(nodes, [], directed=True)

    def __iter__(self):
        return iter(self.order)

    def key(self, of) -> str:
        """A node, by itself or by its value where no two are the same, or an edge as two nodes."""
        if isinstance(of, ListNode):
            if id(of) not in self.names:
                raise VisualError(
                    f"the node {text(of.val)} is not in the drawing: nodes cannot appear"
                )
            return self.names[id(of)]
        return super().key(of)

    def _links(self) -> list[tuple[str, str]]:
        return [(self.names[id(node)], self.key(node.next)) for node in self.order if node.next]

    def draw(self, now=None, open=None, done=None, bad=None, labels=None, calls=None, **pointers):
        """As `Drawing.draw`, with every other name a pointer to a node, written beside it and left
        out when None: `draw(prev=prev, curr=curr)`."""
        self.edges = self._links()
        beside = {self.key(of): text(label) for of, label in (labels or {}).items()}
        for name, node in pointers.items():
            if node is not None:
                key = self.key(node)
                beside[key] = f"{beside[key]} {name}" if key in beside else name
        return super().draw(now, open, done, bad, beside, calls)


def lists(*heads, columns=None) -> Lists:
    """Linked lists drawn as rows of nodes, from their heads: `lists(a, b)`. `columns` gives the
    column of each node, a list for each row, when they are not 0, 1, 2, …; merging two lists
    reads best with each node in its place in the answer."""
    return Lists(heads, columns)


# ---------------------------------------------------------------- the pictures of a system

# Half the width and half the height of each part, as pack/scene.rs has them.
ICONS = {
    "server": (26, 32),
    "database": (26, 31),
    "cache": (30, 30),
    "browser": (34, 26),
    "phone": (17, 31),
    "balancer": (35, 28),
    "queue": (36, 16),
    "person": (17, 30),
    "file": (20, 28),
    "table": (32, 24),
    "clock": (27, 27),
    "shield": (24, 31),
    "cdn": (28, 28),
    "key": (29, 13),
    "block": (0, 0),
    "none": (0, 0),
}
GAP = 8
SIDES = ("left", "right", "top", "bottom")


def _full(**fields) -> dict:
    """Without what is empty or as it is when left out."""
    return {k: v for k, v in fields.items() if v is not None and v is not False and v != ()}


def _number(value):
    """A length as it is written: whole where it is."""
    rounded = round(value, 1)
    return int(rounded) if rounded == int(rounded) else rounded


def _spot(of) -> dict:
    return {"x": _number(of[0]), "y": _number(of[1])}


def at(x, y, scale=1, size=None, beside=False, badge=None, value=None) -> dict:
    """A place: the middle of a part, how large it is, and whether its words are `beside` it rather
    than under it. `size` is a block's (width, height). `badge` and `value` are where the middle of
    those is, from the part's own: over its corner and beside it unless said."""
    return {"x": x, "y": y, "scale": scale, "size": size, "beside": beside} | {
        "badge": badge,
        "value": value,
    }


def go(*wires, tag=None, round=False, ms=None) -> dict:
    """Something that travels along `wires`, one after the other: `go("read", "-ask")` takes the
    second from its end to its start. `tag` is written beside it, and `round` brings it back."""
    along = [{"wire": w[1:], "back": True} if w[0] == "-" else {"wire": w} for w in wires]
    return {"along": along} | _full(tag=tag, round=round, ms=ms)


class Scene:
    """Parts and wires in their places; `draw` is a picture of them at one moment."""

    def __init__(self, wide, narrow):
        self.sizes = {"wide": wide} | ({"narrow": narrow} if narrow else {})
        self.parts: dict[str, dict] = {}
        self.wires: dict[str, dict] = {}
        self.places = {name: {} for name in self.sizes}
        self.routes = {name: {} for name in self.sizes}

    def part(self, id, icon, wide, narrow=None, **words):
        """One part: its icon, and its place in each layout, (x, y) or `at(…)`. `words` are its
        `name`, the `note` under it, its `number` in an order, `big` for a figure drawn large, and
        `caches` for a small cache at its corner."""
        if icon not in ICONS:
            raise VisualError(f"there is no icon {icon!r}; there are {', '.join(ICONS)}")
        known = {"name", "note", "number", "big", "caches"}
        if words.keys() - known:
            raise VisualError(f"a part has no {', '.join(sorted(words.keys() - known))}")
        if id in self.parts:
            raise VisualError(f"two parts have the id {id}")
        self.parts[id] = {"id": id, "icon": icon} | _full(**words)
        for name, place in (("wide", wide), ("narrow", narrow)):
            if name not in self.sizes:
                continue
            if place is None:
                raise VisualError(f"{id} has no {name} place")
            self.places[name][id] = place if isinstance(place, dict) else at(*place)

    def _half(self, id, place) -> tuple[float, float]:
        if place["size"]:
            return place["size"][0] / 2, place["size"][1] / 2
        w, h = ICONS[self.parts[id]["icon"]]
        return w * place["scale"], h * place["scale"]

    def _port(self, layout, id, side, shift):
        """Where a wire meets a side of a part: past its words, where they are on that side."""
        place, part = self.places[layout][id], self.parts[id]
        x, y = place["x"], place["y"]
        half_w, half_h = self._half(id, place)
        if side in ("left", "right"):
            return (x + (half_w + GAP) * (1 if side == "right" else -1), y + shift)
        if side == "top":
            return (x + shift, y - half_h - GAP)
        lines = ("name" in part) + ("note" in part)
        if lines and not place["beside"] and part["icon"] != "block":
            return (x + shift, y + 34 * place["scale"] + 7 + 17 * lines)
        return (x + shift, y + half_h + GAP)

    def _route(self, layout, a, b, leave=None, enter=None, shift=0, bend=None, points=None):
        """The points from one part to the other: straight where they face each other, else with a
        corner or two, half-way between them or at `bend`."""
        if points:
            return list(points)
        one, other = self.places[layout][a], self.places[layout][b]
        dx, dy = other["x"] - one["x"], other["y"] - one["y"]
        across = abs(dy) < 10 or (layout == "wide" and abs(dx) >= 60)
        near, far = ("right", "left") if across else ("bottom", "top")
        if (dx if across else dy) < 0:
            near, far = far, near
        leave, enter = leave or near, enter or far
        for side in (leave, enter):
            if side not in SIDES:
                raise VisualError(f"a part has no side {side!r}")
        shifts = shift if isinstance(shift, tuple) else (shift, 0)
        start = self._port(layout, a, leave, shifts[0])
        end = self._port(layout, b, enter, shifts[1])
        flat = [side in ("left", "right") for side in (leave, enter)]
        if flat == [True, True]:
            if abs(start[1] - end[1]) < 1:
                return [start, end]
            x = (start[0] + end[0]) / 2 if bend is None else bend
            return [start, (x, start[1]), (x, end[1]), end]
        if flat == [False, False]:
            if abs(start[0] - end[0]) < 1:
                return [start, end]
            y = (start[1] + end[1]) / 2 if bend is None else bend
            return [start, (start[0], y), (end[0], y), end]
        return [start, (end[0], start[1]) if flat[0] else (start[0], end[1]), end]

    def wire(
        self,
        id,
        a,
        b,
        label=None,
        number=None,
        width=None,
        plain=False,
        through=(),
        label_at=None,
        narrow=None,
        **route,
    ):
        """A wire from part `a` to part `b`. It leaves and enters by the sides that face each other,
        or by `leave` and `enter`; `shift` moves it along the side it leaves, or along both as a
        pair; `bend` is where it turns, and `points` is the whole way. `narrow` has the same
        for the narrow layout, `label_at` too, or is False to leave it out there. `width` is for a
        wire whose width says how much goes through it, `plain` for one without an arrow head, and
        `through` names the parts it goes behind."""
        for part in (a, b, *through):
            if part not in self.parts:
                raise VisualError(f"the wire {id} names {part}, which is no part")
        if id in self.wires or id in self.parts:
            raise VisualError(f"two things have the id {id}")
        self.wires[id] = {"id": id} | _full(
            label=label, number=number, width=width, plain=plain, through=list(through) or None
        )
        for name in self.sizes:
            how = route | {"label_at": label_at} if name == "wide" else narrow
            if how is False:
                continue
            how = dict(how or {})
            spot = how.pop("label_at", None)
            points = self._route(name, a, b, **how)
            self.routes[name][id] = {"points": [_spot(point) for point in points]}
            if label:
                spot = spot or self._label(points, label, number, width or 2)
                self.routes[name][id]["label"] = _spot(spot)

    @staticmethod
    def _label(points, label, number, width):
        """Beside the longest piece of the wire, or on it where it is wide enough."""
        a, b = max(zip(points, points[1:]), key=lambda s: abs(s[0][0] - s[1][0]) + abs(s[0][1] - s[1][1]))
        x, y = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        if abs(a[0] - b[0]) < 1:
            return (x + width / 2 + (34 if number else 12), y + 4)
        start = x - len(label) * 7.8 / 2 + (11 if number else 0)
        return (start, y + 4.5 if width >= 20 else y - width / 2 - 8)

    def _layout(self, name) -> dict:
        places = {}
        for id, place in self.places[name].items():
            half_w, half_h = self._half(id, place)
            block = self.parts[id]["icon"] == "block"
            badge = place["badge"] or ((0, 0) if block else (half_w + 14, -half_h))
            value = place["value"]
            places[id] = _spot((place["x"], place["y"])) | _full(
                scale=None if place["scale"] == 1 else place["scale"],
                size=_spot(place["size"]) if place["size"] else None,
                beside=place["beside"],
                badge=_spot(badge),
                value=_spot(value) if value else None,
            )
        width, height = self.sizes[name]
        return {"width": width, "height": height, "places": places, "routes": self.routes[name]}

    def _tags(self, tags) -> dict:
        found = {}
        for id, tag in (tags or {}).items():
            text_, mark = (tag, None) if isinstance(tag, str) else tag
            found[id] = {"text": text_} | _full(mark=mark)
        return found

    def draw(
        self,
        now=None,
        open=None,
        done=None,
        bad=None,
        filled=None,
        badges=None,
        values=None,
        back=(),
        hidden=(),
        moves=(),
    ):
        """`now`, `open`, `done` and `bad` each take a part, a wire or a list of them. `filled` is
        how many of a cache's three slots hold something, or 1 for a full block. `badges` say what
        just happened at a part and `values` what it holds, each a text or (text, mark). `back` are
        the wires whose arrow points the other way now, and `hidden` those that are not there.
        `moves` are what travels, all at once, before the picture is as it says: see `go`."""
        names = self.parts.keys() | self.wires.keys()

        def key(of):
            if of not in names:
                raise VisualError(f"there is no part or wire {of}")
            return of

        return _picture(
            "scene",
            wide=self._layout("wide"),
            narrow=self._layout("narrow") if "narrow" in self.sizes else None,
            parts=list(self.parts.values()),
            wires=list(self.wires.values()),
            marks=_marks(key, now, open, done, bad),
            filled={id: n for id, n in (filled or {}).items() if n},
            badges=self._tags(badges),
            values=self._tags(values),
            back=[back] if isinstance(back, str) else list(back),
            hidden=[hidden] if isinstance(hidden, str) else list(hidden),
            moves=list(moves),
        )


def scene(wide, narrow=None) -> Scene:
    """A system drawn with flat parts, on a drawing of these (width, height) in pixels: about 680
    wide, and 340 for a narrow page. A small scene that fits everywhere needs no `narrow`."""
    return Scene(wide, narrow)


def bars(*bars) -> dict:
    """Numbers drawn to scale, each (name, value, text), then optionally its icon and its mark:
    `bars(("Postgres", 50, "50 ms", "database"), ("Redis", 1, "1 ms", "cache", "now"))`. They grow
    when they are reached, the longest in 2.5 seconds and the others as much faster."""
    found = []
    for name, value, label, *rest in bars:
        icon, mark = [*rest, None, None][:2]
        found.append({"name": name, "value": value, "text": label} | _full(icon=icon, mark=mark))
    return {"kind": "bars", "bars": found}


def records(
    cols, rows, focus=None, notes=None, now=None, open=None, done=None, bad=None
) -> dict:
    """The rows of a table. `focus` is the name of the column looked at. The marks take the index of
    a row, or a list of them, and `notes` say what happened to a row, by its index."""
    cols = list(cols)
    picture = _picture(
        "records",
        cols=cols,
        rows=[[text(cell) for cell in line] for line in rows],
        marks=_marks(_key, now, open, done, bad),
        notes={_key(of): note for of, note in (notes or {}).items()},
    )
    return picture | ({} if focus is None else {"focus": cols.index(focus)})


def curves(
    across, up, lines, begin=0, now=None, open=None, done=None, bad=None
) -> dict:
    """How fast each of some costs grows: `lines` are a name and a function of the number across,
    `curves(("items", 20), ("steps", 100), {"O(n)": lambda n: n})`. Each axis is what it counts and
    where it ends. A line begins at `begin`, and is cut where it leaves at the top. The marks take the
    name of a line, or a list of them."""
    (across_name, last), (up_name, top) = across, up
    marks = _marks(text, now, open, done, bad)
    found = []
    for name, cost in lines.items():
        end = last
        if cost(last) > top:  # where it reaches the top, to a thousandth
            low, end = begin, last
            while end - low > last / 100_000:
                middle = (low + end) / 2
                low, end = (middle, end) if cost(middle) <= top else (low, middle)
        # A straight line is its two ends.
        half = cost((begin + end) / 2)
        straight = abs(half - (cost(begin) + cost(end)) / 2) < top / 100_000
        count = 1 if straight else 40
        places = [begin + (end - begin) * i / count for i in range(count + 1)]
        points = [{"x": round(x, 2), "y": round(min(cost(x), top), 2)} for x in places]
        if end < last:
            points[-1]["y"] = top
        found.append({"name": name, "points": points} | _full(mark=marks.get(name)))
    return {
        "kind": "curves",
        "across": {"name": across_name, "most": last},
        "up": {"name": up_name, "most": top},
        "lines": found,
    }


# A plot: points on a plane, lines through them, and the side of a boundary each group has. `plot`
# places what `point`, `line`, `level`, `side`, `box`, `under` and `over` give on its axes.

_SAMPLES = 96
_RING = 360
_LINE_POINTS = 120


def point(x, y, group=None, label=None, big=False, mark=None) -> dict:
    """A point of a plot: in a group of the plot's `groups`, or a plain grey dot without one.
    `label` is written beside it, and `big` draws the center of a cluster."""
    return {"x": x, "y": y} | _full(group=group, label=label, big=big, mark=mark)


class _Line:
    def __init__(self, of, closed=False, **style):
        self.of, self.closed, self.style = of, closed, style

    def drawn(self, across, up) -> list[dict]:
        if callable(self.of):
            low, high = across[1], across[2]
            count = 1 if _straight(self.of, low, high) else _SAMPLES
            xs = [low + (high - low) * i / count for i in range(count + 1)]
            spots = [(x, self.of(x)) for x in xs]
        else:
            spots = [tuple(spot) for spot in self.of]
        closed = self.closed and all(_inside(spot, across, up) for spot in spots)
        if closed:
            pieces = [spots]
        else:
            # A ring that leaves the axes is the pieces of it that are inside them.
            pieces = _clipped(spots + spots[:1] if self.closed else spots, across, up)
        style = _full(**self.style)
        found = []
        for n, piece in enumerate(pieces):
            last = n == len(pieces) - 1
            kept = {k: v for k, v in style.items() if last or k not in ("name", "arrow")}
            spots = [_spot_on(spot, across, up) for spot in _simplified(piece, across, up)]
            found.append({"points": spots} | kept | _full(closed=closed))
        return found


def line(of, name=None, dashed=False, arrow=False, mark=None) -> _Line:
    """A line of a plot: a list of (x, y) joined in order, or a function of x drawn across the whole
    axis. What leaves the axes is cut off. `name` is written at its last point, and `arrow` puts an
    arrow head there."""
    return _Line(of, name=name, dashed=dashed, arrow=arrow, mark=mark)


def level(f, height, center, name=None, dashed=False, mark=None) -> _Line:
    """The closed line around `center` where `f(x, y)` is `height`: a ring of a bowl seen from
    above. `f` is lower at `center`, and grows from it in every direction. What leaves the axes is
    cut off."""
    cx, cy = center
    if f(cx, cy) >= height:
        raise VisualError(f"level: f is {f(cx, cy)} at the center, not under {height}")

    def reached(angle):
        dx, dy = math.cos(angle), math.sin(angle)
        far = 1.0
        while f(cx + far * dx, cy + far * dy) < height:
            far *= 2
            if far > 1e12:
                raise VisualError("level: f does not reach the height in every direction")
        near = 0.0
        for _ in range(60):
            middle = (near + far) / 2
            below = f(cx + middle * dx, cy + middle * dy) < height
            near, far = (middle, far) if below else (near, middle)
        return cx + near * dx, cy + near * dy

    # A long narrow ring has its ends in a few degrees, so the longest side is split until the ring
    # has all its points, as long across as it is high.
    found = [(2 * math.pi * i / 60, reached(2 * math.pi * i / 60)) for i in range(60)]
    wide, high = (max(s[1][k] for s in found) - min(s[1][k] for s in found) for k in (0, 1))
    found.append((2 * math.pi, found[0][1]))

    def side_of(a, b):
        return -math.hypot((b[1][0] - a[1][0]) / wide, (b[1][1] - a[1][1]) / high), a, b

    sides = [side_of(a, b) for a, b in zip(found, found[1:])]
    heapq.heapify(sides)
    while len(sides) < _RING:
        _, a, b = heapq.heappop(sides)
        middle = (a[0] + b[0]) / 2
        halfway = (middle, reached(middle))
        heapq.heappush(sides, side_of(a, halfway))
        heapq.heappush(sides, side_of(halfway, b))
    spots = [spot for _, spot in sorted(a for _, a, _ in sides)]
    return _Line(spots, closed=True, name=name, dashed=dashed, mark=mark)


class _Area:
    def __init__(self, corners, group):
        self.corners, self.group = corners, group

    def drawn(self, across, up) -> list[dict]:
        corners = self.corners(across, up)
        if len(corners) < 3:
            return []
        spots = [_spot_on(spot, across, up) for spot in corners]
        return [{"points": spots} | _full(group=self.group)]


def side(*sides, group=None) -> _Area:
    """The part of the axes where `a·x + b·y + c >= 0` for each (a, b, c) of `sides`: one side of a
    straight boundary, `side((w1, w2, b), group="spam")`, or the band between two."""

    def corners(across, up):
        found = _frame(across, up)
        for a, b, c in sides:
            found = _cut(found, lambda spot: a * spot[0] + b * spot[1] + c)
        return found

    return _Area(corners, group)


def box(left=None, right=None, bottom=None, top=None, group=None) -> _Area:
    """A rectangle, as a split of a tree makes; an edge left out is that of the axes."""

    def corners(across, up):
        x0, x1 = max(across[1], left if left is not None else -math.inf), min(
            across[2], right if right is not None else math.inf
        )
        y0, y1 = max(up[1], bottom if bottom is not None else -math.inf), min(
            up[2], top if top is not None else math.inf
        )
        return [] if x0 >= x1 or y0 >= y1 else [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]

    return _Area(corners, group)


def _between(f, group, high) -> _Area:
    def corners(across, up):
        low_x, high_x = across[1], across[2]
        count = 1 if _straight(f, low_x, high_x) else _SAMPLES
        xs = [low_x + (high_x - low_x) * i / count for i in range(count + 1)]
        edge = up[2] if high else up[1]
        curve = [(x, min(max(f(x), up[1]), up[2])) for x in xs]
        return [(low_x, edge), *curve, (high_x, edge)]

    return _Area(corners, group)


def under(f, group=None) -> _Area:
    """The part of the axes under the line of a function of x."""
    return _between(f, group, high=False)


def over(f, group=None) -> _Area:
    """The part of the axes over the line of a function of x."""
    return _between(f, group, high=True)


def plot(across, up, points=(), lines=(), areas=(), groups=(), equal=False) -> dict:
    """Points on a plane. Each axis is (name, from, to), and may begin below 0. `points` are
    (x, y), (x, y, group) or `point(…)`; `lines` are `line(…)` and `level(…)`; `areas`, drawn
    behind, are `side(…)`, `box(…)`, `under(…)` and `over(…)`. `groups` names up to three groups:
    filled circles, open squares and filled triangles. `equal` makes one step across as long as one
    step up.

    A point, a line and an area slide from one step to the next when it has the same place in its
    list, so keep the order of the points from step to step."""
    across, up = tuple(across), tuple(up)
    found = []
    for n, spot in enumerate(points, 1):
        if not isinstance(spot, dict):
            x, y, *rest = spot
            spot = point(x, y, group=rest[0] if rest else None)
        if not _inside((spot["x"], spot["y"]), across, up):
            raise VisualError(f"plot: point {n}, at {spot['x']}, {spot['y']}, is outside the axes")
        spot = spot | _spot_on((spot["x"], spot["y"]), across, up)
        if "group" in spot and spot["group"] not in groups:
            raise VisualError(f"plot: the group {spot['group']!r} is not in groups")
        found.append(spot)
    return _picture(
        "plot",
        across={"name": across[0], "from": across[1], "to": across[2]},
        up={"name": up[0], "from": up[1], "to": up[2]},
        equal=equal,
        groups=list(groups),
        points=found,
        lines=[drawn for one in lines for drawn in one.drawn(across, up)],
        areas=[drawn for one in areas for drawn in one.drawn(across, up)],
    )


def _straight(f, low, high) -> bool:
    """Whether a function of x is a straight line from `low` to `high`, as far as can be seen."""
    ends = f(low), f(high)
    scale = max(1.0, abs(ends[0]), abs(ends[1]))
    return all(
        abs(f(low + (high - low) * t) - (ends[0] + (ends[1] - ends[0]) * t)) < scale * 1e-9
        for t in (0.25, 0.5, 0.75)
    )


def _inside(spot, across, up) -> bool:
    return across[1] <= spot[0] <= across[2] and up[1] <= spot[1] <= up[2]


def _tidy(value, axis):
    """A number as a plot writes it: to a thousandth of its axis or finer, within the axis."""
    span = axis[2] - axis[1]
    digits = max(0, 3 - math.floor(math.log10(span)))
    rounded = min(max(round(value, digits), axis[1]), axis[2])
    return int(rounded) if rounded == int(rounded) else rounded


def _spot_on(spot, across, up) -> dict:
    return {"x": _tidy(spot[0], across), "y": _tidy(spot[1], up)}


def _simplified(spots, across, up, most=_LINE_POINTS) -> list:
    """At most `most` of `spots`, without those that a line through the others passes within a
    thousandth of the axes (Ramer–Douglas–Peucker), so that a long path still fits the format."""
    if len(spots) <= most:
        return spots
    sx, sy = across[2] - across[1], up[2] - up[1]

    def away(spot, a, b):
        # On the drawing's own scale, where both axes are 1 long.
        (px, py), (ax, ay), (bx, by) = [(s[0] / sx, s[1] / sy) for s in (spot, a, b)]
        dx, dy = bx - ax, by - ay
        if dx == dy == 0:
            return math.hypot(px - ax, py - ay)
        return abs(dy * (px - ax) - dx * (py - ay)) / math.hypot(dx, dy)

    def kept(first, last, tolerance):
        far, at = 0.0, None
        for i in range(first + 1, last):
            gap = away(spots[i], spots[first], spots[last])
            if gap > far:
                far, at = gap, i
        if at is None or far <= tolerance:
            return [first]
        return kept(first, at, tolerance) + kept(at, last, tolerance)

    tolerance = 0.001
    while True:
        found = [spots[i] for i in kept(0, len(spots) - 1, tolerance)] + [spots[-1]]
        if len(found) <= most:
            return found
        tolerance *= 2


def _frame(across, up) -> list:
    (_, x0, x1), (_, y0, y1) = across, up
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def _cut(corners, height) -> list:
    """The part of a convex shape where `height` is at least 0."""
    found = []
    for i, a in enumerate(corners):
        b = corners[(i + 1) % len(corners)]
        ha, hb = height(a), height(b)
        if ha >= 0:
            found.append(a)
        if ha * hb < 0:
            t = ha / (ha - hb)
            found.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return found


def _clipped(spots, across, up) -> list[list]:
    """The pieces of a line joining `spots` that are inside the axes."""
    (_, x0, x1), (_, y0, y1) = across, up
    pieces, piece = [], []
    for a, b in zip(spots, spots[1:]):
        # Liang–Barsky: the part of the segment from a to b inside the axes, from t0 to t1.
        t0, t1 = 0.0, 1.0
        dx, dy = b[0] - a[0], b[1] - a[1]
        for p, q in ((-dx, a[0] - x0), (dx, x1 - a[0]), (-dy, a[1] - y0), (dy, y1 - a[1])):
            if p == 0:
                if q < 0:
                    t0, t1 = 1.0, 0.0
            elif p < 0:
                t0 = max(t0, q / p)
            else:
                t1 = min(t1, q / p)
        if t0 > t1:
            if piece:
                pieces.append(piece)
            piece = []
            continue
        start = (a[0] + dx * t0, a[1] + dy * t0)
        end = (a[0] + dx * t1, a[1] + dy * t1)
        if not piece or t0 > 0:
            if piece:
                pieces.append(piece)
            piece = [start]
        piece.append(end)
        if t1 < 1:
            pieces.append(piece)
            piece = []
    if piece:
        pieces.append(piece)
    return [piece for piece in pieces if len(piece) >= 2]


# A matrix: grids of numbers shaded by them. `matrix` puts what `grid` gives side by side.

_SIGNS = {"×": "×", "x": "×", "∗": "∗", "*": "∗", "=": "=", "→": "→", "->": "→", "+": "+"}


def _written(value, digits) -> str:
    """A number as a cell writes it: whole where it is, to `digits` decimals otherwise, with a real
    minus sign."""
    if not math.isfinite(value):
        raise VisualError(f"grid: {value} is not a number a cell can show")
    rounded = round(value, digits)
    if rounded == int(rounded):
        written = str(int(rounded))
    else:
        written = f"{rounded:.{digits}f}".rstrip("0").rstrip(".")
    return written.replace("-", "−")


def _scale_of(values) -> tuple:
    """Paper to ink: 0 to 1 for numbers that are all between them, such as weights; from minus
    their largest to plus it where one is negative, so that 0 is the middle shade; 0 to the largest
    otherwise."""
    if not values:
        return 0, 1
    low, high = min(values), max(values)
    if low >= 0 and high <= 1:
        return 0, 1
    if low < 0:
        most = max(-low, high)
        return -most, most
    return 0, high


def grid(
    values,
    title=None,
    rows=None,
    cols=None,
    scale=None,
    numbers=True,
    digits=2,
    hide=None,
    window=None,
    broken=False,
    key=False,
    now=None,
    open=None,
    done=None,
    bad=None,
):
    """One grid of a matrix: `values` is a list of rows of numbers, and a None is a hidden cell.

    Each cell is shaded by where its number is on `scale`, a (least, most) that gives paper for the
    least and ink for the most: 0 to 1 when all the numbers are, minus their largest to plus it
    when one is negative, so that 0 is the middle shade, and 0 to the largest otherwise. Give the
    same `scale` to a grid in every step, so that a shade means the same number throughout.

    `numbers` writes each number in its cell, to `digits` decimals: False writes none, and a
    function of the number writes what it gives. `hide` is a function of (row, column) or a
    collection of them for the cells a mask hides. `window` is (row, column, rows, columns) of the
    frame over some cells, `broken` draws it in red, and `now`, `open`, `done` and `bad` each take a
    (row, column) or a list of them. `key` draws a bar under the grid from the least to the most.
    `rows` and `cols` name the rows and columns, or are left out for none."""
    values = [list(line) for line in values]
    if not values or not values[0] or any(len(line) != len(values[0]) for line in values):
        raise VisualError("grid: the values are not rows that are all as long, and not empty")
    if callable(hide):
        gone = {(i, j) for i, line in enumerate(values) for j, _ in enumerate(line) if hide(i, j)}
    else:
        gone = {tuple(spot) for spot in hide or ()}
    shown = [
        value for i, line in enumerate(values) for j, value in enumerate(line)
        if value is not None and (i, j) not in gone
    ]
    low, high = scale if scale is not None else _scale_of(shown)
    if not low < high:
        low, high = (low, low + 1)

    def shade(value):
        share = min(max((value - low) / (high - low), 0.0), 1.0)
        rounded = round(share, 3)
        return int(rounded) if rounded in (0, 1) else rounded

    def write(value):
        if numbers is True:
            return _written(value, digits)
        return text(numbers(value)) if callable(numbers) else None

    def cell(i, j, value):
        if value is None or (i, j) in gone:
            return None
        return {"shade": shade(value)} | _full(text=write(value))

    cells = [[cell(i, j, value) for j, value in enumerate(line)] for i, line in enumerate(values)]
    frame = None
    if window is not None:
        row, col, tall, wide = window
        frame = {"row": row, "col": col, "rows": tall, "cols": wide}
        frame |= {"broken": True} if broken else {}
    ends = {"low": _written(low, digits), "high": _written(high, digits)} if key else None
    named = {
        "title": None if title is None else text(title),
        "rows": [text(name) for name in rows or ()],
        "cols": [text(name) for name in cols or ()],
    }
    kept = {name: one for name, one in named.items() if one}
    marks = _marks(_key, now, open, done, bad)
    return kept | {"cells": cells} | _full(window=frame, key=ends) | ({"marks": marks} if marks else {})


def matrix(*grids, signs=()) -> dict:
    """One to three `grid(…)` side by side, with a sign between each two: `signs` is "×=" or
    ("×", "="), from `×`, `∗` (a filter that slides over an image, which is
    no product of matrices), `=`, `→` and `+` (`x` is `×`, `*` is `∗`, `->` is `→`). The grids stay the
    same size from step to step, as do their titles and names; a window slides from one step to the
    next."""
    found = []
    for sign in [signs] if isinstance(signs, str) and signs in _SIGNS else signs:
        if sign not in _SIGNS:
            raise VisualError(f"matrix: the sign {sign!r} is none of × ∗ = → +")
        found.append(_SIGNS[sign])
    if len(found) != len(grids) - 1:
        raise VisualError(f"matrix: {len(grids)} grids need {len(grids) - 1} signs, not {len(found)}")
    return _picture("matrix", grids=list(grids), signs=found)


class Ring:
    """Servers at their places on a circle; `draw` is a picture of them at one moment."""

    def __init__(self, size, nodes):
        self.size = size
        self.nodes = [{"id": text(id), "name": text(name), "at": at} for id, name, at in nodes]

    def owner(self, key, without=()) -> str:
        """The id of the server a key belongs to: the first one clockwise from it."""
        without = {text(id) for id in without}
        there = [node for node in self.nodes if node["id"] not in without]
        return min(there, key=lambda node: (node["at"] - key) % self.size)["id"]

    def at(self, id) -> int:
        return next(node["at"] for node in self.nodes if node["id"] == text(id))

    def draw(
        self,
        keys=(),
        arcs=(),
        gone=(),
        hidden=(),
        title=None,
        note=None,
        now=None,
        open=None,
        done=None,
        bad=None,
    ) -> dict:
        """`keys` are places, or (from, to) for a key that walks there, clockwise. `arcs` are
        stretches of the circle, (from, to, mark). `gone` are the servers that failed and `hidden`
        those that are not there yet. `title` and `note` are written in the middle. The marks take
        the id of a server, or a list of them."""
        pairs = [key if isinstance(key, tuple) else (key, None) for key in keys]
        return _picture(
            "ring",
            size=self.size,
            nodes=copy.deepcopy(self.nodes),
            keys=[{"at": at} | _full(to=to) for at, to in pairs],
            arcs=[{"from": a, "to": b, "mark": mark} for a, b, mark in arcs],
            marks=_marks(_key, now, open, done, bad),
            gone=[text(id) for id in gone],
            hidden=[text(id) for id in hidden],
            title=title,
            note=note,
        )


def ring(*nodes, size=100) -> Ring:
    """A hash ring with room for `size` places, from 0 at the top, clockwise. A server is its name
    and its place, `ring((1, 0), (2, 25))`, or (id, name, place) where one server has several."""
    return Ring(size, [node if len(node) == 3 else (node[0], *node) for node in nodes])


# ---------------------------------------------------------------- the code shown


class Shown:
    """The source of a function without its `show(...)` calls and the statements whose first line
    ends with `# hide`, or the last one of a statement without a block."""

    def __init__(self, function):
        self.function = function
        self.file = function.__code__.co_filename
        source, self.first = inspect.getsourcelines(function)
        self.last = self.first + len(source) - 1
        definition = ast.parse("".join(source)).body[0]
        self._source = source
        self._dropped: set[int] = set()
        # The lines of one statement belong together: a line of the source, from 1, to its range.
        self._statement: dict[int, range] = {
            n: range(1, definition.body[0].lineno) for n in range(1, definition.body[0].lineno)
        }
        self._drop(definition.body)

        self.number: dict[int, int] = {}
        kept: list[str] = []
        for n, line in enumerate(source, 1):
            if n not in self._dropped:
                kept.append(line.rstrip())
                self.number[n] = len(kept)
        while kept and not kept[-1]:
            kept.pop()
        self.lines = kept
        self.code = "\n".join(kept)

    def _drop(self, body: list[ast.stmt]) -> bool:
        """Drops what is not shown of a block, and says whether that is all of it."""
        # A list, as each statement has to be looked at, whatever the ones before it gave.
        return all([self._drop_statement(statement) for statement in body])

    def _drop_statement(self, statement: ast.stmt) -> bool:
        blocks = [
            block
            for name in ("body", "orelse", "finalbody")
            if (block := getattr(statement, name, []))
        ]
        blocks += [handler.body for handler in getattr(statement, "handlers", [])]
        whole = range(statement.lineno, statement.end_lineno + 1)
        head = range(statement.lineno, blocks[0][0].lineno) if blocks else whole
        for n in head:
            self._statement[n] = head
        ends = {statement.lineno, statement.lineno if blocks else statement.end_lineno}
        hidden = any(self._source[n - 1].rstrip().endswith(HIDE) for n in ends)
        call = statement.value if isinstance(statement, ast.Expr) else None
        shows = (
            isinstance(call, ast.Call) and isinstance(call.func, ast.Name) and call.func.id == SHOW
        )
        # A branch that only shows goes with what it shows.
        nested = [self._drop(block) for block in blocks]
        definition = isinstance(statement, (ast.FunctionDef, ast.ClassDef))
        if hidden or shows or (nested and all(nested) and not definition):
            self._dropped.update(whole)
            return True
        return False

    def has(self, code) -> bool:
        """Whether a code object is of this function, or of one inside it."""
        return code.co_filename == self.file and self.first <= code.co_firstlineno <= self.last

    def marked(self, line: int) -> list[int]:
        """The shown lines of the statement at a line of the file."""
        statement = self._statement.get(line - self.first + 1, ())
        return [self.number[n] for n in statement if n in self.number]

    def find(self, fragment: str) -> list[int]:
        """The shown lines of the one statement that has `fragment` in it."""
        found = [n for n, line in enumerate(self.lines, 1) if fragment in line]
        if len(found) != 1:
            where = f"lines {', '.join(map(str, found))}" if found else "no line"
            raise VisualError(f"at={fragment!r} is in {where} of the code shown; it must name one")
        source = next(n for n, number in self.number.items() if number == found[0])
        lines = self.marked(source + self.first - 1)
        if not lines:
            raise VisualError(f"at={fragment!r} is in a line that never runs, such as `else:`")
        return lines


# ---------------------------------------------------------------- the recording


class Recording:
    """What one source has recorded."""

    def __init__(self):
        self.shown: Shown | None = None
        self.steps: list[dict] = []
        self.still: dict | None = None
        # The steps of an animation without code.
        self.plain: list[dict] = []
        # The lines that ran since the last step, each with the frame it ran in. A call runs the
        # `def` line, but in no frame: a step marks it only when asked to.
        self.ran: list[tuple[object, int]] = []
        self.last_line: list[int] = []
        # The lines the last step marked that had not run: they must run before the next one.
        self.ahead: set[int] = set()
        self.running = False

    def trace(self, frame, event, _arg):
        if self.shown is None or not self.shown.has(frame.f_code):
            return None
        if event == "call":
            self.ran.append((None, frame.f_lineno))
        if event == "line":
            lines = self.shown.marked(frame.f_lineno)
            if lines:
                self.ran.append((frame, frame.f_lineno))
                self.last_line = lines
        return self.trace

    def lines_run(self, frame=None) -> set[int]:
        return {
            n
            for at, line in self.ran
            if frame is None or at is frame
            for n in self.shown.marked(line)
        }

    def settle(self):
        """Checks what the last step said was coming, now that the next one is here."""
        missing = self.ahead - self.lines_run()
        if missing:
            lines = ", ".join(f"{n} (`{self.shown.lines[n - 1].strip()}`)" for n in sorted(missing))
            raise VisualError(
                f"step {len(self.steps)} marks line {lines}, which runs neither since the step "
                "before it nor before the step after it"
            )
        self.ahead = set()


_recording = Recording()


def play(function, *args):
    """Runs `function(*args)` and records the steps it shows. Gives what it returns."""
    record = _recording
    if record.shown or record.still or record.plain:
        raise VisualError("a source has one play(...) or one still(...)")
    record.shown = Shown(function)
    again = copy.deepcopy(args)
    before = sys.gettrace()
    record.running = True
    sys.settrace(record.trace)
    try:
        answer = function(*args)
    finally:
        sys.settrace(before)
        record.running = False
    _check_shown(record.shown, args, answer, again)
    return answer


def _check_shown(shown: Shown, args, answer, again):
    """The code a reader sees, run by itself, does the same: it needs no line that was left out."""
    namespace = dict(shown.function.__globals__)
    try:
        exec(compile(shown.code, "the code shown", "exec"), namespace)
        answer_again = namespace[shown.function.__name__](*again)
    except Exception as error:
        raise VisualError(
            f"the code shown does not run without the lines left out: {type(error).__name__}: {error}"
        ) from error
    if not (_same(answer, answer_again) and _same(args, again)):
        raise VisualError("the code shown gives another answer without the lines left out")


def _same(a, b) -> bool:
    return a == b or pickle.dumps(a) == pickle.dumps(b)


def show(say: str, picture: dict, at=(), **facts):
    """One step: its caption, its picture, and the values to write under it.

    The lines marked are those that ran in this call of the function since the last step. `at`
    marks others instead: a piece of a line, or a list of them, each in one line of the code. They
    must run between the step before and the step after this one. After `play(...)`, a last step
    marks the last line that ran."""
    record = _recording
    if record.plain:
        raise VisualError("a source has show(...) for code or step(...) without, not both")
    if record.shown is None:
        raise VisualError("show(...) belongs in the function given to play(...), or after it")
    caller = sys._getframe(1)
    inside = record.shown.has(caller.f_code)
    if record.running and not inside:
        raise VisualError("call show(...) from the function itself, not from a helper")
    record.settle()
    if at:
        fragments = [at] if isinstance(at, str) else at
        lines = sorted({n for fragment in fragments for n in record.shown.find(fragment)})
        record.ahead = set(lines) - record.lines_run()
    elif inside:
        lines = sorted(record.lines_run(caller))
    else:
        lines = record.last_line
    if not lines:
        raise VisualError(
            f"step {len(record.steps) + 1} ({say!r}): no line of this call ran since the last "
            "step; say which lines it is about with at="
        )
    step = {"say": say, "lines": lines}
    if facts:
        step["facts"] = [{"name": name, "value": text(value)} for name, value in facts.items()]
    record.steps.append(step | {"picture": copy.deepcopy(picture)})
    record.ran = []


def waiting() -> list:
    """The first argument of each call of the function that has not returned, the first call first:
    `calls=[f"height({node.val})" for node in waiting()]`."""
    caller = sys._getframe(1)
    found, frame = [], caller
    while frame:
        if frame.f_code is caller.f_code:
            found.append(frame.f_locals[frame.f_code.co_varnames[0]])
        frame = frame.f_back
    return found[::-1]


def step(say: str, picture: dict):
    """One step of an animation without code: its caption and its picture."""
    if _recording.shown or _recording.still:
        raise VisualError("step(...) is for a source with neither play(...) nor still(...)")
    _recording.plain.append({"say": say, "picture": copy.deepcopy(picture)})


def column(*pictures, title=None, note=None) -> dict:
    """Pictures one above the other, with a title over them and a note under them."""
    return _full(title=title) | {"pictures": list(pictures)} | _full(note=note)


def still(caption: str, *columns):
    """A drawing that does not move: `still("…", column(array(…)), column(array(…)))`."""
    if _recording.shown or _recording.still or _recording.plain:
        raise VisualError("a source has one play(...) or one still(...)")
    _recording.still = {"caption": caption, "columns": list(columns)}


def record(source: str, name: str) -> dict:
    """Runs a source, and gives the data of its visual."""
    global _recording
    _recording = Recording()
    # `inspect` reads a function's source through this cache.
    linecache.cache[name] = (len(source), None, source.splitlines(keepends=True), name)
    exec(compile(source, name, "exec"), {"__name__": "__visual__", "__file__": name})
    done = _recording
    if done.still:
        return done.still
    if done.plain:
        return {"steps": done.plain}
    if done.shown is None:
        raise VisualError("has none of play(...), step(...) and still(...)")
    done.settle()
    return {"code": done.shown.code, "steps": done.steps}

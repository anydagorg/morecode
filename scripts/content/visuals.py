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
"""

import ast
import copy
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
    optional = ("window", "pointers", "marks", "arrows", "labels", "calls", "directed")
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
    if record.shown or record.still:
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


def column(*pictures, title=None) -> dict:
    """Pictures one above the other, with a title over them."""
    return ({"title": title} if title else {}) | {"pictures": list(pictures)}


def still(caption: str, *columns):
    """A drawing that does not move: `still("…", column(array(…)), column(array(…)))`."""
    if _recording.shown or _recording.still:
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
    if done.shown is None:
        raise VisualError("has neither play(...) nor still(...)")
    done.settle()
    return {"code": done.shown.code, "steps": done.steps}

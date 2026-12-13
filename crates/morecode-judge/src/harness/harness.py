# The MoreCode harness. Generated per run by `morecode_judge::harness`; do not edit the copy in a
# run's working directory.
#
# It reads `solution.py` and `cases.json` from its own directory, calls the user's method once per
# case, and writes one JSON line per case to file descriptor 3. It never writes to stdout or stderr:
# those belong to the user's code. Only the process the judge started writes: one the solution forks
# exits before writing anything. The protocol is in docs/architecture/judge.md, "Harness".

import collections
import collections.abc
import fcntl
import functools
import importlib.util
import io
import json
import math
import os
import sys
import threading
import time
import traceback
import types

SPEC = json.loads(__MORECODE_SPEC__)  # noqa: F821 - replaced when generated
# A design problem's methods, by name ({"params": [...], "returns": ...}): each case constructs the
# class and makes a sequence of calls on it. `None` for any other problem.
DESIGN = SPEC["design"]
# A round trip's decoding method: each case encodes its argument and decodes the result. `None`
# for any other problem.
DECODE = SPEC["decode"]

HERE = os.path.dirname(os.path.abspath(__file__))
SOLUTION_FILE = "solution.py"
CASES_FILE = "cases.json"
# Captured stdout and stderr, and a traceback, are each cut at this many UTF-8 bytes.
CAPTURE_LIMIT = 64 * 1024
# The worker thread's stack, and the interpreter's recursion limit: deep recursion must work.
# 64 MiB is virtual memory, which an address-space rlimit counts (the sandbox without a cgroup sets
# one at twice the memory limit), so it stays well under the smallest limit; 32 MiB already ran
# every recursion probe, while 16 MiB crashed on recursion through `sorted(key=...)`.
STACK_SIZE = 64 * 1024 * 1024
RECURSION_LIMIT = 250_000
# What an output may hold: ints from i64's minimum to u64's maximum (what a JSON reader takes as an
# integer, not a float), and lists or dicts nested at most this deep.
INT_MIN = -(1 << 63)
INT_MAX = (1 << 64) - 1
MAX_DEPTH = 64
# How many of the user's frames a traceback keeps (the innermost ones).
TRACEBACK_FRAMES = 50
# The lowest descriptor the result pipe is moved to, away from the well-known 3.
RESULT_FD_MIN = 512

_thread_time_ns = time.thread_time_ns
_process_time_ns = time.process_time_ns
_dumps = json.dumps
# Bound now, so a solution that replaces `os.getpid` or `os._exit` cannot change who writes.
_getpid = os.getpid
_exit = os._exit


# --- Timing --------------------------------------------------------------------------------------

# How far the process's CPU clock may run ahead of the thread's and still be only its coarseness.
CLOCK_TICKS_NS = 20_000_000


class Stopwatch:
    """The CPU time since it was made: not the clock on the wall, so that other work on the machine
    does not count.

    The thread's clock is exact. The process's also counts the threads a solution starts, but under
    a CPU limit, which the sandbox sets, the kernel moves it only at its timer's ticks (1 to 10 ms),
    and many solutions take microseconds. So it is believed only well past the thread's.
    """

    def __init__(self):
        self.process = _process_time_ns()
        self.thread = _thread_time_ns()

    def elapsed_ns(self):
        thread = _thread_time_ns() - self.thread
        process = _process_time_ns() - self.process
        return process if process - thread > CLOCK_TICKS_NS else thread


# --- The result channel ------------------------------------------------------------------------


def _open_results():
    """Moves the result pipe off fd 3 to a close-on-exec descriptor and returns a writer.

    A `print` cannot reach it, and a child process does not inherit it: an `exec`ed one never
    gets it, and a process `os.fork` makes has it closed as it starts. Code that goes looking for
    it can still reach it, from this process or from a child that reopens it through
    `/proc/<pid>/fd`; the sandbox, not the harness, contains that code.
    """
    try:
        fd = fcntl.fcntl(3, fcntl.F_DUPFD_CLOEXEC, RESULT_FD_MIN)
    except OSError:
        try:
            fd = fcntl.fcntl(3, fcntl.F_DUPFD_CLOEXEC, 4)
        except OSError:
            os.write(2, b"morecode harness: file descriptor 3 is not open\n")
            os._exit(70)
    os.close(3)
    os.register_at_fork(after_in_child=functools.partial(_close_in_a_fork, fd))
    return open(fd, "wb", buffering=1 << 16, closefd=True)


def _close_in_a_fork(fd):
    try:
        os.close(fd)
    except OSError:
        pass


_results = None
# The process the judge started, the only one that writes results (set in `__main__`).
_harness_pid = None


def only_the_harness(code=0):
    """Ends a process the solution forked, which carries on in the harness's code after the fork.

    Both processes would otherwise go on to write the case's line, and the cases after it. The
    check is the pid, not the at-fork hook, so a fork through libc (which skips Python's hooks) is
    caught too. `os._exit`, not `sys.exit`: nothing of the parent's (buffered output, `atexit`
    hooks) runs a second time. `code` is the exit status the forked process ends with.
    """
    if _getpid() != _harness_pid:
        _exit(code)


def exit_code(e):
    """The status a process ending on `e` (or on nothing, `None`) would exit with, as Python's."""
    if e is None:
        return 0
    if isinstance(e, SystemExit):
        if e.code is None:
            return 0
        return e.code if isinstance(e.code, int) else 1
    return 1


def emit(line):
    only_the_harness()
    data = _dumps(line, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")
    # Two writes, not `data + b"\n"`: one copy fewer of a large result.
    _results.write(data)
    _results.write(b"\n")
    _results.flush()


# --- Text ----------------------------------------------------------------------------------------


def clean(text):
    """`text` as valid UTF-8: lone surrogates become U+FFFD."""
    try:
        text.encode("utf-8")
        return text
    except UnicodeEncodeError:
        return text.encode("utf-16", "surrogatepass").decode("utf-16", "replace")


def cut(text, limit=CAPTURE_LIMIT):
    """`text` cut to at most `limit` UTF-8 bytes, at a character boundary, and whether it was."""
    data = clean(text).encode("utf-8")
    if len(data) <= limit:
        return data.decode("utf-8"), False
    return data[:limit].decode("utf-8", "ignore"), True


class Capture(io.TextIOBase):
    """A text stream that keeps the first `CAPTURE_LIMIT` bytes written to it."""

    def __init__(self):
        super().__init__()
        self._data = bytearray()
        self.truncated = False
        self.buffer = _CaptureBytes(self)

    @property
    def encoding(self):
        return "utf-8"

    @property
    def errors(self):
        return "replace"

    def writable(self):
        return True

    def isatty(self):
        return False

    def write(self, s):
        if not isinstance(s, str):
            raise TypeError(f"write() argument must be str, not {type(s).__name__}")
        self._take(s.encode("utf-8", "replace"))
        return len(s)

    def _take(self, data):
        room = CAPTURE_LIMIT - len(self._data)
        if len(data) > room:
            self.truncated = True
            data = data[: max(room, 0)]
        self._data += data

    def text(self):
        return bytes(self._data).decode("utf-8", "replace")


class _CaptureBytes(io.RawIOBase):
    """`sys.stdout.buffer` for a `Capture`."""

    def __init__(self, owner):
        super().__init__()
        self._owner = owner

    def writable(self):
        return True

    def write(self, b):
        data = bytes(b)
        self._owner._take(data)
        return len(data)


# --- Types ---------------------------------------------------------------------------------------
#
# A type is "int", "float", "bool", "str", "ListNode", "TreeNode", "CyclicListNode",
# "RandomListNode", "GraphNode", {"list": <type>}, or {"node_in": <index>} for `TreeNode in
# <param>`, <index> being that parameter's position.


def type_name(ty):
    if isinstance(ty, dict):
        if "node_in" in ty:
            return f"TreeNode in argument {ty['node_in'] + 1}"
        return f"list[{type_name(ty['list'])}]"
    return ty


def node_in(ty):
    """The position of the tree argument `ty` is a node of, or None."""
    return ty.get("node_in") if isinstance(ty, dict) else None


def uses(ty, name):
    """Whether `ty` is the type `name` or a list of it, at any depth."""
    if isinstance(ty, dict):
        return "list" in ty and uses(ty["list"], name)
    return ty == name


class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

    def __repr__(self):
        return f"ListNode({self.val})"


class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

    def __repr__(self):
        return f"TreeNode({self.val})"


class RandomNode:
    """`Node` in Copy List with Random Pointer: a linked list node with a `random` pointer."""

    def __init__(self, x=0, next=None, random=None):
        self.val = x
        self.next = next
        self.random = random

    def __repr__(self):
        return f"Node({self.val})"


class GraphNode:
    """`Node` in Clone Graph: a value and the list of its neighbours."""

    def __init__(self, val=0, neighbors=None):
        self.val = val
        self.neighbors = neighbors if neighbors is not None else []

    def __repr__(self):
        return f"Node({self.val})"


def node_class():
    """The class a solution knows as `Node`: the graph's when the signature uses GraphNode,
    otherwise the random-pointer list's (a signature cannot use both)."""
    types = list(SPEC["params"])
    if SPEC["returns"] is not None:
        types.append(SPEC["returns"])
    return GraphNode if any(uses(ty, "GraphNode") for ty in types) else RandomNode


# A copy is rejected for sharing a node with its input, after its value is written.
SHARED_LIST = "the returned list shares nodes with the input list: a copy must be made of new nodes"
SHARED_RANDOM = (
    "node {} of the returned list has a random pointer to a node of the input list: a copy's "
    "pointers must lead into the copy"
)
SHARED_GRAPH = (
    "the returned graph shares nodes with the input graph: a clone must be made of new nodes"
)
NOT_START = (
    "the returned node is not the clone of the given node: return the copy of node 1, the node "
    "you were given"
)
NOT_IN_TREE = (
    "the returned node is not a node of the tree argument: return one of its nodes, not a new one"
)


class CaseNodes:
    """The nodes built for one case's arguments, for the checks that need node identity.

    Every node is kept alive here, so no node the method makes can take the id of one of them.
    """

    def __init__(self):
        # The RandomListNode and GraphNode nodes of the arguments: id -> its index in its list
        # (a random-pointer list) or its value (a graph).
        self.origin = {}
        self.kept = []
        # The trees that `TreeNode in <param>` names: param index -> (ids, value -> node).
        self.trees = {}
        # Set while the return value is encoded: only it is checked.
        self.returning = False
        self.rejected = None

    def built(self, nodes, keys):
        self.kept.append(nodes)
        for node, key in zip(nodes, keys):
            self.origin[id(node)] = key

    def tree(self, index, root):
        if index in self.trees:
            return self.trees[index]
        ids, by_value, nodes = set(), {}, []
        queue = collections.deque([root] if root is not None else [])
        while queue:
            node = queue.popleft()
            nodes.append(node)
            ids.add(id(node))
            by_value.setdefault(node.val, node)
            for child in (node.left, node.right):
                if child is not None:
                    queue.append(child)
        self.kept.append(nodes)
        self.trees[index] = ids, by_value
        return self.trees[index]

    def reject(self, reason):
        if self.returning and self.rejected is None:
            self.rejected = reason


_case = CaseNodes()


def decode(ty, value):
    """A case's canonical JSON value as the Python value the method receives."""
    if isinstance(ty, dict):
        item = ty["list"]
        return [decode(item, v) for v in value]
    if ty == "float":
        return float(value)
    if ty == "ListNode":
        head = None
        for v in reversed(value):
            head = ListNode(v, head)
        return head
    if ty == "TreeNode":
        return build_tree(value)
    if ty == "CyclicListNode":
        return build_cyclic_list(value)
    if ty == "RandomListNode":
        return build_random_list(value)
    if ty == "GraphNode":
        return build_graph(value)
    return value


def build_cyclic_list(value):
    values, pos = (value["values"], value["pos"]) if isinstance(value, dict) else (value, None)
    nodes = [ListNode(v) for v in values]
    for a, b in zip(nodes, nodes[1:]):
        a.next = b
    if nodes and pos is not None and pos >= 0:
        nodes[-1].next = nodes[pos]
    return nodes[0] if nodes else None


def build_random_list(value):
    nodes = [RandomNode(v) for v, _ in value]
    for a, b in zip(nodes, nodes[1:]):
        a.next = b
    for node, (_, random) in zip(nodes, value):
        if random is not None:
            node.random = nodes[random]
    _case.built(nodes, range(len(nodes)))
    return nodes[0] if nodes else None


def build_graph(value):
    nodes = [GraphNode(i + 1) for i in range(len(value))]
    for node, neighbors in zip(nodes, value):
        node.neighbors = [nodes[v - 1] for v in neighbors]
    _case.built(nodes, range(1, len(nodes) + 1))
    return nodes[0] if nodes else None


def decode_args(raw_args):
    """The method's arguments; a `TreeNode in <param>` one is found in its tree, by value."""
    params = SPEC["params"]
    args = [
        None if node_in(ty) is not None else decode(ty, v)
        for ty, v in zip(params, raw_args, strict=True)
    ]
    wanted = [node_in(ty) for ty in params]
    if SPEC["returns"] is not None:
        wanted.append(node_in(SPEC["returns"]))
    for index in wanted:
        if index is not None:
            _case.tree(index, args[index])
    for i, (ty, v) in enumerate(zip(params, raw_args)):
        index = node_in(ty)
        if index is not None:
            args[i] = _case.trees[index][1][v]
    return args


def build_tree(level_order):
    if not level_order:
        return None
    root = TreeNode(level_order[0])
    queue = collections.deque([root])
    i = 1
    while queue and i < len(level_order):
        node = queue.popleft()
        for side in ("left", "right"):
            if i < len(level_order):
                v = level_order[i]
                i += 1
                if v is not None:
                    child = TreeNode(v)
                    setattr(node, side, child)
                    queue.append(child)
    return root


class OutputError(Exception):
    """A value that cannot be written as JSON."""


def non_finite(x):
    """The tagged form of a float JSON cannot hold."""
    if math.isnan(x):
        return {"float": "NaN"}
    return {"float": "Infinity" if x > 0 else "-Infinity"}


def _nested(where, depth):
    if depth >= MAX_DEPTH:
        raise OutputError(f"{where} is nested more than {MAX_DEPTH} levels deep")
    return depth + 1


def plain(value, where, depth=0):
    """Any value built from None, bool, int, float, str, list, tuple and dict with str keys."""
    if value is None or isinstance(value, bool):
        return value
    if isinstance(value, int):
        if INT_MIN <= value <= INT_MAX:
            return value
        raise OutputError(
            f"{where} holds an int of {value.bit_length()} bits; results can carry ints from "
            "-2**63 to 2**64 - 1"
        )
    if isinstance(value, float):
        return value if math.isfinite(value) else non_finite(value)
    if isinstance(value, str):
        return clean(value)
    if isinstance(value, (list, tuple)):
        inner = _nested(where, depth)
        return [plain(v, where, inner) for v in value]
    if isinstance(value, dict):
        inner = _nested(where, depth)
        out = {}
        for k, v in value.items():
            if not isinstance(k, str):
                raise OutputError(f"{where} has a dict key of type {type(k).__name__}")
            out[clean(k)] = plain(v, where, inner)
        return out
    raise OutputError(f"{where} is a {type(value).__name__}, which cannot be written as JSON")


def as_list(value):
    """`value` as a list where a list is due, or None when it is not one.

    Any iterable is taken (a tuple, `dict.values()`, a deque, a generator) except a str, bytes and
    a mapping, which are written as they are and so show up as a wrong answer.
    """
    if isinstance(value, list):
        return value
    if isinstance(value, (str, bytes, bytearray, collections.abc.Mapping)):
        return None
    if isinstance(value, collections.abc.Iterable):
        return list(value)
    return None


def encode(ty, value, where, depth=0):
    """A Python value as canonical JSON for `ty`.

    A value of the wrong type is written as it is (`plain`), so the checker reports a wrong answer
    showing what came back; only what JSON cannot hold at all is an error.
    """
    if isinstance(ty, dict):
        if "node_in" in ty:
            return encode_node_in(ty["node_in"], value, where, depth)
        items = as_list(value)
        if items is None:
            return plain(value, where, depth)
        inner = _nested(where, depth)
        return [encode(ty["list"], v, where, inner) for v in items]
    if ty == "float":
        if isinstance(value, int) and not isinstance(value, bool):
            return float(value)
        return plain(value, where, depth)
    if ty == "ListNode":
        return encode_list_node(value, where, depth)
    if ty == "TreeNode":
        return encode_tree(value, where, depth)
    if ty == "CyclicListNode":
        return encode_cyclic_list(value, where, depth)
    if ty == "RandomListNode":
        return encode_random_list(value, where, depth)
    if ty == "GraphNode":
        return encode_graph(value, where, depth)
    return plain(value, where, depth)


def _node_val(node, where, depth):
    try:
        val = node.val
    except AttributeError:
        raise OutputError(f"{where} is a {type(node).__name__}, not a node with .val") from None
    return plain(val, where, depth)


def encode_list_node(head, where, depth=0):
    out = []
    seen = set()
    node = head
    inner = _nested(where, depth)
    while node is not None:
        if id(node) in seen:
            raise OutputError(f"{where} is a linked list with a cycle")
        seen.add(id(node))
        out.append(_node_val(node, where, inner))
        node = getattr(node, "next", None)
    return out


def encode_tree(root, where, depth=0):
    if root is None:
        return []
    out = []
    seen = set()
    inner = _nested(where, depth)
    queue = collections.deque([root])
    while queue:
        node = queue.popleft()
        if node is None:
            out.append(None)
            continue
        if id(node) in seen:
            raise OutputError(f"{where} is a tree with a cycle or a shared node")
        seen.add(id(node))
        out.append(_node_val(node, where, inner))
        queue.append(getattr(node, "left", None))
        queue.append(getattr(node, "right", None))
    while out and out[-1] is None:
        out.pop()
    return out


def encode_node_in(index, node, where, depth):
    """A node of a tree argument, as its value; a returned one must be a node of that tree."""
    if node is None:
        return None
    ids, _ = _case.trees.get(index, ((), None))
    if id(node) not in ids:
        _case.reject(NOT_IN_TREE)
    return _node_val(node, where, depth)


def encode_cyclic_list(head, where, depth=0):
    """`[v, …]`, or `{"values": [v, …], "pos": p}` when the tail links back to node `p`."""
    out = []
    index = {}
    inner = _nested(where, depth)
    node = head
    while node is not None:
        pos = index.get(id(node))
        if pos is not None:
            return {"values": out, "pos": pos}
        index[id(node)] = len(out)
        out.append(_node_val(node, where, inner))
        node = getattr(node, "next", None)
    return out


def encode_random_list(head, where, depth=0):
    """`[[val, random], …]`, `random` being the index of the node it points to, or null."""
    nodes = []
    index = {}
    inner = _nested(where, depth)
    node = head
    while node is not None:
        if id(node) in index:
            raise OutputError(f"{where} is a linked list with a cycle")
        index[id(node)] = len(nodes)
        nodes.append(node)
        node = getattr(node, "next", None)
    out = []
    for i, node in enumerate(nodes):
        if id(node) in _case.origin:
            _case.reject(SHARED_LIST)
        random = getattr(node, "random", None)
        if random is None:
            pointer = None
        elif id(random) in index:
            pointer = index[id(random)]
        elif id(random) in _case.origin:
            _case.reject(SHARED_RANDOM.format(i))
            pointer = _case.origin[id(random)]
        else:
            raise OutputError(f"{where}: node {i}'s random pointer leads to a node not in the list")
        out.append([_node_val(node, where, _nested(where, inner)), pointer])
    return out


def encode_graph(start, where, depth=0):
    """The adjacency list of the nodes reachable from `start`, whose values must be 1 to n."""
    if start is None:
        return []
    inner = _nested(where, depth)
    order = [start]
    seen = {id(start)}
    adjacent = []
    i = 0
    while i < len(order):
        node = order[i]
        i += 1
        if id(node) in _case.origin:
            _case.reject(SHARED_GRAPH)
        neighbors = as_list(getattr(node, "neighbors", None))
        if neighbors is None:
            raise OutputError(f"{where} has a node whose neighbors are not a list")
        adjacent.append(neighbors)
        for neighbor in neighbors:
            if id(neighbor) not in seen:
                seen.add(id(neighbor))
                order.append(neighbor)
    n = len(order)
    value_of = {}
    taken = set()
    for node in order:
        val = _node_val(node, where, inner)
        if isinstance(val, bool) or not isinstance(val, int) or not 1 <= val <= n:
            raise OutputError(
                f"{where} is a graph of {n} nodes with a node valued {val!r}; its values must be "
                f"1 to {n}, each once"
            )
        if val in taken:
            raise OutputError(
                f"{where} is a graph of {n} nodes with two nodes valued {val}; its values must be "
                f"1 to {n}, each once"
            )
        value_of[id(node)] = val
        taken.add(val)
    # The clone of the given node is node 1, whose value every input graph starts from.
    if value_of[id(start)] != 1:
        _case.reject(NOT_START)
    out = [None] * n
    for node, neighbors in zip(order, adjacent):
        out[value_of[id(node)] - 1] = [value_of[id(neighbor)] for neighbor in neighbors]
    return out


# --- Errors --------------------------------------------------------------------------------------


def _user_frames(tb, solution_path):
    """The innermost user frames of `tb` (those in solution.py), and how many were left out."""
    kept = collections.deque(maxlen=TRACEBACK_FRAMES)
    total = 0
    for frame, lineno in traceback.walk_tb(tb):
        if frame.f_code.co_filename == solution_path:
            total += 1
            kept.append((frame, lineno))
    return kept, total - len(kept)


def describe(exc, solution_path):
    """`type`, `message` and a `traceback` trimmed to the user's frames."""
    frames, omitted = _user_frames(exc.__traceback__, solution_path)
    lines = ["Traceback (most recent call last):\n"] if frames else []
    if omitted:
        lines.append(f"  ... {omitted} earlier frames not shown\n")
    if frames:
        summary = traceback.StackSummary.extract(iter(frames), lookup_lines=True)
        for fs in summary:
            fs.filename = SOLUTION_FILE
        lines.extend(summary.format())
    lines.extend(traceback.format_exception_only(type(exc), exc))
    text, _ = cut("".join(lines))
    try:
        message = str(exc)
    except BaseException:  # noqa: BLE001 - a user's __str__ can raise anything
        message = "<the exception's message could not be read>"
    return {
        "type": clean(type(exc).__name__),
        "message": cut(message)[0],
        "traceback": text,
    }


# --- Deep recursion ------------------------------------------------------------------------------
#
# CPython 3.12 caps C-level recursion (about 3,300 levels through the C `functools.cache`) whatever
# the recursion limit is. A cache written in Python recurses as plain Python calls, which only the
# recursion limit and the stack bound, so the harness replaces `functools.cache` and
# `functools.lru_cache` before the solution imports them.

# The cache's wrapper, generated per parameter list. With the cached function's own parameters it
# needs no `*args, **kwds`, whose dict on every call costs a third of the time; keyword calls still
# work. `_mc_` names are the harness's own.
_CACHE_TEMPLATE = """\
def _mc_make(_mc_cache, _mc_call, _mc_missing, _mc_info):
    _mc_lookup = _mc_cache.get
    _mc_hits = _mc_misses = 0

    def wrapper({params}):
        nonlocal _mc_hits, _mc_misses
        _mc_key = {key}
        _mc_result = _mc_lookup(_mc_key, _mc_missing)
        if _mc_result is not _mc_missing:
            _mc_hits += 1
            return _mc_result
        _mc_misses += 1
        _mc_result = _mc_call({args})
        _mc_cache[_mc_key] = _mc_result
        return _mc_result

    def cache_info():
        return _mc_info(_mc_hits, _mc_misses, None, len(_mc_cache))

    def cache_clear():
        nonlocal _mc_hits, _mc_misses
        _mc_cache.clear()
        _mc_hits = _mc_misses = 0

    return wrapper, cache_info, cache_clear
"""
# Any arguments at all: keyed on the positional ones, or on them and the keyword items.
_GENERIC_SHAPE = (
    "*_mc_args, **_mc_kwds",
    "(_mc_args, _mc_missing, tuple(_mc_kwds.items())) if _mc_kwds else _mc_args",
    "*_mc_args, **_mc_kwds",
)
_CO_VARARGS = 0x04
_CO_VARKEYWORDS = 0x08
_makers = {}


def _cache_shape(user_function):
    """The wrapper's parameters, its key and its call, mirroring `user_function`'s parameters."""
    code = getattr(user_function, "__code__", None)
    if type(user_function) is not types.FunctionType or code.co_flags & (
        _CO_VARARGS | _CO_VARKEYWORDS
    ):
        return _GENERIC_SHAPE
    positional = code.co_varnames[: code.co_argcount]
    keyword = code.co_varnames[code.co_argcount : code.co_argcount + code.co_kwonlyargcount]
    if any(name.startswith("_mc_") for name in positional + keyword):
        return _GENERIC_SHAPE
    params = list(positional)
    if code.co_posonlyargcount:
        params.insert(code.co_posonlyargcount, "/")
    if keyword:
        params.append("*")
        params.extend(keyword)
    names = positional + keyword
    key = f"({', '.join(names)},)" if names else "()"
    args = ", ".join(list(positional) + [f"{k}={k}" for k in keyword])
    return ", ".join(params), key, args


def unbounded_cache(user_function):
    """`functools.cache` (and `lru_cache(maxsize=None)`) as a lean Python wrapper.

    A dict keyed on the arguments; close to the C version's speed, where the standard library's
    pure-Python one is four times slower. It has `cache_info`, `cache_clear` and
    `cache_parameters`, and works on methods.
    """
    shape = _cache_shape(user_function)
    make = _makers.get(shape)
    if make is None:
        params, key, args = shape
        namespace = {}
        source = _CACHE_TEMPLATE.format(params=params, key=key, args=args)
        exec(compile(source, "<morecode cache>", "exec"), namespace)  # noqa: S102 - our template
        make = _makers[shape] = namespace["_mc_make"]
    wrapper, cache_info, cache_clear = make({}, user_function, object(), functools._CacheInfo)
    if shape is not _GENERIC_SHAPE:
        wrapper.__defaults__ = user_function.__defaults__
        wrapper.__kwdefaults__ = (
            dict(user_function.__kwdefaults__) if user_function.__kwdefaults__ else None
        )
    wrapper.cache_info = cache_info
    wrapper.cache_clear = cache_clear
    wrapper.cache_parameters = lambda: {"maxsize": None, "typed": False}
    return functools.update_wrapper(wrapper, user_function)


def _pure_python_functools():
    """`functools` without its C accelerator, for its pure-Python `lru_cache`."""
    saved = sys.modules.get("_functools")
    sys.modules["_functools"] = None
    try:
        spec = importlib.util.find_spec("functools")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module
    finally:
        if saved is None:
            del sys.modules["_functools"]
        else:
            sys.modules["_functools"] = saved


def deepen():
    sys.setrecursionlimit(RECURSION_LIMIT)
    py_lru_cache = _pure_python_functools().lru_cache

    def lru_cache(maxsize=128, typed=False):
        # Unbounded: the lean wrapper. Bounded or typed: the standard library's pure-Python one.
        if maxsize is None and not typed:
            return unbounded_cache
        return py_lru_cache(maxsize, typed)

    functools.lru_cache = functools.update_wrapper(lru_cache, py_lru_cache)
    functools.cache = unbounded_cache


# --- The solution --------------------------------------------------------------------------------

PRELUDE = """\
from typing import *
import bisect, collections, functools, heapq, itertools, math, operator, random, re, string
from bisect import bisect_left, bisect_right, insort
from collections import Counter, OrderedDict, defaultdict, deque
from functools import cache, cmp_to_key, lru_cache, reduce
from heapq import heapify, heappop, heappush, heappushpop, heapreplace, nlargest, nsmallest
from itertools import accumulate, combinations, permutations, product
from math import ceil, floor, gcd, inf, isqrt, sqrt
"""


def compile_solution(path):
    """The compiled solution, or a `syntax_error` line."""
    with open(path, "rb") as f:
        source = f.read()
    try:
        return compile(source, path, "exec", dont_inherit=True), None
    except (
        RecursionError,
        MemoryError,
    ) as e:  # an expression too deeply nested to compile
        return None, {
            "case": None,
            "status": "syntax_error",
            "type": type(e).__name__,
            "line": None,
            "column": None,
            "message": cut(str(e) or "out of memory while compiling")[0],
            "text": None,
        }
    except SyntaxError as e:
        return None, {
            "case": None,
            "status": "syntax_error",
            "type": type(e).__name__,
            "line": e.lineno,
            "column": e.offset,
            "message": cut(e.msg or str(e))[0],
            "text": cut(e.text.rstrip("\n"))[0] if e.text else None,
        }
    except ValueError as e:  # e.g. a null byte, on interpreters that raise ValueError for it
        return None, {
            "case": None,
            "status": "syntax_error",
            "type": type(e).__name__,
            "line": None,
            "column": None,
            "message": cut(str(e))[0],
            "text": None,
        }


def load_solution(code, path):
    """Runs solution.py as the module `solution` and returns the class to instantiate."""
    module = types.ModuleType("solution")
    module.__file__ = path
    module.ListNode = ListNode
    module.TreeNode = TreeNode
    module.Node = node_class()
    exec(compile(PRELUDE, "<prelude>", "exec"), module.__dict__)
    sys.modules["solution"] = module
    exec(code, module.__dict__)
    cls = module.__dict__.get(SPEC["class"])
    if cls is None:
        raise NameError(f"solution.py does not define class {SPEC['class']}")
    methods = [SPEC["method"], *(DESIGN or ()), *([DECODE] if DECODE is not None else [])]
    for name in methods:
        if not callable(getattr(cls, name, None)):
            raise AttributeError(f"class {SPEC['class']} has no method {name}")
    return cls


# --- Running -------------------------------------------------------------------------------------


def run_case(index, cls, raw_args, solution_path):
    global _case
    _case = CaseNodes()
    if DESIGN is not None or DECODE is not None:
        run_class_case(index, cls, raw_args, solution_path)
        return
    params = SPEC["params"]
    out = Capture()
    err = Capture()
    line = {"case": index}
    saved = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = out, err
    elapsed = 0
    args = returned = None
    try:
        args = decode_args(raw_args)
        instance = cls()
        method = getattr(instance, SPEC["method"])
        watch = Stopwatch()
        try:
            returned = method(*args)
        finally:
            elapsed = watch.elapsed_ns()
            # A forked process ends as the method returns or raises, before encoding anything,
            # with the status its parent would see from a plain Python process.
            only_the_harness(exit_code(sys.exception()))
        line["status"] = "ok"
        returns = SPEC["returns"]
        # A method that returns nothing: whatever came back is ignored.
        _case.returning = True
        try:
            line["output"] = (
                None if returns is None else encode(returns, returned, "the return value")
            )
        except OutputError:
            # A copy that shares nodes may not be writable either: the sharing is the answer.
            if _case.rejected is None:
                raise
            line["output"] = None
        finally:
            _case.returning = False
        if _case.rejected is not None:
            line["rejected"] = _case.rejected
        if SPEC["after"]:
            line["after"] = [
                encode(ty, a, f"argument {i + 1} after the call")
                for i, (ty, a) in enumerate(zip(params, args, strict=True))
            ]
    except OutputError as e:
        line = output_error(index, str(e))
    except BaseException as e:  # noqa: BLE001 - SystemExit and KeyboardInterrupt are the user's too
        line = {"case": index, "status": "exception", **describe(e, solution_path)}
    finally:
        sys.stdout, sys.stderr = saved
    line["time_ns"] = elapsed
    line["stdout"], line["stdout_truncated"] = out.text(), out.truncated
    line["stderr"], line["stderr_truncated"] = err.text(), err.truncated
    # The result lives on in `line` alone, so dropping it frees it.
    args = returned = None
    _case = CaseNodes()
    try:
        emit(line)
    except (TypeError, ValueError, RecursionError) as e:
        fallback = output_error(index, f"the result cannot be written as JSON: {e}")
        emit(_with_case_fields(fallback, line))
    except MemoryError:
        # Writing a large result needs copies of it, which a memory limit enforced by the
        # address-space rlimit refuses: that is the case running out of memory, as if it had
        # raised `MemoryError` itself.
        kept = {key: line[key] for key in _CASE_FIELDS}
        line = None
        message = "out of memory while writing the result"
        emit(
            {
                "case": index,
                "status": "exception",
                "type": "MemoryError",
                "message": message,
                "traceback": f"MemoryError: {message}\n",
                **kept,
            }
        )


_CASE_FIELDS = ("time_ns", "stdout", "stdout_truncated", "stderr", "stderr_truncated")


# --- Design problems and round trips -------------------------------------------------------------
#
# A design problem's case constructs the class with the first arguments and makes the calls of the
# last one on that instance, each `[method, arg, ...]`; its output is the list of the results. A
# round trip's case encodes its one argument with one instance and decodes the result with another;
# its output is what the decoding returned. Either way the time is that of the user's calls alone.

# A call as shown in a message is cut at this many characters.
CALL_SHOWN = 60


class Calls:
    """The time spent in the user's calls so far, and the call running, to name it if it fails."""

    def __init__(self):
        self.ns = 0
        self.at = None

    def call(self, fn, *args):
        watch = Stopwatch()
        try:
            return fn(*args)
        finally:
            self.ns += watch.elapsed_ns()
            # A forked process ends as the call returns or raises, before encoding anything.
            only_the_harness(exit_code(sys.exception()))


def call_text(call):
    """`push(-2)`: a call of a case as the user reads it, cut when long."""
    text = f"{call[0]}({', '.join(_dumps(a, ensure_ascii=False) for a in call[1:])})"
    return text if len(text) <= CALL_SHOWN else text[:CALL_SHOWN] + "…)"


def conforms(ty, value):
    """Whether `value` is of the type `ty`, as a round trip's encoded form must be."""
    if isinstance(ty, dict):
        return isinstance(value, list) and all(conforms(ty["list"], v) for v in value)
    if ty == "int":
        return isinstance(value, int) and not isinstance(value, bool)
    if ty == "float":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    if ty == "bool":
        return isinstance(value, bool)
    if ty == "str":
        return isinstance(value, str)
    return value is None or hasattr(value, "val")


def run_calls(cls, raw_args, calls):
    params = SPEC["params"]
    init = [decode(ty, v) for ty, v in zip(params, raw_args[:-1], strict=True)]
    calls.at = f"the constructor, {SPEC['class']}()"
    instance = calls.call(cls, *init)
    init = None
    results = []
    for i, call in enumerate(raw_args[-1]):
        name = call[0]
        method = DESIGN[name]
        args = [decode(ty, v) for ty, v in zip(method["params"], call[1:], strict=True)]
        calls.at = f"call {i + 1}, {call_text(call)}"
        returned = calls.call(getattr(instance, name), *args)
        returns = method["returns"]
        # A method that returns nothing: whatever came back is ignored.
        if returns is None:
            results.append(None)
        else:
            results.append(encode(returns, returned, f"the result of {calls.at},"))
        args = returned = None
    calls.at = None
    return results


def run_round_trip(cls, raw_args, calls):
    (ty,) = SPEC["params"]
    encode_name, intermediate = SPEC["method"], SPEC["returns"]
    value = decode(ty, raw_args[0])
    calls.at = f"the constructor, {SPEC['class']}()"
    encoder = calls.call(cls)
    decoder = calls.call(cls)
    calls.at = encode_name
    encoded = calls.call(getattr(encoder, encode_name), value)
    value = None
    if not conforms(intermediate, encoded):
        raise OutputError(
            f"{encode_name} returned a {type(encoded).__name__}, where the signature says "
            f"{type_name(intermediate)}"
        )
    calls.at = f"{DECODE}, given what {encode_name} returned"
    decoded = calls.call(getattr(decoder, DECODE), encoded)
    encoded = None
    calls.at = None
    return encode(ty, decoded, f"what {DECODE} returned")


def run_class_case(index, cls, raw_args, solution_path):
    """A case of a design problem or a round trip; its line is the same shape as a method's."""
    out = Capture()
    err = Capture()
    line = {"case": index}
    saved = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = out, err
    calls = Calls()
    try:
        run = run_calls if DESIGN is not None else run_round_trip
        output = run(cls, raw_args, calls)
        line["status"] = "ok"
        line["output"] = output
        output = None
    except OutputError as e:
        line = output_error(index, str(e))
    except BaseException as e:  # noqa: BLE001 - SystemExit and KeyboardInterrupt are the user's too
        described = describe(e, solution_path)
        if calls.at is not None:
            described["message"] = cut(f"{described['message']} (in {calls.at})")[0]
            described["traceback"] = cut(f"In {calls.at}:\n{described['traceback']}")[0]
        line = {"case": index, "status": "exception", **described}
    finally:
        sys.stdout, sys.stderr = saved
    line["time_ns"] = calls.ns
    line["stdout"], line["stdout_truncated"] = out.text(), out.truncated
    line["stderr"], line["stderr_truncated"] = err.text(), err.truncated
    try:
        emit(line)
    except (TypeError, ValueError, RecursionError) as e:
        fallback = output_error(index, f"the result cannot be written as JSON: {e}")
        emit(_with_case_fields(fallback, line))
    except MemoryError:
        kept = {key: line[key] for key in _CASE_FIELDS}
        line = None
        message = "out of memory while writing the result"
        emit(
            {
                "case": index,
                "status": "exception",
                "type": "MemoryError",
                "message": message,
                "traceback": f"MemoryError: {message}\n",
                **kept,
            }
        )


def _with_case_fields(fallback, line):
    for key in _CASE_FIELDS:
        fallback[key] = line[key]
    return fallback


def output_error(index, message):
    """The line for a result that cannot be written: an exception of the case, `OutputError`."""
    message = cut(message)[0]
    return {
        "case": index,
        "status": "exception",
        "type": "OutputError",
        "message": message,
        "traceback": cut(f"OutputError: {message}\n")[0],
    }


def main():
    solution_path = os.path.join(HERE, SOLUTION_FILE)
    code, error = compile_solution(solution_path)
    if error is not None:
        emit(error)
        return
    with open(os.path.join(HERE, CASES_FILE), "rb") as f:
        cases = json.load(f)
    try:
        cls = load_solution(code, solution_path)
    except BaseException as e:  # noqa: BLE001 - whatever the module's top level raises
        emit({"case": None, "status": "load_error", **describe(e, solution_path)})
        return
    # A process forked at the module's top level runs no case.
    only_the_harness()
    for index, raw_args in enumerate(cases):
        run_case(index, cls, raw_args, solution_path)


def _worker():
    try:
        main()
    except BaseException:  # noqa: BLE001 - a harness bug: say so on stderr and fail
        only_the_harness()
        sys.__stderr__.write("morecode harness: internal error\n" + traceback.format_exc())
        sys.__stderr__.flush()
        os._exit(70)


if __name__ == "__main__":
    _harness_pid = _getpid()
    _results = _open_results()
    deepen()
    threading.stack_size(STACK_SIZE)
    worker = threading.Thread(target=_worker, name="morecode-harness")
    worker.start()
    worker.join()
    _results.close()
    # Skip interpreter teardown: the user's threads and atexit hooks must not outlive the cases.
    # What was printed at import still goes out, unless the user replaced or closed the stream.
    for stream in (sys.stdout, sys.stderr, sys.__stdout__, sys.__stderr__):
        try:
            stream.flush()
        except BaseException:  # noqa: BLE001, S110 - None, closed, or the user's own object
            pass
    os._exit(0)

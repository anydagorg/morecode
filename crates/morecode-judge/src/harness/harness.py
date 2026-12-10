# The MoreCode harness. Generated per run by `morecode_judge::harness`; do not edit the copy in a
# run's working directory.
#
# It reads `solution.py` and `cases.json` from its own directory, calls the user's method once per
# case, and writes one JSON line per case to file descriptor 3. It never writes to stdout or stderr:
# those belong to the user's code. The protocol is in docs/architecture/judge.md, "Harness".

import collections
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

HERE = os.path.dirname(os.path.abspath(__file__))
SOLUTION_FILE = "solution.py"
CASES_FILE = "cases.json"
# Captured stdout and stderr, and a traceback, are each cut at this many UTF-8 bytes.
CAPTURE_LIMIT = 64 * 1024
# The worker thread's stack, and the interpreter's recursion limit: deep recursion must work.
STACK_SIZE = 256 * 1024 * 1024
RECURSION_LIMIT = 250_000
# How many of the user's frames a traceback keeps (the innermost ones).
TRACEBACK_FRAMES = 50
# The lowest descriptor the result pipe is moved to, away from the well-known 3.
RESULT_FD_MIN = 512

_perf_counter_ns = time.perf_counter_ns
_dumps = json.dumps


# --- The result channel ------------------------------------------------------------------------


def _open_results():
    """Moves the result pipe off fd 3 to a close-on-exec descriptor and returns a writer.

    A `print` cannot reach it, and neither can a child process; code in this process that goes
    looking for it can, which the sandbox, not the harness, contains.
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
    return open(fd, "wb", buffering=1 << 16, closefd=True)


_results = None


def emit(line):
    data = _dumps(line, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    _results.write(data.encode("utf-8") + b"\n")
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
# A type is "int", "float", "bool", "str", "ListNode", "TreeNode", or {"list": <type>}.


def type_name(ty):
    if isinstance(ty, dict):
        return f"list[{type_name(ty['list'])}]"
    return ty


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
    return value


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


def plain(value, where):
    """Any value built from None, bool, int, float, str, list, tuple and dict with str keys."""
    if value is None or isinstance(value, (bool, int)):
        return value
    if isinstance(value, float):
        return value if math.isfinite(value) else non_finite(value)
    if isinstance(value, str):
        return clean(value)
    if isinstance(value, (list, tuple)):
        return [plain(v, where) for v in value]
    if isinstance(value, dict):
        out = {}
        for k, v in value.items():
            if not isinstance(k, str):
                raise OutputError(f"{where} has a dict key of type {type(k).__name__}")
            out[clean(k)] = plain(v, where)
        return out
    raise OutputError(f"{where} is a {type(value).__name__}, which cannot be written as JSON")


def encode(ty, value, where):
    """A Python value as canonical JSON for `ty`.

    A value of the wrong type is written as it is (`plain`), so the checker reports a wrong answer
    showing what came back; only what JSON cannot hold at all is an error.
    """
    if isinstance(ty, dict):
        if isinstance(value, (list, tuple)):
            return [encode(ty["list"], v, where) for v in value]
        return plain(value, where)
    if ty == "float":
        if isinstance(value, int) and not isinstance(value, bool):
            return float(value)
        return plain(value, where)
    if ty == "ListNode":
        return encode_list_node(value, where)
    if ty == "TreeNode":
        return encode_tree(value, where)
    return plain(value, where)


def _node_val(node, where):
    try:
        return plain(node.val, where)
    except AttributeError:
        raise OutputError(f"{where} is a {type(node).__name__}, not a node with .val") from None


def encode_list_node(head, where):
    out = []
    seen = set()
    node = head
    while node is not None:
        if id(node) in seen:
            raise OutputError(f"{where} is a linked list with a cycle")
        seen.add(id(node))
        out.append(_node_val(node, where))
        node = getattr(node, "next", None)
    return out


def encode_tree(root, where):
    if root is None:
        return []
    out = []
    seen = set()
    queue = collections.deque([root])
    while queue:
        node = queue.popleft()
        if node is None:
            out.append(None)
            continue
        if id(node) in seen:
            raise OutputError(f"{where} is a tree with a cycle or a shared node")
        seen.add(id(node))
        out.append(_node_val(node, where))
        queue.append(getattr(node, "left", None))
        queue.append(getattr(node, "right", None))
    while out and out[-1] is None:
        out.pop()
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


def _pure_python_functools():
    """`functools` without its C accelerator.

    CPython 3.12 caps C-level recursion (about 3,300 levels through `functools.cache`) whatever the
    recursion limit is. The pure-Python `lru_cache` recurses as plain Python calls, which only the
    recursion limit bounds.
    """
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
    py = _pure_python_functools()
    functools.lru_cache = py.lru_cache
    functools.cache = py.cache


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
    exec(compile(PRELUDE, "<prelude>", "exec"), module.__dict__)
    sys.modules["solution"] = module
    exec(code, module.__dict__)
    cls = module.__dict__.get(SPEC["class"])
    if cls is None:
        raise NameError(f"solution.py does not define class {SPEC['class']}")
    if not callable(getattr(cls, SPEC["method"], None)):
        raise AttributeError(f"class {SPEC['class']} has no method {SPEC['method']}")
    return cls


# --- Running -------------------------------------------------------------------------------------


def run_case(index, cls, raw_args, solution_path):
    params = SPEC["params"]
    out = Capture()
    err = Capture()
    line = {"case": index}
    saved = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = out, err
    elapsed = 0
    try:
        args = [decode(ty, v) for ty, v in zip(params, raw_args, strict=True)]
        instance = cls()
        method = getattr(instance, SPEC["method"])
        start = _perf_counter_ns()
        try:
            returned = method(*args)
        finally:
            elapsed = _perf_counter_ns() - start
        line["status"] = "ok"
        returns = SPEC["returns"]
        if returns is None:
            line["output"] = plain(returned, "the return value")
        else:
            line["output"] = encode(returns, returned, "the return value")
        if SPEC["after"]:
            line["after"] = [
                encode(ty, a, f"argument {i + 1} after the call")
                for i, (ty, a) in enumerate(zip(params, args, strict=True))
            ]
    except OutputError as e:
        line = {
            "case": index,
            "status": "exception",
            "type": "OutputError",
            "message": cut(str(e))[0],
            "traceback": "",
        }
    except BaseException as e:  # noqa: BLE001 - SystemExit and KeyboardInterrupt are the user's too
        line = {"case": index, "status": "exception", **describe(e, solution_path)}
    finally:
        sys.stdout, sys.stderr = saved
    line["time_ns"] = elapsed
    line["stdout"], line["stdout_truncated"] = out.text(), out.truncated
    line["stderr"], line["stderr_truncated"] = err.text(), err.truncated
    try:
        emit(line)
    except (TypeError, ValueError, RecursionError) as e:
        emit(
            {
                "case": index,
                "status": "exception",
                "type": "OutputError",
                "message": cut(f"the result cannot be written as JSON: {e}")[0],
                "traceback": "",
                "time_ns": elapsed,
                "stdout": line["stdout"],
                "stdout_truncated": line["stdout_truncated"],
                "stderr": line["stderr"],
                "stderr_truncated": line["stderr_truncated"],
            }
        )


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
    for index, raw_args in enumerate(cases):
        run_case(index, cls, raw_args, solution_path)


def _worker():
    try:
        main()
    except BaseException:  # noqa: BLE001 - a harness bug: say so on stderr and fail
        sys.__stderr__.write("morecode harness: internal error\n" + traceback.format_exc())
        sys.__stderr__.flush()
        os._exit(70)


if __name__ == "__main__":
    _results = _open_results()
    deepen()
    threading.stack_size(STACK_SIZE)
    worker = threading.Thread(target=_worker, name="morecode-harness")
    worker.start()
    worker.join()
    _results.close()
    # Skip interpreter teardown: the user's threads and atexit hooks must not outlive the cases.
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(0)

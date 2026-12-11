"""Calls the problem's check.py on one case and writes the answer on file descriptor 3.

Without an argument it judges: the request on standard input is one JSON object with args, after,
returned and expected, and check() is called. With the argument "expected" it derives a case's
expected value: the request has args, after and returned (the reference solution's call), and
expected() is called.

The answer is one JSON line: {"verdict": "pass"}, {"verdict": "fail", "reason": ...},
{"verdict": "expected", "value": ...} or {"verdict": "error", "message": ...}.
"""

import importlib.util
import json
import os
import sys
import traceback

CHECK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "check.py")


NON_FINITE = {"NaN": float("nan"), "Infinity": float("inf"), "-Infinity": float("-inf")}


def floats(obj):
    """The harness writes a float JSON cannot hold as {"float": "NaN"} (or "Infinity",
    "-Infinity"); check.py gets the float itself. No case value is an object, so nothing else
    looks like that."""
    if len(obj) == 1:
        tag = obj.get("float")
        if isinstance(tag, str) and tag in NON_FINITE:
            return NON_FINITE[tag]
    return obj


def load():
    spec = importlib.util.spec_from_file_location("check", CHECK)
    module = importlib.util.module_from_spec(spec)
    sys.modules["check"] = module
    spec.loader.exec_module(module)
    return module


def derive(request):
    value = load().expected(request["args"], request["after"], request["returned"])
    # What a case can store: strict JSON (no NaN or infinity), valid UTF-8.
    try:
        line = json.dumps(value, ensure_ascii=False, allow_nan=False)
        value = json.loads(line.encode("utf-8"))
    except (TypeError, ValueError, RecursionError) as error:
        why = traceback.format_exception_only(error)[-1].strip()
        message = f"expected() returned a value JSON cannot hold: {why}"
        return {"verdict": "error", "message": text(message)}
    return {"verdict": "expected", "value": value}


def judge(request):
    reason = load().check(
        request["args"], request["after"], request["returned"], request["expected"]
    )
    if reason is None:
        return {"verdict": "pass"}
    if isinstance(reason, str):
        return {"verdict": "fail", "reason": text(reason)}
    kind = type(reason).__name__
    return {"verdict": "error", "message": f"check() returned {kind}, not None or str"}


def text(value):
    """A str that is valid UTF-8: a lone surrogate would make the line unreadable."""
    return str(value).encode("utf-8", "replace").decode("utf-8")


def describe(error):
    """One line: the exception, and the line of check.py it came from."""
    if isinstance(error, SyntaxError) and error.filename == CHECK:
        message, line = f"{type(error).__name__}: {error.msg}", error.lineno
    else:
        message = traceback.format_exception_only(error)[-1].strip()
        frames = traceback.extract_tb(error.__traceback__)
        lines = [frame.lineno for frame in frames if frame.filename == CHECK]
        line = lines[-1] if lines else None
    if line is not None:
        message += f" (check.py line {line})"
    return text(message)


def main():
    try:
        request = json.loads(sys.stdin.buffer.read(), object_hook=floats)
        answer = derive if sys.argv[1:] == ["expected"] else judge
        verdict = answer(request)
    # SystemExit included: a script that exits must not pass for one that judged.
    except BaseException as error:
        verdict = {"verdict": "error", "message": describe(error)}
    with os.fdopen(3, "w", encoding="utf-8") as results:
        results.write(json.dumps(verdict) + "\n")


main()

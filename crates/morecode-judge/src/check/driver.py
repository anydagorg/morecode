"""Calls the problem's check.py on one case and writes the verdict on file descriptor 3.

The request is one JSON object on standard input: args, after, returned, expected.
The verdict is one JSON line: {"verdict": "pass"}, {"verdict": "fail", "reason": ...} or
{"verdict": "error", "message": ...}.
"""

import importlib.util
import json
import os
import sys
import traceback

CHECK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "check.py")


def judge():
    request = json.loads(sys.stdin.buffer.read())
    spec = importlib.util.spec_from_file_location("check", CHECK)
    module = importlib.util.module_from_spec(spec)
    sys.modules["check"] = module
    spec.loader.exec_module(module)
    reason = module.check(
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
        verdict = judge()
    # SystemExit included: a script that exits must not pass for one that judged.
    except BaseException as error:
        verdict = {"verdict": "error", "message": describe(error)}
    with os.fdopen(3, "w", encoding="utf-8") as results:
        results.write(json.dumps(verdict) + "\n")


main()

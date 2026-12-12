"""Time Based Key-Value Store: the inputs of its cases (scripts/content/build_cases.py). No source
has any, so they are all here. A case's one argument is its calls.
"""

import random
import string

ALPHABET = string.ascii_lowercase + string.digits
LATEST = 10**7


def calls(text):
    """`"s:k:v:3 g:k:5"` as calls: set(key, value, timestamp) and get(key, timestamp)."""
    out = []
    for item in text.split():
        kind, *args = item.split(":")
        if kind == "s":
            out.append(["set", args[0], args[1], int(args[2])])
        else:
            out.append(["get", args[0], int(args[1])])
    return out


def word(rng, longest):
    return "".join(rng.choices(ALPHABET, k=rng.randint(1, longest)))


def mixed(rng, count, keys, longest, step):
    """`count` calls over a few keys; gets ask around the times already set, so most hit."""
    stock = [word(rng, longest) for _ in range(keys)]
    out, now = [], 0
    for _ in range(count):
        key = rng.choice(stock)
        if rng.random() < 0.5:
            now += rng.randint(1, step)
            out.append(["set", key, word(rng, longest), now])
        else:
            out.append(["get", key, max(1, rng.randint(0, now + step))])
    return out


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [calls("s:door:open:3 g:door:3 g:door:9 s:door:shut:10 g:door:9 g:door:10")],
    [calls("g:lamp:5 s:lamp:on:8 g:lamp:7 g:lamp:8")],
    [calls("s:a:x1:1 s:b:y1:2 s:a:x2:4 g:a:3 g:b:3 g:a:100 g:c:100")],
]


def _edges():
    """Inputs of our own: before, between, at and after the times set; repeats; random calls."""
    yield [calls("g:a:1")]
    yield [calls("s:a:b:1 g:a:1")]
    # One key, asked at every time around its entries.
    yield [calls("s:k:v1:2 s:k:v2:4 s:k:v3:6 g:k:1 g:k:2 g:k:3 g:k:4 g:k:5 g:k:6 g:k:7")]
    # The same value set again, and a value that comes back.
    yield [calls("s:k:on:1 s:k:on:5 s:k:off:9 s:k:on:12 g:k:4 g:k:8 g:k:11 g:k:12")]
    # A key that only starts after another's entries: its own times decide.
    yield [calls("s:a:1:1 s:a:2:2 s:b:3:3 g:b:1 g:b:2 g:b:3 g:a:3")]
    yield [calls(f"s:k:first:1 s:k:last:{LATEST} g:k:{LATEST - 1} g:k:{LATEST} g:k:1")]
    yield [calls(f"s:{'k' * 100}:{'9' * 100}:7 g:{'k' * 100}:7 g:{'k' * 99}:7")]
    rng = random.Random("morecode:time-map:small")
    for count, keys, longest, step in (
        (10, 1, 2, 3),
        (20, 2, 3, 2),
        (30, 3, 4, 5),
        (50, 2, 5, 1),
        (80, 5, 6, 100),
        (120, 4, 3, 10**5),
        (200, 10, 8, 20),
    ):
        for _ in range(3):
            yield [mixed(rng, count, keys, longest, step)]


CASES = list(_edges())


def valid(calls) -> bool:
    """The constraints of problem.md."""
    last = 0
    for name, *args in calls:
        *words, timestamp = args
        if not all(1 <= len(w) <= 100 and set(w) <= set(ALPHABET) for w in words):
            return False
        if not 1 <= timestamp <= LATEST:
            return False
        if name == "set":
            if timestamp <= last:
                return False
            last = timestamp
    return len(calls) <= 2 * 10**5


def large(rng):
    """Thousands of calls and long histories, each case under 128 KiB."""
    yield [mixed(rng, 3600, 3, 6, 100)]
    yield [mixed(rng, 3000, 200, 10, 1000)]
    # One long history, asked about its beginning: slow for a get that scans from the newest.
    history = [["set", "k", f"v{i % 100}", i * 2 + 2] for i in range(2400)]
    yield [history + [["get", "k", rng.randint(1, 200)] for _ in range(1800)]]
    # Values and keys at their longest.
    yield [mixed(rng, 700, 5, 100, 10**4)]


# A second solution of our own: every set kept in one list, and each get looks through all of it.
ALTERNATIVE = """
class TimeMap:
    def __init__(self):
        self.log = []

    def set(self, key, value, timestamp):
        self.log.append((timestamp, key, value))

    def get(self, key, timestamp):
        best, found = 0, ""
        for time, name, value in self.log:
            if time > timestamp:
                break
            if name == key and time > best:
                best, found = time, value
        return found
"""

"""LRU Cache: the inputs of its cases (scripts/content/build_cases.py). No source has any, so they
are all here. A case's arguments are the capacity, then the calls.
"""

import random

TOP_KEY, TOP_VALUE = 10**4, 10**5


def calls(text):
    """`"p:1:10 g:1"` as calls: put(key, value) and get(key)."""
    out = []
    for item in text.split():
        kind, *args = item.split(":")
        out.append(["put" if kind == "p" else "get", *map(int, args)])
    return out


def mixed(rng, count, keys, values=99):
    """`count` calls on keys 0 to `keys - 1`."""
    return [
        ["put", rng.randrange(keys), rng.randint(0, values)]
        if rng.random() < 0.5
        else ["get", rng.randrange(keys)]
        for _ in range(count)
    ]


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [2, calls("p:1:10 p:2:20 g:1 p:3:30 g:2 g:3")],
    [2, calls("p:1:1 p:2:2 p:1:100 p:3:3 g:1 g:2")],
    [1, calls("g:7 p:7:5 g:7 p:8:6 g:7 g:8")],
]


def _edges():
    """Inputs of our own: what counts as a use, replacing, evicting, and random calls."""
    yield [1, calls("g:0")]
    yield [1, calls("p:0:0 g:0 p:0:5 g:0")]
    # A get that misses does not use anything.
    yield [2, calls("p:1:1 p:2:2 g:9 p:3:3 g:1 g:2 g:3")]
    # Replacing a value in a full cache removes nothing.
    yield [2, calls("p:1:1 p:2:2 p:2:22 g:1 g:2")]
    # A replaced key is the newest: the other one goes next.
    yield [2, calls("p:1:1 p:2:2 p:1:11 p:3:3 g:2 g:1 g:3")]
    # An evicted key comes back as new.
    yield [2, calls("p:1:1 p:2:2 p:3:3 g:1 p:1:111 g:2 g:3 g:1")]
    # A chain of gets reverses the order of eviction.
    yield [3, calls("p:1:1 p:2:2 p:3:3 g:3 g:2 g:1 p:4:4 g:3 p:5:5 g:2 g:1 g:4 g:5")]
    yield [3000, calls(f"p:{TOP_KEY}:{TOP_VALUE} g:{TOP_KEY} g:0 p:0:0 g:0")]
    rng = random.Random("morecode:lru:small")
    for count, capacity, keys in (
        (10, 1, 3),
        (20, 2, 4),
        (30, 2, 3),
        (50, 3, 6),
        (80, 5, 8),
        (120, 10, 15),
        (200, 4, 20),
    ):
        for _ in range(3):
            yield [capacity, mixed(rng, count, keys)]


CASES = list(_edges())


def valid(capacity, calls) -> bool:
    """The constraints of problem.md."""
    return (
        1 <= capacity <= 3000
        and len(calls) <= 2 * 10**5
        and all(
            0 <= args[0] <= TOP_KEY and (name == "get" or 0 <= args[1] <= TOP_VALUE)
            for name, *args in calls
        )
    )


def large(rng):
    """Thousands of calls on a large cache, each case under 128 KiB."""
    yield [3000, mixed(rng, 5800, 5000)]
    yield [100, mixed(rng, 5400, 130, TOP_VALUE)]
    # A full cache of 3000, then reads of the newest keys: slow for a list searched from the start.
    fill = [["put", key, key] for key in range(3000)]
    yield [3000, fill + [["get", rng.randrange(2500, 3000)] for _ in range(1800)]]
    # Every put evicts.
    yield [
        2000,
        [["put", key, key % 100] for key in range(4200)]
        + [["get", rng.randrange(2200, 4200)] for _ in range(900)],
    ]


# A second solution of our own: a plain dict, which keeps insertion order; using a key re-adds it.
ALTERNATIVE = """
class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.data = {}

    def get(self, key):
        if key not in self.data:
            return -1
        value = self.data.pop(key)
        self.data[key] = value
        return value

    def put(self, key, value):
        self.data.pop(key, None)
        if len(self.data) == self.capacity:
            del self.data[next(iter(self.data))]
        self.data[key] = value
"""

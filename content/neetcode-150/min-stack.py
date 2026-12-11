"""Min Stack: the inputs of its cases (scripts/content/build_cases.py). No source has any, so they
are all here. A case's one argument is its calls.
"""

import random

LOW, HIGH = -(2**31), 2**31 - 1


def calls(text):
    """`"5 2 min pop top"` as calls: a number is a push; pop, top and min are the other methods."""
    names = {"pop": ["pop"], "top": ["top"], "min": ["getMin"]}
    return [list(names[item]) if item in names else ["push", int(item)] for item in text.split()]


def mixed(rng, count, low, high):
    """`count` calls that never read or pop an empty stack."""
    out, size = [], 0
    for _ in range(count):
        kind = rng.choice(["push", "push", "push", "pop", "top", "getMin", "getMin"])
        if size == 0 or kind == "push":
            out.append(["push", rng.randint(low, high)])
            size += 1
        else:
            out.append([kind])
            size -= kind == "pop"
    return out


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [calls("5 2 7 min pop top pop min")],
    [calls("-1 -1 pop min top")],
    [calls("3 min 4 min 0 top min")],
]


def _edges():
    """Inputs of our own: repeats, orders, extremes, emptying the stack, and random calls."""
    yield [calls("0 top min")]
    # Ever smaller, then popped back one by one.
    yield [calls("5 4 3 2 1 min pop min pop min pop min pop min top")]
    # Ever larger: the minimum never moves.
    yield [calls("1 2 3 4 5 min pop min pop min top")]
    yield [calls("2 2 2 min pop min pop min top")]
    yield [calls(f"{LOW} {HIGH} min top pop top min")]
    yield [calls(f"{HIGH} min {LOW} min pop min {HIGH} min top")]
    # Emptied and filled again: the old minimum must be gone.
    yield [calls("-5 min pop 7 min top pop 9 min")]
    yield [calls("0 1 0 min pop min pop min top")]
    rng = random.Random("morecode:min-stack:small")
    for count, low, high in (
        (10, 0, 3),
        (20, -3, 3),
        (30, -10, 10),
        (50, -100, 100),
        (80, LOW, HIGH),
        (120, -1, 1),
        (200, -1000, 1000),
    ):
        for _ in range(3):
            yield [mixed(rng, count, low, high)]


CASES = list(_edges())


def valid(calls) -> bool:
    """The constraints of problem.md."""
    size = 0
    for name, *args in calls:
        if name == "push":
            if not LOW <= args[0] <= HIGH:
                return False
            size += 1
        elif size == 0:
            return False
        elif name == "pop":
            size -= 1
    return len(calls) <= 3 * 10**4


def large(rng):
    """Thousands of calls on a tall stack, each case under 128 KiB."""
    yield [mixed(rng, 6000, -1000, 1000)]
    yield [mixed(rng, 4500, LOW, HIGH)]
    # A tall stack asked for its minimum over and over: slow for a getMin that scans.
    yield [[["push", rng.randint(0, 99)] for _ in range(3500)] + [["getMin"]] * 3500]
    # The minimum changes at every push, then each is popped.
    yield [
        [["push", -i] for i in range(2000)]
        + [call for _ in range(1999) for call in (["pop"], ["getMin"])]
    ]


# A second solution of our own: each entry carries the minimum below it, in a chain of tuples.
ALTERNATIVE = """
class MinStack:
    def __init__(self):
        self.head = None

    def push(self, val):
        low = val if self.head is None or val < self.head[1] else self.head[1]
        self.head = (val, low, self.head)

    def pop(self):
        self.head = self.head[2]

    def top(self):
        return self.head[0]

    def getMin(self):
        return self.head[1]
"""

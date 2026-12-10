"""Interleaving String: the inputs of its cases (scripts/content/build_cases.py)."""

import string

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["abc", "xy", "axbyc"],
    ["abc", "xy", "abyxc"],
    ["", "code", "code"],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["", "", "a"],
    ["a", "", ""],
    ["a", "b", "ba"],
    ["a", "b", "a"],
    # The right characters, but one too many.
    ["a", "b", "abb"],
    # Taking from s1 first whenever possible fails here.
    ["aab", "aac", "aacaab"],
]


def valid(s1, s2, s3) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        len(s1) <= 100
        and len(s2) <= 100
        and len(s3) <= 200
        and all(c in string.ascii_lowercase for c in s1 + s2 + s3)
    )


def merge(rng, a, b):
    """A random merge of `a` and `b`."""
    from_a = [True] * len(a) + [False] * len(b)
    rng.shuffle(from_a)
    left, right = iter(a), iter(b)
    return "".join(next(left) if flag else next(right) for flag in from_a)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # Every split matches until the very last character: exponential without memoisation.
    yield ["a" * 100, "a" * 100, "a" * 199 + "b"]
    yield ["a" * 100, "a" * 100, "a" * 200]
    a = "".join(rng.choice("ab") for _ in range(100))
    b = "".join(rng.choice("ab") for _ in range(100))
    c = merge(rng, a, b)
    yield [a, b, c]
    # The same letters as a real merge, with two neighbouring different ones swapped.
    k = next(i for i in range(150, 199) if c[i] != c[i + 1])
    yield [a, b, c[:k] + c[k + 1] + c[k] + c[k + 2 :]]
    x = "".join(rng.choice(string.ascii_lowercase) for _ in range(100))
    y = "".join(rng.choice(string.ascii_lowercase) for _ in range(100))
    yield [x, y, merge(rng, x, y)]

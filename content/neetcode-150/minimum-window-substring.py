"""Minimum Window Substring: the inputs of its cases (scripts/content/build_cases.py)."""

from collections import Counter
from string import ascii_letters, ascii_lowercase

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["XAYBZCAB", "ABC"],
    ["banana", "nn"],
    ["abc", "aA"],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["a", "a"],
    ["a", "b"],
    ["a", "aa"],
    ["ab", "A"],
    # t is longer than s.
    ["xy", "xyz"],
    # The whole of s is the answer.
    ["abcd", "dcba"],
    # The answer is at the very start, then at the very end.
    ["abxxxxxa", "ba"],
    ["axxxxxab", "ab"],
    # Several shortest windows, all reading the same.
    ["abzzabzzab", "ab"],
    # Spare copies at the left end must be dropped.
    ["aaaaaaaaab", "ab"],
]


def shortest_windows(s, t):
    """Whether every shortest substring of `s` that covers `t` is the same string."""
    need = Counter(t)
    # positions[c] holds where c has occurred; the window ending at `right` can start no later
    # than the need[c]-th last of them, for every c.
    positions = {c: [] for c in need}
    starts = {}
    short = set(need)
    best, first = len(s) + 1, 0
    for right, c in enumerate(s):
        if c not in need:
            continue
        positions[c].append(right)
        if len(positions[c]) < need[c]:
            continue
        short.discard(c)
        starts[c] = positions[c][-need[c]]
        if short:
            continue
        left = min(starts.values())
        length = right - left + 1
        if length < best:
            best, first, unique = length, left, True
        elif length == best and unique:
            unique = s.startswith(s[first : first + best], left)
    return best > len(s) or unique


def valid(s, t) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    letters = set(ascii_letters)
    if not all(1 <= len(x) <= 10**5 and set(x) <= letters for x in (s, t)):
        return False
    return shortest_windows(s, t)


def noise(rng, k):
    return "".join(rng.choices(ascii_lowercase, k=k))


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # X, Y and Z far apart early on, and close together once near the end.
    s = (
        "X"
        + noise(rng, 20_000)
        + "Y"
        + noise(rng, 20_000)
        + "Z"
        + noise(rng, 50_000)
        + "ZqYqX"
        + noise(rng, 5_000)
    )
    yield [s, "XYZ"]
    # A long t: every window of 20,000 reads the same.
    yield ["a" * 50_000, "a" * 20_000]
    # No window, which takes the whole of s to find out.
    yield [noise(rng, 100_000), "abcZ"]
    # All 52 letters, each wanted many times.
    while True:
        s = "".join(rng.choices(ascii_letters, k=60_000))
        t = ascii_letters * 40
        if shortest_windows(s, t):
            yield [s, t]
            break

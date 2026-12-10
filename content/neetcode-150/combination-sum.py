"""Combination Sum: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[3, 4, 5], 12],
    [[9, 2, 6], 8],
    [[5, 7], 11],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[2], 1],
    [[2], 40],
    [[40], 40],
    [[40, 39, 38], 37],
    [[3], 40],
]


def count(candidates, target) -> int:
    """How many combinations add up to `target`."""
    ways = [1] + [0] * target
    for value in candidates:
        for total in range(value, target + 1):
            ways[total] += ways[total - value]
    return ways[target]


def valid(candidates, target) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(candidates) <= 30
        and all(2 <= x <= 40 for x in candidates)
        and len(set(candidates)) == len(candidates)
        and 1 <= target <= 40
        and count(candidates, target) < 150
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # All thirty of the larger values, in no particular order.
    values = list(range(11, 41))
    rng.shuffle(values)
    yield [values, 40]
    # Small values, added while the number of combinations stays under the limit: many long ones.
    for first in ([2, 3], [3, 4, 5], [5, 6, 7, 8]):
        chosen = list(first)
        rest = [x for x in range(2, 41) if x not in chosen]
        rng.shuffle(rest)
        for value in rest:
            if len(chosen) < 30 and count(chosen + [value], 40) < 150:
                chosen.append(value)
        rng.shuffle(chosen)
        yield [chosen, 40]

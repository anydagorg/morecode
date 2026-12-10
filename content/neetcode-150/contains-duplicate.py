"""Contains Duplicate: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[4, 8, 15, 4]],
    [[5, 6, 7, 8, 9]],
    [[2, 2, 9, 9, 9, 5]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[7]],
    [[-(10**9), 10**9]],
    [[10**9, 10**9]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(nums) <= 10**5 and all(-(10**9) <= x <= 10**9 for x in nums)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    distinct = rng.sample(range(-(10**9), 10**9), 10_000)
    yield [distinct]
    # The only repeat is at the two ends, so a solution cannot stop early.
    yield [[distinct[-1]] + distinct[:-1] + [distinct[-1]]]

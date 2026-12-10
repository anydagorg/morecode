"""Permutations: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[2, 5, 8]],
    [[4, -1]],
    [[6]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0]],
    [[-10, 10]],
    [[3, 2, 1, 0]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(nums) <= 6
        and all(-10 <= x <= 10 for x in nums)
        and len(set(nums)) == len(nums)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [rng.sample(range(-10, 11), 6)]
    yield [[10, 9, 8, -8, -9, -10]]

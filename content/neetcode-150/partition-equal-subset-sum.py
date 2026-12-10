"""Partition Equal Subset Sum: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[3, 1, 4, 2]],
    [[2, 2, 5]],
    [[1, 2, 9]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[1]],
    [[100]],
    [[100, 100]],
    # One element is exactly half.
    [[6, 1, 2, 3]],
    # Taking the largest first into the lighter group fails here.
    [[8, 7, 6, 5, 4]],
]


def valid(nums) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(nums) <= 200 and all(1 <= x <= 100 for x in nums)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [[100] * 200]
    # Half is odd and every value is even: impossible, and only the full table shows it.
    yield [[100] * 199 + [98]]
    nums = [rng.randint(1, 100) for _ in range(199)]
    nums.append(2 - sum(nums) % 2)
    yield [nums]

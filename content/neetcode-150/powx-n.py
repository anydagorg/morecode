"""Pow(x, n): the inputs of its cases (scripts/content/build_cases.py)."""

import math

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [1.5, 4],
    [5.0, -2],
    [-2.0, 5],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [0.0, 1],
    [7.5, 0],
    [-3.0, 0],
    [-3.0, -3],
    [10.0, 4],
    [-10.0, -4],
    [99.99999, 2],
    [-99.5, 1],
    [0.0001, -1],
    [0.5, 40],
]


def valid(x, n) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not (-100.0 < x < 100.0 and -(2**31) <= n <= 2**31 - 1):
        return False
    if x == 0:
        return n > 0
    exponent = n * math.log10(abs(x))
    # |x^n| <= 10^4. Powers that land among the subnormal floats are left out as well: there the
    # last bits depend on the order of the multiplications, which a relative tolerance would fail.
    return exponent <= 4 and not -330 < exponent < -300


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # Exponents so large that multiplying one at a time cannot finish.
    yield [1.0, 2**31 - 1]
    yield [-1.0, 2**31 - 1]
    yield [-1.0, -(2**31)]
    yield [2.0, -(2**31)]
    yield [0.0, 2**31 - 1]
    yield [1.000000001, 2**31 - 1]
    yield [0.999999999, -(2**31)]
    yield [-0.99999999, rng.randint(10**8, 10**9)]

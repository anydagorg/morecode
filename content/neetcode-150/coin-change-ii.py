"""Coin Change II: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [6, [1, 3, 4]],
    [9, [4, 6]],
    [0, [7]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [1, [1]],
    [1, [2]],
    [5000, [5000]],
    [4999, [5000]],
    [5000, [1]],
    # Counting orders instead of combinations gives a different answer here.
    [4, [1, 2, 3]],
]


def valid(amount, coins) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not (0 <= amount <= 5000 and 1 <= len(coins) <= 300):
        return False
    if not all(1 <= c <= 5000 for c in coins) or len(set(coins)) != len(coins):
        return False
    # The guarantee: the answer fits in a signed 32-bit integer.
    ways = [1] + [0] * amount
    for coin in coins:
        for a in range(coin, amount + 1):
            ways[a] += ways[a - coin]
    return ways[amount] < 2**31


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # The most coins with as many small ones as the 32-bit answer allows.
    coins = list(range(700, 1000))
    rng.shuffle(coins)
    yield [5000, coins]
    # No way at all: every coin is even and the amount is odd, so the whole table is filled.
    yield [4999, list(range(2, 601, 2))]
    # Few small coins, with an enormous number of coins per payment.
    yield [5000, [1, 2, 5]]
    yield [5000, [3, 5, 7]]

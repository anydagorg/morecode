"""A still drawing: with the amounts outside, the same coins in another order count again."""

from visuals import array, column, still

coins, amount = [2, 3, 4], 6


def amounts_outside():
    found = [[()]] + [[] for _ in range(amount)]
    for a in range(1, amount + 1):
        for coin in coins:
            if a >= coin:
                found[a] += [(*way, coin) for way in found[a - coin]]
    return found[amount]


def coins_outside():
    found = [[()]] + [[] for _ in range(amount)]
    for coin in coins:
        for a in range(coin, amount + 1):
            found[a] += [(*way, coin) for way in found[a - coin]]
    return found[amount]


wrong, good = amounts_outside(), coins_outside()
order = [(2, 2, 2), (3, 3), (2, 4), (4, 2)]
assert sorted(wrong) == sorted(order) and sorted(good) == sorted(order[:3])

still(
    f"The ways to pay {amount} that each order of the loops counts.",
    column(
        *(array(way, bad=range(2) if sorted(way) == [2, 4] else None) for way in order),
        title="Amounts in the outer loop",
        note="4 ways: `2 + 4` counts twice.",
    ),
    column(
        *(array(way, done=range(2) if way == (2, 4) else None) for way in order[:3]),
        title="Coins in the outer loop",
        note="3 ways: a 4 never comes before a 2.",
    ),
)

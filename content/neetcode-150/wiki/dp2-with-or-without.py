"""A still drawing: each way to pay uses the new coin or does not."""

from itertools import combinations_with_replacement

from visuals import array, column, still

coins, new, amount = [2, 3], 4, 6


def ways(coins, amount):
    return [
        pick
        for size in range(amount + 1)
        for pick in combinations_with_replacement(coins, size)
        if sum(pick) == amount
    ]


without, rest = ways(coins, amount), ways([*coins, new], amount - new)
used = [(new, *pick) for pick in rest]
assert (without, used) == ([(3, 3), (2, 2, 2)], [(4, 2)])
assert len(without) + len(used) == len(ways([*coins, new], amount)) == 3

still(
    f"The ways to pay {amount} once coins of {new} come in. Each way is on one side only: "
    f"{len(without)} + {len(used)} = 3.",
    column(
        *(array(pick) for pick in without),
        title=f"Without a {new}",
        note="2 ways: the row above.",
    ),
    column(
        *(array(pick, now=0) for pick in used),
        title=f"With a {new}",
        note=f"1 way: pay the {amount - new} that is left.",
    ),
)

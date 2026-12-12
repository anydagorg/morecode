"""The table of two sides: one row for each coin, one column for each amount."""

from itertools import combinations_with_replacement

from visuals import play, show, table


def ways_to_pay(coins, amount):
    m = len(coins)
    ways = [[1] + [0]*amount for _ in range(m + 1)]
    show(
        "How many ways are there to pay each amount? Without coins you can pay 0, by giving nothing, and no "
        "other amount.",
        draw(ways, coins, (0, amount)),
    )
    for i, coin in enumerate(coins, 1):
        for a in range(1, amount + 1):
            ways[i][a] = ways[i-1][a]
            if a == coin - 1:  # hide
                show(
                    f"Coins of {coin} may be used too. They are too big for "
                    f"{smaller(a)}: copy the row above.",
                    draw(ways, coins, (i, a), now=[(i, b) for b in range(1, a + 1)]),
                    at=["for i", "for a", "ways[i][a] = "],
                )
            if a >= coin:
                ways[i][a] += ways[i][a-coin]
                without, again = ways[i - 1][a], ways[i][a - coin]  # hide
                show(
                    f"Amount {a}. Without a {coin}: {without} way{'' if without == 1 else 's'}, from above. With a {coin}, "
                    f"{a - coin} is left to pay: {again}. Together {ways[i][a]}."
                    + (" The two cells added are green." if i == 1 and a == coin else ""),
                    draw(
                        ways,
                        coins,
                        (i, a),
                        now=(i, a),
                        done=[(i - 1, a), (i, a - coin)],
                    ),
                    at=["ways[i][a] = ", "if a >= coin", "ways[i][a] += "],
                )
    ways_to_pay.ways = ways  # hide
    return ways[m][amount]


def smaller(a):
    return "amount 1" if a == 1 else f"amounts 1 {'and' if a == 2 else 'to'} {a}"


def draw(ways, coins, filled, **state):
    cells = [
        [value if a == 0 or (i, a) <= filled else None for a, value in enumerate(line)]
        for i, line in enumerate(ways)
    ]
    return table(cells, ["", *coins], range(len(ways[0])), **state)


coins, amount = [2, 3, 4], 6
answer = play(ways_to_pay, coins, amount)
found = [
    pick
    for size in range(1, amount + 1)
    for pick in combinations_with_replacement(coins, size)
    if sum(pick) == amount
]
assert len(found) == answer
*most, last = [" + ".join(map(str, pick)) for pick in found]
show(
    f"{answer} ways to pay {amount}: {', '.join(most)} and {last}. The coins come in one at a time, so 2 + 4 and 4 + 2 "
    "are never counted as two.",
    draw(ways_to_pay.ways, coins, (len(coins), amount), done=(len(coins), amount)),
)

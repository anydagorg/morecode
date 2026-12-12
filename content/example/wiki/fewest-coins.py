"""The table of one row: each amount looks back at smaller ones."""

from math import inf

from visuals import play, row, show


def fewest(amount, coins):
    best = [0] + [inf] * amount
    show(
        f"Coins {words(coins, 'and')}. An amount of 0 needs no coins: that is the base case.",
        table(best, 0),
    )
    for a in range(1, amount + 1):
        last = [c for c in coins if c <= a]  # hide
        show(
            f"Amount {a}. The last coin can be {words(last)}, which leaves {words([a - c for c in last])}. "
            f"{'Those are' if len(last) > 1 else 'That is'} already solved.",
            table(best, a - 1, now=a, arrows=[(a - c, a, f"+{c}") for c in last]),
            at=["for a", "for c", "if c"],
        )
        for c in coins:
            if c <= a:
                new = best[a - c] + 1
                best[a] = min(best[a], new)
        pick = next(c for c in last if best[a - c] + 1 == best[a])  # hide
        show(
            f"The cheapest is coin {pick}: 1 + `best[{a - pick}]` = {best[a]}.",
            table(
                best,
                a,
                now=a,
                arrows=[(a - c, a, f"+{c}", "now" if c == pick else None) for c in last],
            ),
            at=["new =", "best[a] = "],
        )
    fewest.best = best  # hide
    return best[amount]


def words(numbers, joint="or"):
    *most, last = map(str, numbers)
    return f"{', '.join(most)} {joint} {last}" if most else last


def table(best, filled, **state):
    return row(best, "coins needed", "amount", filled=filled, **state)


amount, coins = 6, [1, 3, 4]
answer = play(fewest, amount, coins)
best = fewest.best

path, used = [amount], []
while path[-1]:
    used.append(
        next(c for c in coins if c <= path[-1] and best[path[-1] - c] + 1 == best[path[-1]])
    )
    path.append(path[-1] - used[-1])
greedy, left = [], amount
for c in sorted(coins, reverse=True):
    greedy += [c] * (left // c)
    left %= c
assert (len(used), len(greedy)) == (answer, 3)

show(
    f"{amount} needs {answer} coins, {' + '.join(map(str, used))}. Always taking the biggest coin "
    f"would use three: {' + '.join(map(str, greedy))}.",
    table(
        best,
        amount,
        done=path,
        arrows=[(a - c, a, f"+{c}", "done") for a, c in zip(path, used, strict=False)],
    ),
)

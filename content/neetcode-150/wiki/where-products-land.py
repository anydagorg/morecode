"""A still drawing: multiplying two numbers on paper, each product in its column."""

from visuals import column, still, table

a, b = 47, 36
size = 4
products, sums = [], [0] * size
for j, y in enumerate(reversed(str(b))):
    for i, x in enumerate(reversed(str(a))):
        line = [None] * size
        line[size - 1 - i - j] = int(x) * int(y)
        sums[i + j] += int(x) * int(y)
        products.append((f"{x}×{y}", line))
carry, result = 0, []
for total in sums:
    carry, digit = divmod(total + carry, 10)
    result.append(digit)
assert int("".join(map(str, reversed(result)))) == a * b and sums == [42, 45, 12, 0]
still(
    f"{a} × {b} = {a * b}. Each digit times each digit, in the column where their places add up. Then, from the ones on, "
    "keep the last digit of a column's sum and carry the rest: 42 leaves 2 and carries 4.",
    column(
        table(
            [line for _, line in products] + [result[::-1]],
            [name for name, _ in products] + ["sum"],
            [10**i for i in reversed(range(size))],
            open=[(r, c) for r, (_, line) in enumerate(products) for c, x in enumerate(line) if x is not None],
            done=[(len(products), c) for c in range(size)],
        )
    ),
)

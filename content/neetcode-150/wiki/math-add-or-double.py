"""A still drawing: how far three multiplications get, by the base and by squaring."""

from visuals import column, row, still

base, times = 3, 3
ones, twos = [1], [1]
for _ in range(times):
    ones.append(ones[-1] + 1)
    twos.append(twos[-1] * 2)
assert (ones[-1], twos[-1]) == (4, 8)
slow, fast = [base], [base]
for _ in range(times):
    slow.append(slow[-1] * base)
    fast.append(fast[-1] * fast[-1])
assert slow == [base**p for p in ones] and fast == [base**p for p in twos]
assert (10**9).bit_length() == 30, "the page says 30 rounds for a billion"


def chain(values, powers, label):
    arrows = [(i, i + 1, label, None) for i in range(times)]
    return row(values, "value", "power", names=powers, arrows=arrows, now=times)


still(
    "Three multiplications each. See which power they reach.",
    column(
        chain(slow, ones, f"×{base}"),
        title=f"Multiply by {base} again",
        note=f"The power grows by 1 each time: {ones[-1]}.",
    ),
    column(
        chain(fast, twos, "squared"),
        title="Multiply it by itself",
        note=f"The power doubles each time: {twos[-1]}.",
    ),
)

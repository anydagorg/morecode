"""Gold ink from Monday to Friday: a row of `sales` only when it sells, a row of `stock` every evening."""

from visuals import at, column, scene, still

DAYS, SOLD, FIRST = ["Mon", "Tue", "Wed", "Thu", "Fri"], [0, 1, 0, 0, 2], 9
assert len(DAYS) == len(SOLD)
stock = [FIRST - sum(SOLD[: i + 1]) for i in range(5)]
assert stock == [9, 8, 8, 8, 6]
PRODUCTS, WAREHOUSES, KEPT = 5_000, 2, 1_000
assert PRODUCTS * WAREHOUSES == 10_000 and PRODUCTS * WAREHOUSES * KEPT == 10_000_000

s = scene(wide=(680, 176), narrow=(340, 226))
s.part("sales", "none", at(58, 46), at(170, 14), name="sales")
s.part("stock", "none", at(58, 128), at(170, 130), name="stock")
values, full = {}, {}
for row, (y, slim) in enumerate([(46, 64), (128, 180)]):
    for i, day in enumerate(DAYS):
        id = f"{'ab'[row]}{i}"
        s.part(id, "block", at(172 + i * 112, y, size=(106, 56)), at(35 + i * 67.5, slim, size=(64, 56)), name=day)
        there = row or SOLD[i]
        values[id] = f"{stock[i]} left" if row else f"{SOLD[i]} sold" if there else "no row"
        if there:
            full[id] = 1
still(
    "Gold ink in Berlin, over five days. A full box is a row: 2 in `sales`, 5 in `stock`.",
    column(s.draw(values=values, filled=full)),
)

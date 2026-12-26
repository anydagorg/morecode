"""The pads of receipt 417 as a row of `shop_sales`, and what its four keys lead to."""

from visuals import at, column, scene, still

KEYS = [
    ("date_key", "20261112", "date", "Thu 12 Nov, Q4"),
    ("shop_key", "118", "shop", "Lisbon, Portugal"),
    ("product_key", "305", "product", "pad, in Paper"),
    ("promotion_key", "2", "promotion", "3 for 2, on pads"),
]
REST = [("receipt", "2-417"), ("line", "3"), ("quantity", "3"), ("revenue", "€6"), ("discount", "€3"), ("cost", "€3")]
assert len(KEYS) + len(REST) == 10
assert 3 * 3 - 3 == 6  # 3 pads at €3, one of them free

s = scene(wide=(680, 330), narrow=(340, 432))
s.part("title", "none", at(340, 226), at(170, 154), name="one row of shop_sales")
values, filled = {}, {}
for i, (key, value, table, says) in enumerate(KEYS):
    x, slim_x, slim_y = 86 + i * 169, 88 + (i % 2) * 164, 30 + (i // 2) * 62
    s.part(table, "block", at(x, 36, size=(160, 56)), at(slim_x, slim_y, size=(158, 56)), name=table)
    s.part(key, "block", at(x, 170, size=(160, 56)), at(slim_x, 200 + (i // 2) * 60, size=(158, 54)), name=key)
    values |= {table: says, key: value}
    s.wire(f"to_{table}", key, table, points=[(x, 138), (x, 70)] if i in (0, 3) else [(x, 138), (x, 70)], narrow=False)
for i, (name, value) in enumerate(REST):
    s.part(name, "block", at(58 + i * 112.8, 272, size=(106, 56)), at(59 + (i % 3) * 111, 334 + (i // 3) * 62, size=(106, 56)), name=name)
    values[name] = value
    if i >= 2:
        filled[name] = 1
still(
    "The third line of receipt 417: 3 pads for €6. Four keys lead to words, and the full boxes can be added up.",
    column(s.draw(values=values, filled=filled)),
)

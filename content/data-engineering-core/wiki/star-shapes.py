"""The category of a sale in a star, a snowflake and one wide table, and what each shape costs."""

from visuals import at, column, scene, still

SALES, PRODUCTS, CUSTOMERS, CATEGORIES, VALUE = 100_000_000, 5_000, 2_000_000, 20, 8
FACT, WIDE, DIMENSION = 10, 20, 10  # columns of each table, an average of 8 bytes in each
star = SALES * FACT * VALUE + (PRODUCTS + CUSTOMERS) * DIMENSION * VALUE
flake = star - PRODUCTS * VALUE  # at best the category leaves every product's row
wide = SALES * WIDE * VALUE
assert (round(star / 1e9, 1), round(flake / 1e9, 1), wide / 1e9) == (8.2, 8.2, 16)
assert (PRODUCTS // CATEGORIES, SALES // CATEGORIES) == (250, 5_000_000)


def shape(title, note, boxes):
    """`boxes` are the tables from the fact table on, each a name and what it holds."""
    s = scene(wide=(210, 84 * len(boxes) - 18))
    for i, (name, _) in enumerate(boxes):
        s.part(f"t{i}", "block", at(105, 33 + i * 84, size=(180, 54)), name=name)
        if i:
            way = [(105, 33 + (i - 1) * 84 + 32), (105, 33 + i * 84 - 32)]
            s.wire(f"w{i}", f"t{i - 1}", f"t{i}", points=way)
    last = f"t{len(boxes) - 1}"
    return column(s.draw(values={f"t{i}": holds for i, (_, holds) in enumerate(boxes)}, filled={last: 1}), title=title, note=note)


still(
    "Where a sale finds the category of its product. The full box holds the word \"Ink\".",
    shape("Star", "1 join. 8.2 GB. To rename Ink, change 250 products.", [("sales", "keys, numbers"), ("product", "Black ink, Ink")]),
    shape("Snowflake", "2 joins. 8.2 GB. To rename Ink, change 1 row.", [("sales", "keys, numbers"), ("product", "Black ink, 3"), ("category", "3 = Ink")]),
    shape("One wide table", "No join. 16 GB. To rename Ink, change 5 million sales.", [("sales", "Black ink, Ink")]),
)

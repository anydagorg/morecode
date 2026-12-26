"""Five columns of Quillby's product table, and the type chosen for each."""

from visuals import column, records, still

CHOICES = [
    ("first_sold", "never", 0),
    ("name", "a typo mended", 1),
    ("category", "a real move", 2),
    ("supplier", "a new one", 2),
    ("shop_section", "site redrawn", 3),
]
assert len(CHOICES) == 5 and sorted({kind for *_, kind in CHOICES}) == [0, 1, 2, 3]

still(
    "One table, five columns, four kinds of answer. The type is chosen column by column.",
    column(
        records(["column", "the change", "type"], CHOICES, focus="type"),
        note="0 keeps the first value, 1 overwrites, 2 adds a row, 3 adds a column.",
    ),
)

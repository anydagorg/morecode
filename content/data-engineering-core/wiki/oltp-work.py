"""The two kinds of work, side by side, with Quillby's numbers."""

from visuals import column, records, still

LINES = 3  # the sales of order 1042: a pen, an ink, a pad
assert LINES + 1 == 4

still(
    "Typical of the two kinds of work, with Quillby's numbers. OLTP serves the shop, OLAP the questions.",
    column(
        records(
            ["work", "OLTP", "OLAP"],
            [
                ["who asks", "Ana", "finance"],
                ["sales read", "3", "100M"],
                ["writes", "each order", "at night"],
                ["old values", "replaced", "kept"],
            ],
            focus="OLAP",
        ),
    ),
)

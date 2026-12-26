"""Three small flags of a sale: three columns of the fact table, or one key to a table of 12 rows."""

from itertools import product

from visuals import column, records, still

CHANNELS, PAYMENTS, GIFT = ["web", "app"], ["card", "bank", "voucher"], ["no", "yes"]
rows = [[i, *row] for i, row in enumerate(product(CHANNELS, PAYMENTS, GIFT), 1)]
SALES, VALUE = 100_000_000, 8
assert len(rows) == 12 and (3 * SALES * VALUE / 1e9, SALES * VALUE / 1e9) == (2.4, 0.8)
SOLD = [2, 1, 2, 7]  # the row that each of four sales has

still(
    "Every mix of the three flags is one of 12 rows, so a sale needs only the number of its row.",
    column(
        records(["channel", "payment", "gift"], [rows[key - 1][1:] for key in SOLD]),
        title="Flags in the fact table", note="3 columns × 100M sales: 2.4 GB.",
    ),
    column(
        records(["key", "channel", "payment", "gift"], [*rows[:3], ["…", "…", "…", "…"], rows[-1]]),
        title="One junk dimension", note="12 rows, and 1 key in each sale: 0.8 GB.",
    ),
)

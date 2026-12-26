"""Receipt 417 of the shop in Lisbon, line by line, and the four words that the chain asks by."""

from datetime import date

from visuals import column, records, still

DAY = date(2026, 11, 12)
assert DAY.strftime("%A") == "Thursday"
# A line: product, pieces, price, the offer it was sold under, and what the offer took off.
LINES = [("pen", 1, 15, "none", 0), ("blue ink", 2, 8, "Ink week", 2 * 8 / 4), ("pad", 3, 3, "3 for 2", 3)]
paid = [int(pieces * price - off) for _, pieces, price, _, off in LINES]
assert paid == [15, 12, 6] and sum(paid) == 33
assert sum(pieces * price for _, pieces, price, *_ in LINES) - sum(paid) == 7

still(
    "€33 in all. The shop and the day belong to the whole receipt, the product and the offer to one line.",
    column(
        records(["product", "pieces", "offer", "paid"], [[name, pieces, offer, f"€{euro}"] for (name, pieces, _, offer, _), euro in zip(LINES, paid)]),
        title="Receipt 417",
        note="Lisbon, till 2, Thursday 12 November 2026, 17:42.",
    ),
    column(
        records(["sales by", "found in", "here"], [["shop", "the receipt", "Lisbon"], ["day", "the receipt", "12 Nov"], ["product", "each line", "3 products"], ["promotion", "each line", "2 offers"]]),
        title="What the chain asks by",
        note="Two of the four differ from line to line.",
    ),
)

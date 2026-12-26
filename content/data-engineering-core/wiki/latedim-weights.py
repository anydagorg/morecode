"""A bridge table with a weight for each class, and the two reports it can give."""

from visuals import column, records, still

AMOUNT, BOOKS = 120, {"4A": 30, "4B": 10}
weights = {name: n / sum(BOOKS.values()) for name, n in BOOKS.items()}
assert weights == {"4A": 0.75, "4B": 0.25} and sum(weights.values()) == 1
shares = {name: AMOUNT * weight for name, weight in weights.items()}
assert shares == {"4A": 90, "4B": 30} and sum(shares.values()) == AMOUNT

still(
    "Weights that add up to 1 share the €120: 4A took 30 of the 40 notebooks, and 4B 10.",
    column(records(["group", "class", "weight"], [[1, name, f"{weight:g}"] for name, weight in weights.items()], focus="weight"), title="The bridge"),
    column(
        records(["class", "revenue"], [[name, f"€{money:g}"] for name, money in shares.items()] + [["sum", f"€{AMOUNT}"]]),
        title="Shared out", note="The amounts add up to the order.",
    ),
    column(
        records(["class", "took part"], [[name, f"€{AMOUNT}"] for name in BOOKS]),
        title="Without weights", note="Each class had a part in €120. Don't add these.",
    ),
)

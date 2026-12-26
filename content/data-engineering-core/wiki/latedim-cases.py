"""Five things that a plain nightly load gets wrong, and what is done for each."""

from visuals import column, records, still

CASES = [
    ["a sale is late", "old version"],
    ["a sale is early", "placeholder"],
    ["a change is late", "split a row"],
    ["two share an order", "bridge table"],
    ["groups in a tree", "bridge table"],
]
assert len(CASES) == 5

still(
    "Five things that a plain load into a star gets wrong, and what to do for each.",
    column(records(["what happens", "the answer"], CASES, focus="the answer")),
)

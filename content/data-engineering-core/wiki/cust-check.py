"""A changed rule joins too many: fewer customers than the night before, and one of them with 412 cards."""

from visuals import column, records, still

NIGHTS = [("15 Dec", 2_900_000), ("16 Dec", 2_901_200), ("17 Dec", 2_881_200)]
USUAL = 1_200
rows = [[NIGHTS[0][0], f"{NIGHTS[0][1]:,}", "…"]]
changes = [b - a for (_, a), (_, b) in zip(NIGHTS, NIGHTS[1:])]
assert changes == [USUAL, -20_000]
rows += [[day, f"{n:,}", f"{change:+,}".replace("-", "−")] for (day, n), change in zip(NIGHTS[1:], changes)]

still(
    "A new rule said “same phone, same person”. On 412 cards, staff had typed in the shop's own number.",
    column(records(["night to", "customers", "change"], rows, now=2), title="How many there are"),
    column(records(["customer", "records", "names"], [["1207", 412, 398], ["388", 5, 1], ["40", 4, 1]], now=0), title="The largest that night"),
)

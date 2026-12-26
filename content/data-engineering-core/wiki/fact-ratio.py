"""The margin of two sales: the average of two percentages, and the percentage of two sums."""

from visuals import column, records, still

SALES = [("nib", 10, 4), ("gold pen", 90, 81)]  # revenue and cost
margins = [round(100 * (revenue - cost) / revenue) for _, revenue, cost in SALES]
revenue, cost = sum(sale[1] for sale in SALES), sum(sale[2] for sale in SALES)
assert margins == [60, 10] and sum(margins) / 2 == 35
assert (revenue, cost, 100 * (revenue - cost) / revenue) == (100, 85, 15)

still(
    "Quillby keeps €15 of the €100 it took. Only the table with both parts can say so.",
    column(
        records(["sale", "margin"], [[name, f"{margin}%"] for (name, *_), margin in zip(SALES, margins)] + [["average", "35%"]], bad=2, notes={2: "wrong"}),
        title="Store the ratio", note="The small sale counts as much as the large one.",
    ),
    column(
        records(["sale", "revenue", "cost"], [[name, f"€{a}", f"€{b}"] for name, a, b in SALES] + [["sum", f"€{revenue}", f"€{cost}"]], done=2, notes={2: "margin 15%"}),
        title="Store its parts", note="First add up, then divide: 15 of 100.",
    ),
)

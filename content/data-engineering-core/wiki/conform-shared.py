"""Two fact tables, sales and tickets, with keys into one customer table."""

from visuals import column, records, still

CUSTOMERS = [(8, "Ana", "Germany"), (7, "Ben", "France"), (9, "Cleo", "Italy")]
SALES = [("pen", 8, "€30"), ("ink", 8, "€8"), ("pad", 8, "€12"), ("ink", 7, "€8")]
TICKETS = [("T-501", "late", 8), ("T-502", "leak", 8), ("T-503", "ship", 9)]
KEYS = {key for key, *_ in CUSTOMERS}
assert {key for _, key, _ in SALES} <= KEYS and {key for *_, key in TICKETS} <= KEYS

still(
    "One `customer` table serves both fact tables: key 8 means Ana in sales and in tickets.",
    column(records(["item", "key", "revenue"], SALES, now=[0, 1, 2]), title="sales"),
    column(records(["key", "name", "country"], CUSTOMERS, now=0), title="customer"),
    column(records(["ticket", "about", "key"], TICKETS, now=[0, 1]), title="tickets"),
)

"""Five tables with the same name, and the catalog entry that says which of them a report reads."""

from visuals import column, records, still

TABLES = [
    ("shop.customers", "accounts now"),
    ("raw.customers", "copy of shop"),
    ("warehouse.customers", "with history"),
    ("support.customers", "help desk"),
    ("scratch.customers", "old export"),
]
assert len(TABLES) == 5 and all(name.endswith(".customers") for name, _ in TABLES)
USE = [name for name, _ in TABLES].index("warehouse.customers")

still(
    "Quillby has five tables called `customers`. The catalog entry of one says that reports read that one.",
    column(records(["table", "holds"], TABLES, now=USE), title="Five tables, one name", note="Any of them answers a query."),
    column(
        records(
            ["field", "entry"],
            [["use it for", "reports"], ["not for", "sending mail"], ["one row", "a customer version"], ["owner", "data team"], ["loaded", "every night"]],
        ),
        title="Its catalog entry", note="The entry of `warehouse.customers`.",
    ),
)

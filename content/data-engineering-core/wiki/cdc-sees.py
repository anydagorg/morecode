"""One day of two orders, as a query at night finds them and as the database's log has them."""

from visuals import column, records, still

LOG = [("501", "insert 2042", "placed"), ("502", "update 2042", "shipped"), ("503", "delete 2041", "gone")]

table = {"2041": "placed"}
for _, change, status in LOG:
    what, order = change.split()
    if what == "delete":
        del table[order]
    else:
        table[order] = status
assert table == {"2042": "shipped"}

still(
    "One day at Quillby: order 2042 is placed and ships, and order 2041 is deleted.",
    column(
        records(["order", "status"], [list(row) for row in table.items()]),
        title="A query at night", note="It finds one row, as it is now. Nothing says that order 2041 ever was.",
    ),
    column(
        records(["position", "change", "status"], [list(row) for row in LOG], now=[0, 1, 2]),
        title="The database's log", note="It has all three changes, in the order they were made.",
    ),
)

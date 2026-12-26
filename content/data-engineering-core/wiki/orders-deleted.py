"""Order 9006 is deleted, and its first change comes again: with the row removed, and with it marked."""

from visuals import column, records, still

CHANGES = [(931, "insert"), (935, "delete"), (931, "insert")]


def play(keep):
    """What `orders_now` says of the order after each change."""
    row, said = None, []
    for position, change in CHANGES:
        if row is None or position > row[1]:
            row = (("deleted" if change == "delete" else "placed"), position)
            if change == "delete" and not keep:
                row = None
        said.append("no row" if row is None else f"{row[0]}, {row[1]}")
    return said


removed, marked = play(keep=False), play(keep=True)
assert removed == ["placed, 931", "no row", "placed, 931"] and marked == ["placed, 931", "deleted, 935", "deleted, 935"]
COMES = ["931 insert", "935 delete", "931 again"]

still(
    "Order 9006, a test order. A deleted row that is gone can't say that 931 is old. A marked one can.",
    column(records(["comes", "then the row is"], list(zip(COMES, removed)), now=2), title="The row is removed", note="The order is back."),
    column(records(["comes", "then the row is"], list(zip(COMES, marked)), done=2), title="The row is marked", note="931 is below 935."),
)

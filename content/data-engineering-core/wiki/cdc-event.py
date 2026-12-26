"""One change event: order 2042 ships."""

from visuals import column, records, still

before = {"order_id": "2042", "status": "placed", "total": "24.50"}
after = before | {"status": "shipped"}
changed = [i for i, name in enumerate(before) if before[name] != after[name]]
assert changed == [1]

still(
    "The event for change 502: order 2042 ships. The table is set to log the whole old row.",
    column(
        records(["about it", "value"], [["operation", "update"], ["table", "orders"], ["position", "502"], ["time", "16:30:07"]]),
        title="What happened", note="The position says where to go on after a stop.",
    ),
    column(
        records(["column", "before", "after"], [[name, before[name], after[name]] for name in before], now=changed),
        title="The row", note="An insert has no before, and a delete has no after.",
    ),
)

"""Six orders of one day with five faults, as the warehouse has them three days later."""

from datetime import date

from visuals import column, records, still

assert date(2026, 11, 5).strftime("%A") == "Thursday"
WAREHOUSES = {1, 2}  # Berlin and Lyon
SHOP = [7101, 7102, 7103, 7104, 7105, 7106]
ROWS = [(7101, 34, 1, "Fri"), (7102, 12, 2, "Fri"), (7102, 12, 2, "Fri"), (7103, None, None, None), (7104, -16, 1, "Fri"), (7105, 27, 7, "Fri"), (7106, 9, 2, "Sun")]


def fault(i):
    order, total, place, came = ROWS[i]
    if total is None:
        return "missing"
    if order in [row[0] for row in ROWS[:i]]:
        return "repeated"
    if total < 0:
        return "wrong"
    if place not in WAREHOUSES:
        return "orphaned"
    return "late" if came != "Fri" else ""


faults = [fault(i) for i in range(len(ROWS))]
assert faults == ["", "", "repeated", "missing", "wrong", "orphaned", "late"] and sorted({row[0] for row in ROWS}) == SHOP


def cells(order, total, place, came):
    return [order, "none" if total is None else f"€{total}" if total >= 0 else f"−€{-total}", place or "none", came or "no"]


still(
    "Six orders of Thursday 5 November, as the warehouse has them on Sunday. Each should have come once, on Friday.",
    column(records(["order", "total", "from", "came", "fault"], [[*cells(*row), what] for row, what in zip(ROWS, faults)], focus="fault", bad=[i for i, what in enumerate(faults) if what])),
)

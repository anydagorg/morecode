"""Order 9204 changes twice after it was counted, and its minute changes with it."""

from visuals import records, step

OTHERS = (49, 1_190)
EVENTS = [("20:12", 60), ("20:31", 45), ("21:10", None)]  # None: cancelled
rows, known = [], None
count, euros = OTHERS
for when, total in EVENTS:
    count += (total is not None) - (known is not None)
    euros += (total or 0) - (known or 0)
    rows.append([when, "—" if known is None else f"€{known}", "cancelled" if total is None else f"€{total}", f"{count}, €{euros:,}"])
    known = total
assert [r[-1] for r in rows] == ["50, €1,250", "50, €1,235", "49, €1,190"]


def table(n, hide=(), **marks):
    shown = [[*r[:3], "…"] if i in hide else r for i, r in enumerate(rows[:n])]
    return records(["at", "knew", "event", "20:12 has"], shown + [["…"] * 4] * (3 - n), **marks)


step("Order 9204 is placed at 20:12, for **€60**. With it the minute 20:12 has 50 orders and €1,250.", table(1, now=0))
step("At 20:31 a notebook is taken out. The event says **€45**, and not what the order was worth before.", table(2, hide=[1], now=1))
step("The job **remembers the €60**. So it takes €15 off, from the minute in which the order was placed.", table(2, now=1))
step("At 21:10 the order is cancelled. The minute 20:12 **loses the order and the €45**.", table(3, now=2))
step("The minute is right each time. A screen that showed €1,250 was **right when it did**.", table(3, done=[0, 1, 2]))

"""The row of order 1042 in an accumulating snapshot, from the order to the door."""

from datetime import date

from visuals import at, go, scene, step

STAGES = [("placed", date(2026, 11, 2)), ("packed", date(2026, 11, 3)), ("sent", date(2026, 11, 4)), ("delivered", date(2026, 11, 6))]
days = (STAGES[-1][1] - STAGES[0][1]).days
assert days == 4 and [day.strftime("%a") for _, day in STAGES] == ["Mon", "Tue", "Wed", "Fri"]

TOTAL = "days"
CELLS = ["order", *(name for name, _ in STAGES), TOTAL]
s = scene(wide=(680, 206), narrow=(340, 330))
s.part("shop", "database", at(340, 40, badge=(104, -8)), at(170, 40, badge=(100, -8)), name="Shop and courier")
for i, name in enumerate(CELLS):
    x, slim_x, slim_y = 60 + i * 112, 84 + i % 2 * 172, 156 + i // 2 * 66
    s.part(name, "block", at(x, 172, size=(108, 56)), at(slim_x, slim_y, size=(148, 56)), name=name)
    if name in dict(STAGES):
        # On a narrow page the first is in the first line, and the others are reached down the middle.
        side = 162 if i % 2 == 0 else 178
        slim = [(170, 102), (170, 113), (256, 113), (256, 123)] if i == 1 else [(170, 102), (170, slim_y), (side, slim_y)]
        s.wire(f"to_{name}", "shop", name, points=[(340, 102), (340, 122), (x, 122), (x, 139)], narrow={"points": slim})


def day(when):
    return f"{when.day} Nov"


def stage(n, say, **drawn):
    """The row once the first `n` stages have happened."""
    values = {"order": "1042"} | {name: day(when) if i < n else "not yet" for i, (name, when) in enumerate(STAGES)}
    values[TOTAL] = str(days) if n == len(STAGES) else "not yet"
    name = STAGES[n - 1][0]
    wire = f"to_{name}"
    step(
        say,
        s.draw(
            now=wire, values=values, filled={name: 1} | ({TOTAL: 1} if n == len(STAGES) else {}), hidden=[f"to_{other}" for other, _ in STAGES if other != name],
            badges={"shop": f"{STAGES[n - 1][1]:%a} {day(STAGES[n - 1][1])}"}, moves=[go(wire, tag=name)], **drawn,
        ),
    )


stage(1, "Ana orders. The table gets **one new row**, and most of it is not known yet.")
stage(2, "The order is packed. No new row: the pipeline **changes the one that is there**.")
stage(3, "It leaves the warehouse. The third date is filled in.")
stage(4, "It arrives, and the row is complete: **4 days** from order to door.")

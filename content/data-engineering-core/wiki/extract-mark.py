"""Two nightly runs with a high-water mark: the second one reads only what changed between them."""

from visuals import at, go, scene, step

DAYS = ["Fri", "Mon", "Tue"]


def key(time):
    return DAYS.index(time[:3]), time[4:]


before = {"3039": "Fri 10:12", "3040": "Mon 21:15", "3041": "Mon 23:40"}
after = before | {"3040": "Tue 14:20", "3042": "Tue 19:05"}
MARK = max(before.values(), key=key)
new = [order for order, time in after.items() if key(time) > key(MARK)]
NEXT = max((after[order] for order in new), key=key)
assert (MARK, new, NEXT) == ("Mon 23:40", ["3040", "3042"], "Tue 19:05")

s = scene(wide=(680, 254), narrow=(340, 334))
ORDERS = ["3039", "3040", "3041", "3042"]
for i, order in enumerate(ORDERS):
    y, below = 32 + i * 63, 30 + i * 62
    s.part(f"o{order}", "block", at(96, y, size=(180, 55)), at(84, below, size=(160, 54)), name=f"order {order}")
s.part("pipe", "server", at(368, 120, value=(0, 82), badge=(0, -52)), at(268, 110, value=(0, 82), badge=(0, -52)), name="Pipeline")
s.part("copy", "block", at(596, 120, size=(152, 60), badge=(0, 46)), at(256, 284, size=(152, 60), badge=(-134, 0)), name="Warehouse")
for i, order in enumerate(ORDERS):
    y, below, enter = 32 + i * 63, 30 + i * 62, 102 + i * 12
    s.wire(
        f"w{order}", f"o{order}", "pipe", points=[(190, y), (262, y), (262, enter), (336, enter)],
        narrow={"points": [(168, below), (200, below), (200, enter - 10), (236, enter - 10)]},
    )
s.wire("load", "pipe", "copy", narrow={"points": [(268, 206), (268, 250)]})
wires = [f"w{order}" for order in ORDERS]


def show(say, times, mark, copy, on=(), moves=(), **drawn):
    values = {f"o{order}": times.get(order, "not placed yet") for order in ORDERS}
    hidden = [wire for wire in [*wires, "load"] if wire not in on]
    step(say, s.draw(values=values | {"pipe": f"mark {mark}", "copy": f"up to {copy}"}, hidden=hidden, now=list(on), moves=moves, **drawn))


show("Last night's run read every change up to `Mon 23:40`. It keeps that time as its **mark**.", before, MARK, MARK)
show(
    "On Tuesday order 3040 ships and order 3042 is placed. Each gets a new `updated_at`.",
    after, MARK, MARK, filled={f"o{order}": 1 for order in new},
)
ways = [f"w{order}" for order in new]
show(
    "The next run asks for `updated_at` **after the mark**. Two orders match.",
    after, MARK, MARK, on=ways, filled={f"o{order}": 1 for order in new}, moves=[go(way, tag=way[1:], ms=1500) for way in ways],
    badges={"pipe": "2 orders"},
)
show("It loads those two into the warehouse, over the old version of 3040.", after, MARK, NEXT, on=["load"], moves=[go("load", tag="2 orders")])
show(
    "Then the mark moves up to the latest time it read: `Tue 19:05`.",
    after, NEXT, NEXT, badges={"pipe": ("new mark", "done")},
)

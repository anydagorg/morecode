"""Two changes that a query on `updated_at` never sees: a deleted order, and one changed by hand."""

from visuals import at, scene, step

MARK, SHIPPED = "Tue 19:05", "Tue 14:20"
assert SHIPPED < MARK  # the same day, so the times compare as text

s = scene(wide=(680, 262), narrow=(340, 352))
s.part("shop", "none", (100, 16), (80, 16), name="Shop")
s.part("copy", "none", (580, 16), (260, 16), name="Warehouse")
s.part("pipe", "server", at(340, 116, value=(0, 82), badge=(0, -52)), at(170, 262, value=(0, 78), badge=(96, 30)), name="Pipeline")
for i, (order, time) in enumerate((("3040", SHIPPED), ("3041", "Mon 23:40"))):
    y, below = 64 + i * 106, 60 + i * 100
    s.part(f"s{order}", "block", at(100, y, size=(184, 58), badge=(0, 42)), at(80, below, size=(148, 56), badge=(0, 40)), name=f"{order} · {time}")
    s.part(f"c{order}", "block", at(580, y, size=(184, 58), badge=(0, 42)), at(260, below, size=(148, 56), badge=(0, 40)), name=f"order {order}")
s.wire("ask3040", "s3040", "pipe", points=[(196, 64), (252, 64), (252, 104), (308, 104)], narrow={"points": [(158, 60), (164, 60), (164, 226)]})
s.wire("ask3041", "s3041", "pipe", points=[(196, 170), (252, 170), (252, 128), (308, 128)], narrow={"points": [(80, 212), (80, 262), (138, 262)]})
s.wire("put3040", "pipe", "c3040", points=[(372, 104), (428, 104), (428, 64), (484, 64)], narrow={"points": [(176, 226), (176, 60), (182, 60)]})
s.wire("put3041", "pipe", "c3041", points=[(372, 128), (428, 128), (428, 170), (484, 170)], narrow={"points": [(202, 262), (260, 262), (260, 212)]})
WIRES = {"ask3040", "ask3041", "put3040", "put3041"}
here = {"s3040": "shipped", "s3041": "placed", "c3040": "shipped", "c3041": "placed", "pipe": f"mark {MARK}"}


def show(say, on=(), **drawn):
    step(say, s.draw(values=here, hidden=sorted(WIRES - set(on)), **drawn))


show("Tuesday's changes are in, and the shop and the warehouse agree.")
here["s3041"] = "no such row"
show("Wednesday: someone **deletes** order 3041 in the shop. It was a test.", bad="s3041", badges={"s3041": ("deleted", "bad")})
show(
    "The run asks for rows after the mark. A deleted row is in no answer.",
    on=["ask3041"], bad=["ask3041", "c3041"], badges={"pipe": "0 orders", "c3041": ("still there", "bad")},
)
here["s3040"] = "cancelled"
show(
    "Someone **cancels** order 3040 by hand, and forgets `updated_at`.",
    now="s3040", badges={"s3040": "changed", "c3041": ("still there", "bad")},
)
show(
    "Its time is still before the mark, so the run **passes over it**. Two rows are wrong.",
    on=["ask3040"], bad=["ask3040", "c3040", "c3041"], badges={"pipe": "0 orders", "c3040": ("wrong", "bad"), "c3041": ("still there", "bad")},
)

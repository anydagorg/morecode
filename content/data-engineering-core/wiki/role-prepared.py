"""Did order 1042 arrive on time? Neither source knows, until a pipeline joins them."""

from datetime import date

from visuals import at, go, scene, step

PICKED, DUE, CAME = date(2026, 11, 4), date(2026, 11, 5), date(2026, 11, 6)
LATE = (CAME - DUE).days
assert LATE == 1 and (PICKED.weekday(), DUE.weekday(), CAME.weekday()) == (2, 3, 4)

s = scene(wide=(680, 340), narrow=(340, 464))
s.part("shop", "none", at(150, 18, badge=(120, 0)), at(84, 18, badge=(0, 24)), name="Shop's database")
s.part("post", "none", at(505, 18, badge=(112, 0)), at(256, 18, badge=(0, 24)), name="Courier's file")
SHOP = [("s0", "order 1042", "due Thu 5 Nov"), ("s1", "order 1042", "parcel P-31")]
POST = [("p0", "parcel P-31", "picked up Wed"), ("p1", "parcel P-31", "delivered Fri 6")]
for i, ((a, name_a, _), (b, name_b, _)) in enumerate(zip(SHOP, POST)):
    s.part(a, "block", at(150, 76 + i * 70, size=(220, 60)), at(84, 94 + i * 72, size=(152, 62)), name=name_a)
    s.part(b, "block", at(505, 76 + i * 70, size=(220, 60)), at(256, 94 + i * 72, size=(152, 62)), name=name_b)
s.part("table", "none", at(340, 244), at(170, 250), name="deliveries (warehouse)")
CELLS = [("order", "1042"), ("due", "5 Nov"), ("came", "6 Nov"), ("late by", f"{LATE} day")]
for i, (name, _) in enumerate(CELLS):
    s.part(
        f"c{i}", "block", at(116 + i * 149.5, 298, size=(140, 62)),
        at(84 + (i % 2) * 172, 312 + (i // 2) * 72, size=(152, 62)), name=name,
    )
s.wire("join0", "s1", "table", points=[(150, 180), (150, 244), (240, 244)], narrow={"points": [(84, 200), (84, 228)]})
s.wire("join1", "p1", "table", points=[(505, 180), (505, 244), (440, 244)], narrow={"points": [(256, 200), (256, 228)]})
sources = {a: value for a, _, value in [*SHOP, *POST]}
empty = {f"c{i}": "empty" for i in range(len(CELLS))}
made = {f"c{i}": value for i, (_, value) in enumerate(CELLS)}


def show(say, values=empty, joins=(), **drawn):
    step(say, s.draw(values=sources | values, hidden=[w for w in ("join0", "join1") if w not in joins], **drawn))


show("**Did order 1042 arrive on time?** The shop and the courier each hold a part of the answer.")
show(
    "The shop knows what was promised, **Thursday 5 November**, but not when the parcel got there.",
    filled={"s0": 1, "s1": 1}, badges={"shop": ("no arrival", "bad")},
)
show(
    "The courier knows when **parcel P-31** arrived, but has never heard of a promise.",
    filled={"p0": 1, "p1": 1}, badges={"post": ("no promise", "bad")},
)
show(
    "A pipeline copies both into the warehouse and **joins them by the parcel number**.",
    joins=["join0", "join1"], now=["join0", "join1"], moves=[go("join0", tag="due 5 Nov"), go("join1", tag="came 6 Nov")],
)
show(
    "One row for each order, and the answer is a column: order 1042 was **1 day late**.",
    made, joins=["join0", "join1"], filled={f"c{i}": 1 for i in range(len(CELLS))},
)

"""Cranklet's size: the numbers the lessons of Foundations go on using."""

from visuals import at, column, scene, still

LISTINGS, SOLD, DAYS, SCAMS = 20_000, 0.3, 1_000, 1 / 200
assert LISTINGS * SOLD == 6_000 and LISTINGS * SOLD * DAYS == 6_000_000
assert LISTINGS * SCAMS == 100

s = scene(wide=(680, 112), narrow=(340, 330))
FIGURES = [("listings", "phone", "20,000", "listings a day", 28), ("sales", "file", "6,000", "sold a day", 268), ("kept", "table", "6M", "sold bikes kept", 500)]
for i, (id, icon, figure, what, x) in enumerate(FIGURES):
    s.part(id, icon, at(x, 74, 0.9, beside=True), at(60, 42 + i * 120, 0.9, beside=True), name=figure, note=what, big=True)
s.wire("each", "listings", "sales", label="3 in 10", points=[(150, 40), (242, 40)], label_at=(170, 28), narrow={"points": [(60, 78), (60, 126)], "label_at": (76, 106)})
s.wire("days", "sales", "kept", label="× 1,000 days", points=[(330, 40), (466, 40)], label_at=(350, 28), narrow={"points": [(60, 198), (60, 246)], "label_at": (76, 226)})
still(
    "Assumed: 3 listings in 10 sell, so 6,000 a day. Cranklet keeps 1,000 days of them: 6 million sold bikes to learn prices from.",
    column(s.draw(now=["each", "days"])),
)

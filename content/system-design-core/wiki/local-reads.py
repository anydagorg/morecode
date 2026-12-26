"""Where looks and orders go at the evening peak."""

from visuals import at, column, scene, still

looks, orders, hits = 17_000, 170, 0.9
cached = round(looks * hits)
rest = looks - cached
assert (cached, rest) == (15_300, 1_700)

s = scene(wide=(680, 300), narrow=(340, 470))
s.part("looks", "phone", at(38, 92, beside=True), at(60, 40, 0.9, beside=True), name="17,000", note="looks a second", big=True)
s.part("orders", "file", at(38, 246, beside=True), at(60, 320, 0.9, beside=True), name="170", note="orders a second", big=True)
s.part("cache", "cache", at(530, 50, beside=True), at(96, 206), name="Cache", note="up to 30 s old")
s.part("copies", "database", at(530, 146, beside=True), at(256, 206), name="Copies", note="about 1 s old")
s.part("main", "database", at(530, 246, beside=True), at(256, 396), name="Main", note="the truth")
s.wire("hit", "looks", "cache", label=f"{cached:,}", width=36, points=[(196, 78), (352, 78), (352, 50), (482, 50)], narrow={"points": [(98, 84), (98, 158)], "label_at": (124, 150)})
s.wire("miss", "looks", "copies", label=f"{rest:,}", width=4, points=[(196, 104), (330, 104), (330, 146), (488, 146)], narrow={"points": [(134, 84), (134, 116), (256, 116), (256, 166)], "label_at": (268, 146)})
s.wire("buy", "orders", "main", label=f"{orders}", width=2, points=[(196, 246), (488, 246)], narrow={"points": [(60, 356), (60, 396), (222, 396)], "label_at": (90, 388)})
still(
    "At the evening peak, when 9 looks in 10 find their counts in the cache.",
    column(s.draw(now=["hit", "miss", "buy"], filled={"cache": 3})),
)

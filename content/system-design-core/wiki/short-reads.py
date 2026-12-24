"""Where 120,000 clicks a second stop: most at the cache, a tenth at the database's copies."""

from visuals import at, column, scene, still

clicks, hits = 120_000, 0.9
cached = round(clicks * hits)
rest = clicks - cached
assert (cached, rest) == (108_000, 12_000)

s = scene(wide=(680, 206), narrow=(340, 316))
s.part("clicks", "phone", at(38, 98, beside=True), at(70, 40, 0.9, beside=True), name="120,000", note="clicks a second", big=True)
s.part("cache", "cache", at(560, 58, beside=True), at(92, 246), name="Cache", note="in memory")
s.part("db", "database", at(560, 152, beside=True), at(250, 246), name="Database", note="and copies")
s.wire(
    "hit", "clicks", "cache", label=f"{cached:,}", width=36,
    points=[(196, 84), (352, 84), (352, 58), (508, 58)],
    narrow={"points": [(92, 88), (92, 194)], "label_at": (122, 176)},
)
s.wire(
    "miss", "clicks", "db", label=f"{rest:,}", width=4,
    points=[(196, 110), (330, 110), (330, 152), (518, 152)],
    narrow={"points": [(122, 88), (122, 130), (250, 130), (250, 206)], "label_at": (262, 176)},
)
still(
    "At the peak, when 9 clicks in 10 find their link in the cache.",
    column(s.draw(now=["hit", "miss"], filled={"cache": 3})),
)

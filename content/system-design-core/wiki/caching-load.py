"""Where the reads of a busy app go once it has a cache."""

from visuals import at, column, scene, still

people, each = 10_000_000, 20
assert people * each == 200_000_000

s = scene(wide=(680, 196), narrow=(340, 300))
s.part("people", "person", at(38, 98, 0.9, beside=True), at(60, 38, 0.9, beside=True), name="200M", note="reads a day", big=True)
s.part("cache", "cache", at(590, 58, beside=True), at(92, 234), note="1 ms")
s.part("db", "database", at(590, 146, beside=True), at(250, 234), note="50 ms")
s.wire(
    "most", "people", "cache", label="most reads", width=30,
    points=[(176, 86), (352, 86), (352, 58), (544, 58)],
    narrow={"points": [(92, 84), (92, 188)], "label_at": (126, 166)},
)
s.wire(
    "rest", "people", "db", label="the rest", width=4,
    points=[(176, 106), (352, 106), (352, 146), (546, 146)],
    narrow={"points": [(118, 84), (118, 130), (250, 130), (250, 196)], "label_at": (262, 166)},
)
still(
    "10M people × 20 requests each. The cache takes most of the load off the database.",
    column(s.draw(now=["most", "rest"], filled={"cache": 3})),
)

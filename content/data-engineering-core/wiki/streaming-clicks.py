"""Quillby's clicks: the numbers the lessons of Streaming go on using."""

from visuals import at, column, scene, still

A_SECOND, DAY, EVENT, KEPT = 100, 86_400, 500, 7  # clicks, seconds, assumed bytes for each click, days
A_DAY = A_SECOND * DAY
assert A_DAY == 8_640_000 and A_DAY / 40_000 == 216  # for each of the 40,000 orders of a day
assert A_DAY * EVENT == 4.32e9 and round(A_DAY * EVENT * KEPT / 1e9) == 30

s = scene(wide=(680, 112), narrow=(340, 330))
FIGURES = [("rate", "person", "100", "clicks a second", 28), ("day", "browser", "8.64M", "clicks a day", 256), ("log", "queue", "30 GB", "in the log, 7 days", 500)]
for i, (id, icon, figure, what, x) in enumerate(FIGURES):
    s.part(id, icon, at(x, 74, 0.9, beside=True), at(60, 42 + i * 120, 0.9, beside=True), name=figure, note=what, big=True)
s.wire("seconds", "rate", "day", label="× 86,400 s", points=[(120, 34), (240, 34)], label_at=(142, 22), narrow={"points": [(60, 78), (60, 126)], "label_at": (76, 106)})
s.wire("bytes", "day", "log", label="× 500 bytes × 7", points=[(366, 34), (496, 34)], label_at=(372, 22), narrow={"points": [(60, 198), (60, 246)], "label_at": (76, 226)})
still(
    "A click is 500 bytes. A day of them is 4.3 GB, and the log keeps seven days.",
    column(s.draw(now=["seconds", "bytes"])),
)

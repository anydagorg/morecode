"""Two dates of order 1042, and one date table that answers for both under two names."""

from datetime import date

from visuals import at, column, scene, still

placed, sent = date(2026, 11, 2), date(2026, 11, 4)
assert (f"{placed:%A}", f"{sent:%A}") == ("Monday", "Wednesday")

s = scene(wide=(680, 170), narrow=(340, 342))
s.part("k1", "block", at(100, 46, size=(180, 56)), at(86, 40, size=(160, 56)), name="placed_key")
s.part("k2", "block", at(100, 124, size=(180, 56)), at(254, 40, size=(160, 56)), name="sent_key")
s.part("v1", "block", at(368, 46, size=(200, 56)), at(86, 150, size=(160, 56)), name="placed date")
s.part("v2", "block", at(368, 124, size=(200, 56)), at(254, 150, size=(160, 56)), name="sent date")
s.part("date", "table", at(608, 78, 1.1), at(170, 262, 1.1), name="date", note="one table")
for i, y in ((1, 46), (2, 124)):
    x = [86, 254][i - 1]
    s.wire(f"a{i}", f"k{i}", f"v{i}", points=[(194, y), (264, y)], narrow={"points": [(x, 72), (x, 118)]})
    s.wire(f"b{i}", f"v{i}", "date", points=[(472, y), (520, y), (520, [72, 94][i - 1]), (564, [72, 94][i - 1])], narrow={"points": [(x, 182), (x, 206), (150 + (i - 1) * 40, 206), (150 + (i - 1) * 40, 228)]})
still(
    "Order 1042 was placed on a Monday and sent on a Wednesday. One table knows both days.",
    column(s.draw(values={"k1": f"{placed:%Y%m%d}", "k2": f"{sent:%Y%m%d}", "v1": f"{placed:%A}", "v2": f"{sent:%A}"}, filled={"v1": 1, "v2": 1})),
)

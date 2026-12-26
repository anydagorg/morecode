"""Two sales of the pad, one day apart, each find the row that held on their day."""

from datetime import date

from visuals import at, go, scene, step

FIRST, MOVED, NEVER = date(2024, 1, 1), date(2026, 12, 1), date(9999, 12, 31)
ROWS = [(140, FIRST, MOVED), (5002, MOVED, NEVER)]
SOLD = [date(2026, 11, 30), date(2026, 12, 1)]


def version(day):
    found = [key for key, start, end in ROWS if start <= day < end]
    assert len(found) == 1
    return found[0]


assert [version(day) for day in SOLD] == [140, 5002]
# BETWEEN counts both ends, so on the day of the change it would find two rows.
assert len([key for key, start, end in ROWS if start <= MOVED <= end]) == 2

s = scene(wide=(680, 214), narrow=(340, 298))
s.part("s1", "block", at(130, 56, size=(200, 60)), at(84, 68, size=(156, 60)), name="order 6101, 30 Nov")
s.part("s2", "block", at(130, 156, size=(200, 60)), at(256, 68, size=(156, 60)), name="order 6102, 1 Dec")
s.part("v1", "block", at(544, 56, size=(220, 60)), at(84, 220, size=(156, 60)), name="until 1 Dec 26")
s.part("v2", "block", at(544, 156, size=(220, 60)), at(256, 220, size=(156, 60)), name="from 1 Dec 26")
s.wire("w1", "s1", "v1", points=[(238, 56), (426, 56)], narrow={"points": [(84, 102), (84, 186)]})
s.wire("w2", "s2", "v2", points=[(238, 156), (426, 156)], narrow={"points": [(256, 102), (256, 186)]})
VALUES = {"v1": "140, Paper", "v2": "5002, Drawing"}


def show(say, first, second, on=(), **drawn):
    values = VALUES | {"s1": first, "s2": second}
    step(say, s.draw(values=values, hidden=[w for w in ("w1", "w2") if w not in on], now=list(on), **drawn))


show("Two pads are sold, on **30 November** and on **1 December**. Both say only code 2004.", "code 2004", "code 2004", filled={"v1": 1, "v2": 1})
show("30 November is before 1 December, so order 6101 gets **key 140**, Paper.", "key 140", "code 2004", ["w1"], filled={"v1": 1, "v2": 1}, moves=[go("w1", tag="30 Nov", ms=1600)])
show("1 December is not before it. Order 6102 gets **key 5002**, Drawing.", "key 140", "key 5002", ["w2"], filled={"v1": 1, "v2": 1}, moves=[go("w2", tag="1 Dec", ms=1600)])
show("Each sale now holds one key for good. A report only joins on it, with no dates.", "key 140", "key 5002", filled={"v1": 1, "v2": 1, "s1": 1, "s2": 1})

"""A change is stamped at 01:58 and committed at 02:01, around a run at 02:00. An overlap finds it."""

from visuals import at, scene, step

STAMP, OTHER, RUN, COMMIT = "01:58", "01:59", "02:00", "02:01"
OVERLAP = 10


def minutes(time):
    return int(time[:2]) * 60 + int(time[3:])


def back(time, by):
    return "{:02}:{:02}".format(*divmod(minutes(time) - by, 60))


MARK = max(time for time, committed in ((OTHER, OTHER), (STAMP, COMMIT)) if committed < RUN)
assert MARK == OTHER and not STAMP > MARK
FROM = back(MARK, OVERLAP)
assert FROM == "01:49" and STAMP > FROM

X = {FROM: (48, 28), STAMP: (190, 88), OTHER: (290, 142), RUN: (390, 194), COMMIT: (490, 244), "next": (610, 301)}
s = scene(wide=(680, 262), narrow=(340, 262))
for time, (x, slim) in X.items():
    note = {"note": "next night"} if time == "next" else {}
    s.part(f"t{time.replace(':', '')}", "none", (x, 16), (slim, 16), name=RUN if time == "next" else time, **note)
s.part("mark", "none", at(56, 78, value=(0, 26)), at(44, 78, value=(0, 26)), name="mark")
s.part("a", "block", at(290, 92, size=(124, 54), badge=(-104, 0)), at(142, 92, size=(82, 54), badge=(74, -38)), name="3050")
s.part("b", "block", at(340, 168, size=(300, 54), badge=(196, 0)), at(166, 168, size=(156, 54), badge=(126, 0)), name="order 3042")
s.wire("run", "t0200", "b", plain=True, points=[(390, 30), (390, 139)], narrow={"points": [(194, 68), (194, 139)]})
s.wire("after", "b", "tnext", label=f"after {MARK}", points=[(290, 224), (610, 224)], label_at=(410, 246), narrow={"points": [(142, 224), (301, 224)], "label_at": (176, 246)})
s.wire("wide", "b", "tnext", label=f"after {FROM}", points=[(48, 224), (610, 224)], label_at=(290, 246), narrow={"points": [(28, 224), (301, 224)], "label_at": (126, 246)})


def show(say, a, b, mark, on=(), **drawn):
    step(say, s.draw(values={"a": a, "b": b, "mark": mark}, hidden=[w for w in ("run", "after", "wide") if w not in on], **drawn))


show("01:58. A transaction marks order 3042 as paid: `updated_at` is 01:58. It is still **open**.", "not yet", "not committed", "earlier", now="b")
show("01:59. Another one changes order 3050, and commits at once.", "committed", "not committed", "earlier", now="a", filled={"a": 1})
show(
    "02:00. The run sees only what is committed: order 3050. The mark becomes **01:59**.",
    "committed", "not committed", MARK, on=["run"], now=["run", "mark"], filled={"a": 1}, badges={"a": ("read", "done")},
)
show("02:01. Order 3042 commits, with a time **before the mark**.", "committed", "committed 02:01", MARK, now="b", filled={"a": 1, "b": 1})
show(
    "The next night's run asks for rows after 01:59. It **never reads** order 3042.",
    "committed", "committed 02:01", MARK, on=["after"], bad=["b"], now="after", filled={"a": 1, "b": 1}, badges={"b": ("missed", "bad")},
)
show(
    "With an **overlap** of 10 minutes it asks from 01:49. It reads 3042, and 3050 a second time.",
    "committed", "committed 02:01", MARK, on=["wide"], now="wide", filled={"a": 1, "b": 1}, badges={"a": "again", "b": ("read", "done")},
)

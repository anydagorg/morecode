"""Kappa changes its logic by running new code over the log beside the old job, and then switching."""

from visuals import at, go, scene, step

COMES, READS, KEPT, DAY = 100, 2_100, 7, 86_400  # clicks a second, assumed speed of the replay, days
HELD = COMES * DAY * KEPT
SECONDS = HELD / (READS - COMES)
assert HELD == 60_480_000 and SECONDS == 30_240 and SECONDS / 3600 == 8.4
assert COMES * DAY * 365 / (READS - COMES) / DAY == 18.25  # days for a year of clicks

s = scene(wide=(680, 306), narrow=(340, 450))
s.part("log", "queue", at(62, 152), at(170, 36), name="clicks, 7 days")
s.part("v1", "server", at(248, 62, 0.9, badge=(0, -44)), at(80, 146, 0.9, badge=(60, 0)), name="job 1")
s.part("v2", "server", at(248, 232, 0.9, badge=(0, -44)), at(260, 146, 0.9, badge=(-81, 0)), name="job 2")
s.part("t1", "block", at(414, 62, size=(130, 56)), at(80, 260, size=(140, 56)), name="table 1")
s.part("t2", "block", at(414, 232, size=(130, 56)), at(260, 260, size=(140, 56)), name="table 2")
s.part("dash", "browser", at(600, 152), at(170, 386), name="Dashboard")
s.wire("r1", "log", "v1", points=[(62, 126), (62, 62), (214, 62)], narrow={"points": [(128, 36), (80, 36), (80, 108)]})
s.wire("r2", "log", "v2", points=[(62, 210), (62, 232), (214, 232)], narrow={"points": [(212, 36), (260, 36), (260, 108)]})
s.wire("w1", "v1", "t1", points=[(282, 62), (342, 62)], narrow={"points": [(80, 204), (80, 224)]})
s.wire("w2", "v2", "t2", points=[(282, 232), (342, 232)], narrow={"points": [(260, 204), (260, 224)]})
s.wire("q1", "t1", "dash", points=[(486, 62), (600, 62), (600, 118)], narrow={"points": [(80, 296), (80, 386), (126, 386)]})
s.wire("q2", "t2", "dash", points=[(486, 232), (600, 232), (600, 210)], narrow={"points": [(260, 296), (260, 386), (214, 386)]})
WIRES = {"r1", "r2", "w1", "w2", "q1", "q2"}


def show(say, one, two, on=(), gone=(), **drawn):
    values = {"t1": one, "t2": two}
    filled = ({"t1": 1} if one not in ("removed", "none yet") else {}) | ({"t2": 1} if two not in ("removed", "none yet") else {})
    step(say, s.draw(values=values, filled=filled, now=list(on), hidden=sorted(WIRES - set(on) | set(gone)), **drawn))


show("Kappa has one path. **Job 1** reads the log and fills the table that the dashboard reads.", "old rule", "none yet", ["r1", "w1", "q1"])
show("The rule changes. **Job 2**, with the new code, starts at the **oldest** click the log still has.", "old rule", "filling", ["r1", "w1", "q1", "r2", "w2"], moves=[go("r2", tag="oldest click", ms=1800)], badges={"v2": "7 days behind"})
show("At an assumed 2,100 a second, with 100 coming in, job 2 needs about **8.4 hours** to catch up.", "old rule", "filling", ["r1", "w1", "q1", "r2", "w2"], moves=[go("r2", tag="2,100 a second", ms=1800)], badges={"v2": "catching up"})
show("It has **caught up**. Now the dashboard reads table 2.", "old rule", "new rule", ["r1", "w1", "r2", "w2", "q2"], moves=[go("q2", tag="switch", ms=1400)], badges={"v2": ("caught up", "done")})
show("Then job 1 and table 1 are removed. One code path again, with the new rule.", "removed", "new rule", ["r2", "w2", "q2"], badges={"v1": "stopped"})

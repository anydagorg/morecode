"""The nightly run reaches Monday, and the speed layer's Monday is thrown away."""

from visuals import at, go, scene, step

HOUR, DAY = 40, 960  # as in lambda-two
BEFORE = 8 * DAY

s = scene(wide=(680, 296), narrow=(340, 414))
s.part("clock", "clock", at(70, 46, 0.9, value=(0, 58)), at(60, 44, 0.9, value=(0, 56)))
s.part("job", "server", at(340, 46, 0.9, beside=True, badge=(-82, 0)), at(250, 44, 0.9, badge=(0, 66)), name="Nightly batch")
s.part("bview", "block", at(340, 148, size=(190, 60)), at(170, 158, size=(200, 58)), name="batch view")
s.part("mon", "block", at(170, 240, size=(170, 60)), at(90, 254, size=(150, 58)), name="speed: Monday")
s.part("tue", "block", at(510, 240, size=(170, 60)), at(250, 254, size=(150, 58)), name="speed: Tuesday")
s.part("total", "block", at(590, 100, size=(150, 60)), at(170, 366, size=(200, 58)), name="query answers")
s.wire("publish", "job", "bview", points=[(340, 80), (340, 110)], narrow={"points": [(218, 44), (170, 44), (170, 121)]})


def views(hours):
    return min(hours * HOUR, DAY)


def show(say, time, to_monday, monday, tuesday, on=(), drop=False, **drawn):
    batch = BEFORE + (DAY if to_monday else 0)
    total = batch + (0 if to_monday else monday) + tuesday
    values = {
        "clock": time, "bview": f"to {'Mon' if to_monday else 'Sun'}: {batch:,}",
        "mon": "thrown away" if drop else f"{monday:,}", "tue": f"{tuesday:,}" if tuesday else "none yet",
        "total": f"{total:,}",
    }
    filled = {"bview": 1, "total": 1} | ({} if drop else {"mon": 1}) | ({"tue": 1} if tuesday else {})
    step(say, s.draw(values=values, filled=filled, now=list(on), hidden=[] if on else ["publish"], **drawn))
    return total


assert show("Monday, 23:00. The batch view ends at Sunday, and the speed layer has Monday so far.", "Mon 23:00", False, views(23), 0) == 8_600
assert show("Tuesday, 02:00. The nightly run **starts**. Until it is done, in an hour, Monday stays in the speed layer.", "Tue 02:00", False, DAY, views(2), badges={"job": "running"}) == 8_720
before = BEFORE + DAY + views(3)
after = show("03:00. The batch view now ends at **Monday**. The query takes only Tuesday from the speed layer.", "Tue 03:00", True, DAY, views(3), ["publish"], moves=[go("publish", tag="8,640", ms=1500)], badges={"job": ("done", "done")})
assert before == after == 8_760
assert show("Monday's speed count is **thrown away**. The answer didn't jump: 8,760 before and after.", "Tue 03:00", True, DAY, views(3), drop=True) == 8_760

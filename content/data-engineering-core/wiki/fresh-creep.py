"""A run that takes four minutes longer every night, until the morning it is late."""

from datetime import date, timedelta

from visuals import scene, step, at

BEGAN, USUAL, MORE = date(2026, 12, 7), 40, 4  # the first night, and minutes: of a run, and more every night
TARGET, PROMISE, START = 7 * 60, 8 * 60, 2 * 60


def takes(night):
    return USUAL + MORE * night


def first(limit):
    return next(n for n in range(200) if takes(n) > limit)


NIGHTS = [0, first(2 * USUAL), 39, first(TARGET - START), first(PROMISE - START)]
DATES = [BEGAN + timedelta(days=n) for n in NIGHTS]
assert [f"{day.day} {day:%B}" for day in DATES] == ["7 December", "18 December", "15 January", "11 February", "26 February"]
ENDS = ["{:02}:{:02}".format(*divmod(START + takes(n), 60)) for n in NIGHTS]
assert ENDS == ["02:40", "03:24", "05:16", "07:04", "08:04"] and takes(NIGHTS[1]) == 84
assert NIGHTS[-1] - NIGHTS[1] == 70  # ten weeks from the first sign to the broken promise

FIRST, LAST = START, 9 * 60
WIDE, SLIM = (200, 660), (10, 330)


def x(minutes, ends):
    return round(ends[0] + (minutes - FIRST) / (LAST - FIRST) * (ends[1] - ends[0]), 1)


s = scene(wide=(680, 290), narrow=(340, 366))
for hour, id in ((START, "start"), (TARGET, "target"), (PROMISE, "promise")):
    s.part(id, "none", at(x(hour, WIDE), 14), at(max(x(hour, SLIM), 28), 14), name=f"{hour // 60:02}:00")
for i, day in enumerate(DATES):
    y, slim = 58 + i * 48, 50 + i * 62
    s.part(f"d{i}", "none", at(56, y + 4, value=(100, -4)), at(58, slim, value=(108, -4)), name=f"{day.day} {day:%b}")
    end = START + takes(NIGHTS[i])
    s.wire(f"run{i}", "start", f"d{i}", plain=True, width=20, points=[(x(START, WIDE), y), (x(end, WIDE), y)], narrow={"points": [(x(START, SLIM), slim + 22), (x(end, SLIM), slim + 22)]})
for id, hour in (("target", TARGET), ("promise", PROMISE)):
    s.wire(f"{id}_line", id, "d4", plain=True, points=[(x(hour, WIDE), 30), (x(hour, WIDE), 274)], narrow={"points": [(x(hour, SLIM), 28), (x(hour, SLIM), 340)]})


def show(say, nights, **drawn):
    step(say, s.draw(values={f"d{i}": ENDS[i] for i in range(nights)}, hidden=[f"run{i}" for i in range(nights, len(NIGHTS))], now=f"run{nights - 1}" if not drawn else None, **drawn))


show("A new step ranks products by **all** their clicks since 7 December. The first run is ready at 02:40, as ever.", 1)
show("Every night has one more day of clicks, and takes 4 minutes longer. After 11 nights the run takes **twice as long**.", 2)
show("In January it is ready at 05:16. Nobody notices, as the reports are there when people come in.", 3)
show("On 11 February it is ready at 07:04. That is after the **team's target** of 07:00.", 4)
show("On 26 February it misses **08:00**, and people wait. No task failed on any of these nights.", 5, bad="run4")

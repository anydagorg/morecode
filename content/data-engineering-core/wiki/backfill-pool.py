"""90 days run again, 3 at a time, with a fourth slot left for tonight's run."""

from datetime import date, timedelta

from visuals import at, scene, step

FIRST, LAST = date(2026, 8, 5), date(2026, 11, 2)
DAYS = (LAST - FIRST).days + 1
MINUTES, AT_ONCE = 4, 3
assert DAYS == 90
assert DAYS * MINUTES == 6 * 60  # one at a time
assert DAYS // AT_ONCE * MINUTES == 2 * 60  # three at a time
TONIGHT = LAST + timedelta(days=1)
assert date(2026, 11, 4).strftime("%A") == "Wednesday"
AT_TWO = 60 // MINUTES * AT_ONCE  # done an hour after a start at 01:00
assert AT_TWO == 45


def said(day):
    return f"{day.day} {day:%b}"


s = scene(wide=(680, 240), narrow=(340, 250))
s.part("done", "block", at(340, 42, size=(240, 56)), at(170, 42, size=(220, 56)), name="days run again")
for n in range(AT_ONCE):
    s.part(f"slot{n}", "block", at(100 + 140 * n, 156, size=(120, 52)), at(58 + 112 * n, 142, size=(104, 52)), name=f"backfill {n + 1}")
s.part("tonight", "block", at(580, 156, size=(150, 52)), at(170, 214, size=(220, 52)), name="tonight's run")


def show(say, done, slots, tonight, lit=()):
    values = {"done": f"{done} of {DAYS}", "tonight": tonight}
    values |= {f"slot{n}": slots[n] for n in range(AT_ONCE)}
    step(say, s.draw(values=values, filled={part: 1 for part in lit}))


def days_from(n):
    return [said(FIRST + timedelta(days=n + i)) for i in range(AT_ONCE)]


SLOTS = [f"slot{n}" for n in range(AT_ONCE)]
show("01:00 on Wednesday 4 November: 90 days to run again, 5 August to 2 November, 4 minutes each.", 0, ["free"] * 3, "at 02:00")
show("They go **3 at a time**, oldest first. The warehouse keeps room for other work.", 0, days_from(0), "at 02:00", lit=SLOTS)
show("02:00: 45 days are done. Tonight's run starts in its **own place** and isn't held up.", AT_TWO, days_from(AT_TWO), said(TONIGHT), lit=[*SLOTS, "tonight"])
show("03:00: all 90 are done, after 2 hours. One at a time it would have taken 6.", DAYS, ["free"] * 3, "done", lit=["done"])

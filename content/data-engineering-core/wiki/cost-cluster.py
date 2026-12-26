"""A cluster of 10 machines started for one query on a Friday, with and without a stop when idle."""

from datetime import datetime, timedelta

from visuals import at, scene, step

HOUR = 10 * 0.30  # 10 machines at an assumed €0.30
START = datetime(2027, 4, 9, 17, 0)
DONE, STOP = START + timedelta(minutes=30), START + timedelta(minutes=60)  # idle 30 minutes
BACK = datetime(2027, 4, 12, 9, 0)


def bill(until):
    return (until - START).total_seconds() / 3600 * HOUR


assert START.strftime("%A") == "Friday" and BACK.strftime("%A") == "Monday"
assert (bill(DONE), bill(STOP), bill(START + timedelta(days=1)), bill(BACK)) == (1.5, 3.0, 72.0, 192.0)

s = scene(wide=(680, 200), narrow=(340, 330))
s.part("clock", "clock", at(82, 80, value=(0, 62)), at(170, 44, beside=True, value=(100, 0)))
s.part("left", "server", at(312, 80, badge=(0, -54), value=(0, 74)), at(84, 190, badge=(0, -52), value=(0, 74)), name="Left running")
s.part("auto", "server", at(540, 80, badge=(0, -54), value=(0, 74)), at(256, 190, badge=(0, -52), value=(0, 74)), name="Stops when idle")


def show(say, time, left, auto, **drawn):
    step(say, s.draw(values={"clock": time, "left": f"€{left}", "auto": f"€{auto}"}, **drawn))


show("**Friday 17:00**. Two analysts each start a cluster of 10 machines. One is set to stop when idle.", "Fri 17:00", 0, 0, now=["left", "auto"])
show("**17:30**: the query is done. Both clusters now sit idle, and both are still billed.", "Fri 17:30", "1.50", "1.50")
show("**18:00**: one has been idle for 30 minutes, as long as it was told to wait, and **stops**.", "Fri 18:00", 3, 3, done="auto", badges={"auto": ("stopped", "done")})
show("**Saturday 17:00**. Nobody is there, and the other one is still on.", "Sat 17:00", 72, 3, done="auto", bad="left", badges={"auto": ("stopped", "done"), "left": ("on", "bad")})
show("**Monday 09:00**: €192 against €3, for the same half hour of work.", "Mon 09:00", 192, 3, done="auto", bad="left", badges={"auto": ("stopped", "done"), "left": ("on", "bad")})

"""A schedule that was off for a weekend: what catchup off makes, and what catchup on makes."""

from datetime import datetime, timedelta

from visuals import at, scene, step

OFF, ON = datetime(2026, 11, 27, 12), datetime(2026, 11, 30, 10)
assert OFF.strftime("%A") == "Friday" and ON.strftime("%A") == "Monday"
DUE = [OFF.replace(hour=2) + timedelta(days=n) for n in range(1, 4)]
assert all(OFF < run < ON for run in DUE) and DUE[0] - timedelta(days=1) < OFF
NAMES = [f"{run:%a} {run.day} Nov" for run in DUE]
assert NAMES == ["Sat 28 Nov", "Sun 29 Nov", "Mon 30 Nov"]

s = scene(wide=(680, 190), narrow=(340, 250))
s.part("schedule", "block", at(84, 110, size=(140, 62)), at(170, 46, size=(160, 62)), name="schedule")
s.part("head", "none", at(440, 22), at(170, 122), name="runs due at 02:00")
for i, name in enumerate(NAMES):
    s.part(f"r{i}", "block", at(276 + i * 164, 110, size=(142, 62), badge=(0, 48)), at(60 + i * 110, 180, size=(102, 62), badge=(0, 46)), name=name)


def show(say, schedule, runs, **drawn):
    values = {"schedule": schedule} | {f"r{i}": said for i, said in enumerate(runs)}
    made = [f"r{i}" for i, said in enumerate(runs) if said == "run"]
    step(say, s.draw(values=values, filled={id: 1 for id in made}, done=made, **drawn))


show("Friday 27 November, 12:00: the schedule is switched **off**, for work on the warehouse.", "off", ["to come", "to come", "to come"], now="schedule")
show("It is on again on Monday at 10:00. Three runs were due meanwhile. Which of them are made?", "on", ["missed", "missed", "missed"], now="schedule", bad=["r0", "r1", "r2"])
show("**Catchup off**, the default in Airflow 3: only the **latest** run is made, Monday's.", "catchup off", ["skipped", "skipped", "run"])
show("**Catchup on**: all three are made, one for each time that was missed.", "catchup on", ["run", "run", "run"])

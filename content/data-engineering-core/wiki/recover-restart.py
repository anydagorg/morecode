"""A run of six steps that stops at the fourth, and goes on from there hours later."""

from datetime import datetime, timedelta

from visuals import at, scene, step

STEPS = [("copy orders", 8), ("copy payments", 6), ("check", 4), ("clean", 10), ("build sales", 8), ("publish", 4)]
START, AGAIN = datetime(2027, 3, 23, 2, 0), datetime(2027, 3, 23, 6, 30)
TARGET = AGAIN.replace(hour=7, minute=0)


def minutes(steps):
    return timedelta(minutes=sum(m for _, m in steps))


BEFORE, END = START + minutes(STEPS[:3]), AGAIN + minutes(STEPS[3:])
FROM_ONE = AGAIN + minutes(STEPS)
assert minutes(STEPS) == timedelta(minutes=40)
assert f"{BEFORE:%H:%M}" == "02:18" and f"{END:%H:%M}" == "06:52" and f"{FROM_ONE:%H:%M}" == "07:10"
assert END <= TARGET < FROM_ONE

s = scene(wide=(680, 252), narrow=(340, 478))
for i, (name, _) in enumerate(STEPS):
    row, col = divmod(i, 3)
    s.part(f"s{i}", "block", at(92 + col * 190, 56 + row * 130, size=(150, 56), badge=(72, -38), value=(0, 46)), at(136, 32 + i * 74, size=(172, 48), badge=(108, -8), value=(112, 12)), name=f"{i + 1}. {name}")
s.part("clock", "clock", at(634, 120, value=(0, 40)), at(304, 440, value=(-70, 0)))
for i in range(5):
    if i == 2:
        s.wire("w2", "s2", "s3", points=[(472, 112), (472, 134), (92, 134), (92, 154)], narrow={"points": [(136, 205), (136, 229)]})
    else:
        row, col = divmod(i, 3)
        s.wire(f"w{i}", f"s{i}", f"s{i + 1}", points=[(171 + col * 190, 56 + row * 130), (199 + col * 190, 56 + row * 130)], narrow={"points": [(136, 57 + i * 74), (136, 81 + i * 74)]})


def show(say, time, done, failed=None, now=None, **drawn):
    ids = [f"s{i}" for i in range(done)]
    values = {"clock": f"{time:%H:%M}"} | {f"s{i}": "kept" if i < done else "not run" for i in range(len(STEPS))}
    values |= {} if failed is None else {f"s{failed}": "stopped"}
    badges = {} if failed is None else {f"s{failed}": ("failed", "bad")}
    step(say, s.draw(values=values, done=ids, filled={id: 1 for id in ids}, now=now, bad=None if failed is None else f"s{failed}", badges=badges, **drawn))


show("**02:00**. Six steps load a day. Each one writes its result to a table of its own.", START, 0, now="s0")
show(f"By {BEFORE:%H:%M} the first three have succeeded, and their results are **kept**.", BEFORE, 3, now="s3")
show("Step 4 meets a status it doesn't know, `returned`, and fails. Steps 5 and 6 don't start.", BEFORE, 3, failed=3)
show(f"**{AGAIN:%H:%M}**. The code is fixed. The run goes on **from step 4**, not from step 1.", AGAIN, 3, now="s3")
show(f"**{END:%H:%M}**: published, before 07:00. From step 1 it would have been {FROM_ONE:%H:%M}.", END, 6)

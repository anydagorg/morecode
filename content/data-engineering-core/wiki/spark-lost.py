"""A machine dies in the middle of a job. Only what it had finished is worked out again."""

from visuals import at, go, scene, step

TASKS, MACHINES = 12_000, 10
EACH = TASKS // MACHINES
HALF = EACH // 2
assert (EACH, HALF) == (1_200, 600) and HALF / TASKS == 0.05
left = round(TASKS / (MACHINES - 1))
assert left == 1_333

s = scene(wide=(680, 270), narrow=(340, 440))
s.part("driver", "server", at(76, 130, badge=(14, -52), value=(0, 78)), at(170, 40, badge=(0, 0), value=(104, 0)), name="Driver")
Y, SLIM = [36, 102, 168, 234], [146, 226, 306, 386]
NAMES = ["machine 1", "machine 2", "machine 3", "7 more"]
for i, name in enumerate(NAMES):
    s.part(f"m{i}", "block", at(430, Y[i], size=(230, 56), badge=(180, 0)), at(176, SLIM[i], size=(190, 58), badge=(110, -30)), name=name)
    s.wire(
        f"w{i}", "driver", f"m{i}",
        points=[(110, 112 + i * 12), (246 - abs(1.5 - i) * 24, 112 + i * 12), (246 - abs(1.5 - i) * 24, Y[i]), (309, Y[i])],
        narrow={"points": [(134, 30 + i * 9), (54 - i * 12, 30 + i * 9), (54 - i * 12, SLIM[i]), (75, SLIM[i])]},
    )
WIRES = {f"w{i}" for i in range(4)}
DONE = [f"{HALF} of {EACH:,}"] * 3 + [f"{7 * HALF:,} of {7 * EACH:,}"]


def show(say, values, driver, on=(), **drawn):
    held = {f"m{i}": text for i, text in enumerate(values)} | {"driver": driver}
    step(say, s.draw(values=held, hidden=sorted(WIRES - set(on)), filled={f"m{i}": 1 for i, text in enumerate(values) if text != "gone"}, now=list(on), **drawn))


show("Half-way: each machine has finished 600 of its 1,200 tasks. The counts lie on its **own disk**.", DONE, f"{TASKS // 2:,} done", ["w0", "w1", "w2", "w3"])
lost = DONE[:2] + ["gone", DONE[3]]
show("**Machine 3 dies**, and the counts of its 600 finished tasks are gone with it.", lost, "5,400 done", bad="m2", badges={"m2": ("600 lost", "bad")})
show("The driver knows the **recipe** of each: which part of the clicks to read, and which steps to run.", lost, "600 recipes", bad="m2", badges={"m2": ("600 lost", "bad")})
AGAIN = ["w0", "w1", "w3"]
show(
    "The other nine run **those 600 again**, from copies of the clicks. The 5,400 others stay done.",
    lost, "600 again", AGAIN, bad="m2", badges={"m2": ("600 lost", "bad")}, moves=[go(w, tag="tasks", ms=1600) for w in AGAIN],
)
show(
    "All 12,000 are done, and only **1 in 20** had to run twice. The job didn't start over.",
    [f"about {left:,} done"] * 2 + ["gone", f"7 × {left:,} done"], f"{TASKS:,} done", bad="m2",
)

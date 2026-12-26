"""One key with a fifth of the rows: 199 tasks take a minute, one takes an hour."""

from visuals import at, scene, step

CLICKS_A_SECOND, RESELLER = 100, 22  # of them from the reseller's program, assumed
BYTES = CLICKS_A_SECOND * 86_400 * 365 * 500  # a year of clicks
TASKS, MORE, CORES = 200, 8_000, 160
SPEED = 100e6  # bytes a second that one task joins, assumed

heavy_key = BYTES * RESELLER // CLICKS_A_SECOND
other = (BYTES - heavy_key) / TASKS
heavy = heavy_key + other
assert round(heavy_key / 1e9) == 347 and round(other / 1e9) == 6 and round(heavy / 1e9) == 353
assert round(other / SPEED) == 61 and round(heavy / SPEED / 60) == 59
# 8,000 tasks shrink the others and leave the key where it is
assert round((BYTES - heavy_key) / MORE / 1e6) == 154 and round((heavy_key + (BYTES - heavy_key) / MORE) / SPEED / 60) == 58
assert round(2 * other / SPEED / 60) == 2  # the 199 others are through in two waves

s = scene(wide=(680, 232), narrow=(340, 330))
NAMES = ["task 1", "task 2", "task 3", "task 4", "196 more"]
Y = [30, 86, 142, 198]
for i, name in enumerate(["task 1", "task 2", "196 more"]):
    s.part(f"t{i}", "block", at(174, 34 + i * 72, size=(300, 58)), at(170, 34 + i * 70, size=(280, 58)), name=name)
s.part("big", "block", at(508, 106, size=(300, 130), badge=(104, -66)), at(170, 274, size=(280, 108), badge=(80, -54)), name="the reseller's task")


def show(say, usual, big, **drawn):
    values = {f"t{i}": usual for i in range(3)} | {"big": big}
    step(say, s.draw(values=values, **drawn))


show("The clicks join each customer's profile, on 200 tasks. Spark's own cure for this is **switched off** here.", "6 GB, running", "353 GB, running")
show("After 2 minutes, **199 tasks are done**. 159 cores have nothing left to do.", "6 GB, done", "353 GB, running", filled={"t0": 1, "t1": 1, "t2": 1})
show("One task has all 694 million clicks of **one customer**, a reseller: 353 GB, not 6.", "6 GB, done", "353 GB, running", filled={"t0": 1, "t1": 1, "t2": 1}, badges={"big": ("still running", "bad")})
show("It runs for **59 minutes**, and the next stage waits for it.", "1 minute each", "59 minutes", filled={"t0": 1, "t1": 1, "t2": 1}, badges={"big": ("still running", "bad")})
show("With 8,000 tasks the others shrink to 154 MB. This one still takes 58 minutes: **one key is one task**.", "154 MB each", "347 GB, 58 min", filled={"t0": 1, "t1": 1, "t2": 1}, badges={"big": ("still running", "bad")})

"""The reader stops on a Friday. The database keeps the log for it, until the disk is full."""

from visuals import at, scene, step

RATE, FREE, LIMIT = 2, 60, 40  # GB of log an hour, GB free, and the limit of the last step, in GB
DAYS = ["Fri", "Sat", "Sun"]
STOP = 18


def when(hours):
    day, hour = divmod(STOP + hours, 24)
    return f"{DAYS[day]} {hour:02}:00"


assert RATE * 24 == 48 and when(24) == "Sat 18:00"
assert when(FREE // RATE) == "Sun 00:00" and when(LIMIT // RATE) == "Sat 14:00"

BLOCK = 10
s = scene(wide=(680, 246), narrow=(340, 358))
s.part("clock", "clock", at(48, 62, 0.9, value=(82, 0)), at(48, 52, 0.9, value=(82, 0)))
s.part("db", "database", at(280, 62, value=(0, 74), badge=(74, -34)), at(80, 142, value=(0, 74), badge=(4, -46)), name="Database")
s.part("reader", "server", at(560, 62, value=(0, 74), badge=(0, -50)), at(260, 142, value=(0, 74), badge=(4, -46)), name="Reader")
s.wire("read", "db", "reader", points=[(312, 74), (526, 74)], narrow={"points": [(112, 142), (226, 142)]})
for i in range(FREE // BLOCK):
    s.part(f"d{i}", "block", at(60 + i * 112, 210, size=(104, 56)), at(58 + i % 3 * 112, 264 + i // 3 * 62, size=(104, 54)), name=f"{BLOCK} GB")


def show(say, time, log, place, **drawn):
    values, filled = {"clock": time, "reader": place, "db": f"{log} GB kept"}, {}
    for i in range(FREE // BLOCK):
        here = min(max(log - i * BLOCK, 0), BLOCK)
        values[f"d{i}"] = "free" if not here else "log" if here == BLOCK else f"{here} GB of log"
        if here:
            filled[f"d{i}"] = 1
    step(say, s.draw(values=values, filled=filled, **drawn))


show("The reader keeps up, so PostgreSQL can delete the log behind it. **60 GB are free.**", "Fri 17:00", 0, "up to date", now="read")
stopped = {"reader": ("stopped", "bad")}
show("The reader stops. Its **replication slot** tells PostgreSQL to keep the log from here.", when(0), 0, "at Fri 18:00", bad=["read", "reader"], badges=stopped)
show("The shop goes on, and writes 2 GB of log an hour. After a day it is **48 GB**.", when(24), RATE * 24, "at Fri 18:00", bad=["read", "reader"], badges=stopped)
show(
    "After 30 hours the **disk is full**. The database shuts down, and so does the shop.",
    when(FREE // RATE), FREE, "at Fri 18:00", bad=["read", "reader", "db"], badges=stopped | {"db": ("down", "bad")},
)
show(
    "With a **limit of 40 GB** the log goes on Saturday. The shop stays up, the reader starts over.",
    when(LIMIT // RATE + 1), 0, "must start again", bad=["read", "reader"], badges=stopped | {"db": ("up", "done")},
)

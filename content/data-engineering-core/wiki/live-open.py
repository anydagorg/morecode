"""The newest minutes at 20:41: one is still filling, one is waiting for late orders, and one is complete."""

from visuals import at, go, scene, step

WAIT = 10
s = scene(wide=(680, 250), narrow=(340, 380))
MINUTES = ["20:39", "20:40", "20:41"]
for i, name in enumerate(MINUTES):
    s.part(f"m{i}", "block", at(116 + i * 224, 60, size=(200, 74), badge=(0, 52)), at(170, 46 + i * 92, size=(220, 60), badge=(0, 40)), name=name)
s.part("hour", "block", at(340, 200, size=(330, 70)), at(170, 338, size=(300, 66)), name="Last hour, to 20:40")


def complete(end, newest):
    return newest - WAIT >= end


def show(say, newest, counts, **drawn):
    """`newest` is the time of the newest order, in seconds after 20:40."""
    done = [complete(end, newest) for end in (0, 60, 120)]
    badges = {f"m{i}": ("complete", "done") if ok else ("so far", "now") for i, ok in enumerate(done)}
    total = 58 * 50 + sum(counts[:2])
    values = {f"m{i}": f"{n} orders" for i, n in enumerate(counts)} | {"hour": f"{total:,} " + ("orders" if done[1] else "so far")}
    step(say, s.draw(values=values, badges=badges, filled={f"m{i}": 1 for i, ok in enumerate(done) if ok}, **drawn))


show("20:41:07. The newest order is of 20:41:05. The minute **20:41 is still filling**.", 65, [50, 49, 5], now="m2")
show("20:40 is over, but not complete. An order up to **10 seconds** older than the newest may still come.", 65, [50, 49, 5], now="m1")
show("One arrives: placed at 20:40:58, saved a few seconds later. It counts in **its own minute**.", 67, [50, 50, 6], now="m1")
show("An order of **20:41:10** comes in. Nothing before 20:41:00 is expected now, so 20:40 is complete.", 70, [50, 50, 8], now="m1")
show("The last hour is 3,000 orders. “So far” is gone, but a **cancellation** can still change it.", 70, [50, 50, 8], done="hour")

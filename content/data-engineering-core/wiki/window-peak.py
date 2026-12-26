"""A mobile network is down for ten minutes. Counting by arrival then shows a rush that never was."""

from visuals import at, scene, step

EACH = 100 * 5 * 60  # clicks in five minutes
HELD = EACH // 3  # a third of them come over this network
assert (EACH, HELD) == (30_000, 10_000)
TIMES = ["12:00", "12:05", "12:10", "12:15"]
DOWN = [1, 2]  # the windows it was down in
on_time = [EACH - HELD if i in DOWN else EACH for i in range(4)]
arrival = on_time[:3] + [EACH + HELD * len(DOWN)]
assert arrival == [30_000, 20_000, 20_000, 50_000] and sum(arrival) == 4 * EACH

s = scene(wide=(680, 236), narrow=(340, 472))
for c, title in (("a", "By arrival time"), ("e", "By event time")):
    left, down = (170, 0) if c == "a" else (510, 0), (170, 0) if c == "a" else (170, 236)
    s.part(c, "none", (left[0], 14), (170, 14 if c == "a" else down[1] + 48), name=title)

    def bar(id, i, low, high):
        """From `low` to `high` clicks, in window `i`."""
        def spots(middle, top):
            across = middle - 117 + i * 78
            return [(across, top + 170 - low / 1000 * 2.6), (across, top + 170 - high / 1000 * 2.6)]
        s.wire(id, c, f"{c}{i}", plain=True, width=36, points=spots(left[0], 0), narrow={"points": spots(170, down[1])})

    for i, time in enumerate(TIMES):
        s.part(f"{c}{i}", "none", at(left[0] - 117 + i * 78, 200, value=(0, 22)), at(53 + i * 78, down[1] + 200, value=(0, 22)), name=time)
        bar(f"{c}{i}base", i, 0, on_time[i])
    for i in [3] if c == "a" else DOWN:
        bar(f"{c}{i}late", i, on_time[i], arrival[i] if c == "a" else EACH)
LATE = ["a3late", "e1late", "e2late"]


def show(say, windows, late=(), **drawn):
    """The first `windows` are counted, and `late` are the clicks that came afterwards."""
    values = {}
    for c in "ae":
        for i in range(4):
            count = on_time[i] if f"{c}{i}late" not in late else arrival[i] if c == "a" else EACH
            values[f"{c}{i}"] = f"{count:,}" if i < windows else "not yet"
    hidden = [f"{c}{i}base" for c in "ae" for i in range(windows, 4)] + [id for id in LATE if id not in late]
    step(say, s.draw(values=values, hidden=hidden, **drawn))


show("Clicks come in at an even 100 a second. That is 30,000 in five minutes, in both charts.", 1)
show("12:05 to 12:15. A mobile network is **down**, and a third of the clicks wait on the phones.", 3)
show("12:15 to 12:20. It's back, and 20,000 old clicks arrive at once. By arrival it looks like a **rush**.", 4, LATE, bad="a3late")
show("By event time the old clicks went back to where they belong: 10,000 to 12:05, 10,000 to 12:10.", 4, LATE, now=["e1late", "e2late"], bad="a3late")

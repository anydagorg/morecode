"""From 300 million monthly users to the tweets a second at peak, one step at a time."""

from visuals import at, go, scene, step

monthly = 300_000_000
daily = monthly * 50 // 100
tweets = daily * 2
average = round(tweets / 86_400, -2)
peak = average * 2
assert (daily, tweets, average, peak) == (150_000_000, 300_000_000, 3500, 7000)

FIGURES = [f"{monthly // 10**6}M", f"{daily // 10**6}M", f"{tweets // 10**6}M", f"{average:,.0f}", f"{peak:,.0f}"]
PARTS = [
    ("monthly", "person", "Monthly", "users"),
    ("daily", "phone", "Daily", "users"),
    ("tweets", "file", "Tweets", "a day"),
    ("average", "clock", "Average", "tweets a second"),
    ("peak", "server", "Peak", "tweets a second"),
]
SUMS = ["× 50%", "× 2", "÷ 86,400", "× 2"]
s = scene(wide=(680, 164), narrow=(290, 392))
for i, (id, icon, name, note) in enumerate(PARTS):
    s.part(
        id, icon,
        at(60 + i * 140, 92, value=(0, -56)),
        at(38, 34 + i * 81, 0.7, beside=True, value=(210, 0)),
        name=name, note=note,
    )
for i, sum_ in enumerate(SUMS):
    middle = 130 + i * 140
    s.wire(f"w{i}", PARTS[i][0], PARTS[i + 1][0], label=sum_, label_at=(middle - len(sum_) * 3.9, 114))
WIRES = [f"w{i}" for i in range(len(SUMS))]


def reach(say, i):
    values = {PARTS[n][0]: FIGURES[n] for n in range(i + 1)}
    last = i == len(PARTS) - 1
    values[PARTS[i][0]] = (FIGURES[i], "done" if last else "now")
    step(
        say,
        s.draw(
            now=WIRES[i - 1] if i else None,
            values=values,
            hidden=WIRES[i:],
            moves=[go(WIRES[i - 1], tag=FIGURES[i - 1], ms=1400)] if i else [],
        ),
    )


reach("A Twitter-style app has **300M** users a month.", 0)
reach("Half of them open it on a given day: **150M**.", 1)
reach("Each one writes 2 tweets, so **300M** tweets a day.", 2)
reach("A day has 86,400 seconds. That is about **3,500** tweets a second.", 3)
reach("Peak is twice the average: design for **7,000** tweets a second.", 4)

"""A new feature gets a past: each night is worked out with what had arrived by then."""

from visuals import records, step

CLICKS = [(3, "19:02", 3), (3, "19:11", 3), (3, "19:35", 4), (3, "19:59", 3), (3, "20:03", 3)]  # Ella's: day, time, and the day it arrived
NIGHTS = [3, 4, 5, 6]  # the run of 02:30 on each of these days


def count(night, arrived=True):
    """Clicks of the seven days before the night, and only those that were there."""
    return sum(night - 7 <= day < night and (not arrived or got < night) for day, _, got in CLICKS)


assert [count(n) for n in NIGHTS] == [0, 4, 5, 5] and count(4, arrived=False) == 5
DAYS = {3: "Thu", 4: "Fri", 5: "Sat", 6: "Sun"}


def table(values, **marks):
    rows = [[f"{DAYS[n]} {n} Dec", values.get(n, "…"), f"{n} Dec 02:30" if n in values else "…"] for n in NIGHTS]
    return records(["night to", "clicks_7d", "known from"], rows, **marks)


step("Wednesday 16 December. A new feature, `clicks_7d`, starts tonight. **It has no past** to learn from.", table({}))
step("The clicks of a year are kept, so its past can be made. Take Ella, and the **night to 4 December**.", table({}, now=1))
step("By the time on them, five clicks are of Thursday. But one was still **on her phone** until Friday.", table({4: 5}, now=1))
step("The run of that night would have found 4. So count only **what had arrived** by 02:30.", table({4: 4}, now=1))
step("Every night is made this way. Another column says that these rows were **made on 16 December**.", table({n: count(n) for n in NIGHTS}, done=[0, 1, 2, 3]))

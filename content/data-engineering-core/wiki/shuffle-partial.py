"""Rows that go through the shuffle: every click, or a partial count from each task."""

from visuals import bars, step

CLICKS, TASKS, PRODUCTS, CUSTOMERS = 3_200_000_000, 12_000, 5_000, 2_000_000
partial = TASKS * PRODUCTS  # at most: a task has seen every product
assert partial == 60_000_000 and CLICKS // partial == 53
a_task = CLICKS / TASKS
seen = CUSTOMERS * (1 - (1 - 1 / CUSTOMERS) ** a_task)  # different customers in one task, if spread evenly
assert round(a_task) == 266_667 and round(seen, -4) == 250_000 and round(TASKS * seen / 1e9, 1) == 3.0


def show(say, *found):
    names = ("Count by product, every click sent", "Count by product, partial counts sent", "Count by customer, partial counts sent")
    icons = ("browser", "table", "person")
    step(say, bars(*[(name, value, label, icon, mark) for name, icon, (value, label, mark) in zip(names, icons, [*found, *[(0, "to come", None)] * (3 - len(found))])]))


ALL = (CLICKS / 1e9, "3.2 billion", None)
FEW = (partial / 1e9, "60 million", "done")
show("Count a year of clicks for each product. Sent one by one, **3.2 billion rows** cross the shuffle.", ALL)
show("But each of 12,000 tasks can count first, and send one row for each product: **53 times fewer**.", ALL, FEW)
show("For each of 2 million customers, a task finds few repeats. If they are spread evenly, it **hardly helps**.", ALL, FEW, (round(TASKS * seen / 1e9, 1), "3.0 billion", "bad"))

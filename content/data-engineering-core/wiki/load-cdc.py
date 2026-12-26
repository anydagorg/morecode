"""A batch of changes with two for one order: merged as it is, the statement fails. Keeping the
last change of each order first, it goes through."""

from visuals import at, go, scene, step

BATCH = [(701, "5105", "update", "paid"), (702, "5104", "delete", None), (703, "5105", "update", "shipped")]
TABLE = {"5104": "placed", "5105": "placed"}

last = {}
for position, order, change, status in BATCH:  # in the order of the log
    last[order] = (position, change, status)
assert [position for position, *_ in last.values()] == [703, 702]
after = dict(TABLE)
for order, (_, change, status) in last.items():
    if change == "delete":
        del after[order]
    else:
        after[order] = status
assert after == {"5105": "shipped"}

s = scene(wide=(680, 250), narrow=(340, 250))
s.part("head_batch", "none", (170, 18), (84, 18), name="the batch")
s.part("head_table", "none", (510, 18), (264, 18), name="orders")
for n, (position, *_) in enumerate(BATCH):
    y = 68 + 62 * n
    s.part(f"c{position}", "block", at(170, y, size=(200, 50)), at(84, y, size=(152, 50)), name=f"change {position}")
for n, order in enumerate(TABLE):
    y = 99 + 62 * n
    s.part(f"o{order}", "block", at(510, y, size=(180, 50)), at(264, y, size=(120, 50)), name=f"order {order}")
s.wire("merge", "c702", "o5104", points=[(278, 130), (412, 130)], narrow={"points": [(168, 130), (196, 130)]})

SAID = {position: f"{order}: {status or 'deleted'}" for position, order, _, status in BATCH}


def show(say, table, batch=None, on=False, lit=(), **drawn):
    values = {f"c{p}": text for p, text in (SAID | (batch or {})).items()}
    values |= {f"o{order}": status for order, status in table.items()}
    step(say, s.draw(values=values, hidden=[] if on else ["merge"], filled={part: 1 for part in lit}, **drawn))


show("A batch from the log, to go into `orders`. Order 5105 changes **twice**: paid, then shipped.", TABLE, lit=["c701", "c703"])
show(
    "Merge it as it is, and two changes match order 5105. BigQuery and PostgreSQL **stop** with an error.",
    TABLE, on=True, lit=["c701", "c703", "o5105"],
)
show("So first keep the **last** change of each order, by its position in the log: 701 is dropped.", TABLE, batch={701: "dropped"}, lit=["c702", "c703"])
show(
    "Now each order has one change. The merge **deletes** 5104 and marks 5105 as **shipped**.",
    {"5104": "deleted", "5105": "shipped"}, batch={701: "dropped"}, on=True, lit=["c702", "c703", "o5104", "o5105"], moves=[go("merge", tag="2 changes")],
)

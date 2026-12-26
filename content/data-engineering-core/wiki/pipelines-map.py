"""One night of a pipeline: extract, load, transform, and a chart at breakfast."""

from visuals import at, go, scene, step

s = scene(wide=(680, 262), narrow=(340, 474))
s.part("clock", "clock", at(60, 40, 0.9, beside=True, badge=(140, 0)), at(60, 40, 0.9, beside=True, badge=(140, 0)), name="Scheduler")
s.part("shop", "database", at(60, 160), at(60, 142), name="Shop")
s.part("files", "file", at(200, 160, value=(0, 76)), at(180, 142, value=(86, 0)), name="Files")
s.part("raw", "table", at(340, 160, value=(0, 76)), at(180, 272, value=(98, 0)), name="Raw table")
s.part("clean", "table", at(480, 160, value=(0, 76)), at(180, 396, value=(0, 64)), name="Clean table")
s.part("chart", "browser", at(620, 160, badge=(0, -46)), at(60, 396, badge=(0, -46)), name="Dashboard")
s.wire("start", "clock", "shop", points=[(60, 72), (60, 122)], narrow={"points": [(60, 72), (60, 104)]})
s.wire("extract", "shop", "files", narrow={})
s.wire("load", "files", "raw", narrow={"points": [(180, 200), (180, 242)]})
s.wire("transform", "raw", "clean", narrow={"points": [(180, 326), (180, 366)]})
s.wire("read", "clean", "chart", narrow={"points": [(142, 396), (100, 396)]})
EMPTY = {"files": "none yet", "raw": "one day behind", "clean": "one day behind"}

step("02:00. A **scheduler** starts the run, as it does every night.", s.draw(now="start", badges={"clock": "02:00"}, values=EMPTY))
step(
    "**Extract**: read the orders that changed, and write them to files.",
    s.draw(now="extract", badges={"clock": "02:00"}, values=EMPTY | {"files": "changed orders"}, moves=[go("extract", tag="orders")]),
)
step(
    "**Load**: put the files into the warehouse, as they are.",
    s.draw(now="load", badges={"clock": "02:05"}, values=EMPTY | {"files": "changed orders", "raw": "up to date"}, moves=[go("load", tag="orders")]),
)
step(
    "**Transform**: clean and join them into tables made for questions.",
    s.draw(now="transform", badges={"clock": "02:10"}, values={"files": "changed orders", "raw": "up to date", "clean": "up to date"}, moves=[go("transform")]),
)
step(
    "At breakfast the dashboard has yesterday's orders. Tonight it runs **again**.",
    s.draw(now="read", badges={"clock": "08:00", "chart": ("up to date", "done")}, values={"files": "changed orders", "raw": "up to date", "clean": "up to date"}, moves=[go("read")]),
)

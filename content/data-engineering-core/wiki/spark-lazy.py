"""Four lines of a program: three are only noted, and the fourth makes Spark plan and run."""

from visuals import at, go, scene, step

GB, COLUMNS, USED = 16, 20, ("country", "product", "quantity")
assert GB * len(USED) / COLUMNS == 2.4

s = scene(wide=(680, 240), narrow=(340, 366))
LINES = [("read", "sales"), ("where", "country = DE"), ("sum by product", "quantity"), ("collect()", "the answer")]
for i, (name, _) in enumerate(LINES):
    s.part(f"l{i}", "block", at(86 + i * 169, 44, size=(152, 60), badge=(0, 46)), at(86 + i % 2 * 168, 40 + i // 2 * 104, size=(158, 60), badge=(0, 46)), name=name)
s.part("driver", "server", at(170, 176, beside=True, badge=(122, 30)), at(76, 282, badge=(0, -50)), name="Spark", note="on 10 machines")
s.part("disk", "database", at(480, 176, beside=True, badge=(112, 30)), at(262, 282, badge=(0, -50)), name="Sales", note="16 GB, 20 columns")
s.wire("read", "disk", "driver", points=[(442, 170), (320, 170)], narrow={"points": [(222, 278), (116, 278)]})
values = {f"l{i}": value for i, (_, value) in enumerate(LINES)}
NOTED = {f"l{i}": "noted" for i in range(3)}
FIRST = ["l0", "l1", "l2"]

step("A program of four lines adds up what Quillby sold in Germany. Which line starts the **work**?", s.draw(values=values, hidden="read", badges={"disk": "0 GB read"}))
step(
    "The first three are **transformations**. Spark only notes them, and reads no sales.",
    s.draw(values=values, hidden="read", open=FIRST, badges=NOTED | {"disk": "0 GB read"}),
)
step(
    "`collect()` asks for the answer. It is an **action**, and only now does Spark need rows.",
    s.draw(values=values, hidden="read", open=FIRST, now="l3", filled={"l3": 1}, badges=NOTED | {"l3": "action", "disk": "0 GB read"}),
)
step(
    "It looks at **all the lines at once**: only Germany, and only 3 of the 20 columns.",
    s.draw(values=values, hidden="read", open=FIRST, now="driver", badges=NOTED | {"driver": "DE, 3 columns", "disk": "0 GB read"}),
)
step(
    "The job runs, and reads **2.4 GB in place of 16**. Line by line, it could not have known.",
    s.draw(values=values, now="read", done=["l3"], badges=NOTED | {"l3": ("answered", "done"), "driver": "DE, 3 columns", "disk": ("2.4 GB read", "done")}, moves=[go("read", tag="3 columns", ms=1800)]),
)

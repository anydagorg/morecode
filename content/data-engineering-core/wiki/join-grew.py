"""A table with a broadcast hint grows, until the driver can't hold it."""

from visuals import at, go, scene, step

MACHINES, DRIVER = 10, 4e9  # bytes of memory for the driver, assumed
ROW = 100  # assumed bytes a row of `segments`
SIZES = [(20_000, 2e6, "2 MB"), (2_000_000, 200e6, "200 MB"), (2_000_000 * 30, 6e9, "6 GB")]
for rows, size, _ in SIZES:
    assert rows * ROW == size
assert SIZES[2][0] == 60_000_000 and SIZES[2][1] > DRIVER and MACHINES * SIZES[1][1] == 2e9

s = scene(wide=(680, 290), narrow=(340, 476))
s.part("table", "block", at(104, 44, size=(150, 62)), at(170, 36, size=(200, 56)), name="segments")
s.part("driver", "server", at(104, 170, value=(0, 92), badge=(-56, -30)), at(170, 112, value=(92, 0), badge=(-78, 0)), name="Driver", note="4 GB memory")
Y, SLIM = [36, 98, 160, 222], [224, 294, 364, 434]
NAMES = ["machine 1", "machine 2", "machine 3", "7 more"]
for i, name in enumerate(NAMES):
    s.part(f"m{i}", "block", at(514, Y[i], size=(250, 56)), at(206, SLIM[i], size=(240, 62)), name=name)
    s.wire(
        f"w{i}", "driver", f"m{i}",
        points=[(138, 148 + i * 14), (260 + abs(1.5 - i) * 22, 148 + i * 14), (260 + abs(1.5 - i) * 22, Y[i]), (381, Y[i])],
        narrow={"points": [(134, 102 + i * 10), (54 - i * 12, 102 + i * 10), (54 - i * 12, SLIM[i]), (84, SLIM[i])]},
    )
s.wire("read", "table", "driver", points=[(104, 78), (104, 130)], narrow={"points": [(170, 66), (170, 74)]})
WIRES = {"read", *(f"w{i}" for i in range(4))}
ALL = [f"w{i}" for i in range(4)]


def show(say, table, driver, held, on=(), **drawn):
    values = {f"m{i}": text for i, text in enumerate(held)} | {"table": table, "driver": driver}
    step(say, s.draw(values=values, hidden=sorted(WIRES - set(on)), now=list(on), filled={f"m{i}": 1 for i, text in enumerate(held) if text != "no copy"}, **drawn))


copies = lambda what: [what] * 4
show("A query joins the clicks with `segments`, and says `BROADCAST(segments)`.", "2 MB, 20k rows", "2 MB", copies("2 MB"), ["read", *ALL], moves=[go("read"), *[go(w) for w in ALL]])
show("Quillby grows to 2 million customers: **200 MB**. The hint copies it anyway, 2 GB in all.", "200 MB, 2M rows", "200 MB", copies("200 MB"), ["read", *ALL], moves=[go("read", ms=1600), *[go(w, ms=1600) for w in ALL]])
show("Then `segments` keeps a row for each customer and day of a month: **60 million, 6 GB**.", "6 GB, 60M rows", "empty", copies("no copy"))
show("The driver has to hold all of it, in **4 GB** of memory. It can't: the job **fails**.", "6 GB, 60M rows", "out of memory", copies("no copy"), ["read"], bad="driver", badges={"driver": ("failed", "bad")}, moves=[go("read", tag="6 GB", ms=1600)])
show("Without the hint Spark would see 6 GB, and shuffle both tables instead.", "6 GB, 60M rows", "not needed", copies("no copy"), done=["table"])

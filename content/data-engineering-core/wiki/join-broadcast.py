"""A broadcast join: the small table goes to the driver, and a copy of it to every machine."""

from visuals import at, go, scene, step

PRODUCTS, ROW = 5_000, 200  # rows of `products`, and assumed bytes a row
MACHINES = 10
SIZE = PRODUCTS * ROW
assert SIZE == 1_000_000 and MACHINES * SIZE == 10_000_000

s = scene(wide=(680, 270), narrow=(340, 476))
s.part("table", "block", at(80, 44, size=(140, 62)), at(170, 36, size=(200, 62)), name="products")
s.part("driver", "server", at(80, 178, value=(0, 80)), at(170, 118, value=(92, 0)), name="Driver")
Y, SLIM = [36, 102, 168, 234], [210, 286, 362, 438]
NAMES = ["machine 1", "machine 2", "machine 3", "7 more"]
for i, name in enumerate(NAMES):
    s.part(f"m{i}", "block", at(514, Y[i], size=(250, 58)), at(206, SLIM[i], size=(240, 62)), name=name)
    s.wire(
        f"w{i}", "driver", f"m{i}",
        points=[(114, 152 + i * 14), (260 + abs(1.5 - i) * 22, 152 + i * 14), (260 + abs(1.5 - i) * 22, Y[i]), (381, Y[i])],
        narrow={"points": [(134, 102 + i * 10), (54 - i * 12, 102 + i * 10), (54 - i * 12, SLIM[i]), (84, SLIM[i])]},
    )
s.wire("read", "table", "driver", points=[(80, 78), (80, 138)], narrow={"points": [(170, 70), (170, 80)]})
WIRES = {"read", *(f"w{i}" for i in range(4))}
ALL = [f"w{i}" for i in range(4)]
CLICKS = ["clicks"] * 4
BOTH = ["clicks + copy"] * 4


def show(say, table, driver, held, on=(), **drawn):
    values = {f"m{i}": text for i, text in enumerate(held)} | {"table": table, "driver": driver}
    step(say, s.draw(values=values, hidden=sorted(WIRES - set(on)), now=list(on), filled={f"m{i}": 1 for i, text in enumerate(held) if text != "clicks"}, **drawn))


show("`products` is **1 MB**. Each machine reads its own share of the clicks.", "5,000 rows, 1 MB", "empty", CLICKS)
show("Spark first gathers the **whole** small table at the driver.", "5,000 rows, 1 MB", "1 MB", CLICKS, ["read"], moves=[go("read", tag="1 MB", ms=1400)])
show("**Every machine gets a copy**, in pieces from the driver and each other: 10 MB.", "5,000 rows, 1 MB", "1 MB", BOTH, ALL, moves=[go(w, tag="1 MB", ms=1600) for w in ALL])
show(
    "Each task looks up the products of its clicks in memory. **No click moves.**",
    "5,000 rows, 1 MB", "1 MB", BOTH, done=["m0", "m1", "m2", "m3"],
)

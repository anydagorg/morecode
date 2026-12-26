"""Two of Monday's orders as loaded, cleaned, and added up to their revenue, which leaves delivery out."""

from visuals import at, go, scene, step

RAW = [("5201", 20, 6, "DE"), ("5201", 20, 6, "DE"), ("5202", 39, 6, "de")]

clean = {}
for order, goods, delivery, country in RAW:
    clean[order] = (goods, delivery, country.upper())
assert list(clean) == ["5201", "5202"]
revenue = sum(goods for goods, _, _ in clean.values())
assert revenue == 59


def said(goods, delivery, country):
    return f"€{goods}+€{delivery} {country}"


s = scene(wide=(680, 290), narrow=(340, 312))
ROW = {"raw": (40, 58), "clean": (140, 162), "day": (240, 266)}
s.part("head_raw", "none", (70, ROW["raw"][0]), (60, 14), name="raw")
s.part("head_clean", "none", (70, ROW["clean"][0]), (60, 118), name="cleaned")
s.part("head_day", "none", (70, ROW["day"][0]), (60, 222), name="daily_revenue")


def block(part, name, wide, narrow, row):
    s.part(part, "block", at(wide, ROW[row][0], size=(150, 52)), at(narrow, ROW[row][1], size=(106, 52)), name=name)


for n, ((order, *_), wide, narrow) in enumerate(zip(RAW, (220, 390, 560), (58, 170, 282))):
    block(f"r{n}", f"order {order}", wide, narrow, "raw")
for order, wide, narrow in zip(clean, (305, 475), (100, 240)):
    block(f"c{order}", f"order {order}", wide, narrow, "clean")
block("day", "two orders", 390, 170, "day")
s.wire("clean", "r1", "c5201", points=[(390, 74), (390, 106)], narrow={"points": [(170, 92), (170, 128)]})
s.wire("add", "c5202", "day", points=[(390, 174), (390, 206)], narrow={"points": [(170, 196), (170, 232)]})


def show(say, cleaned=False, added=False, lit=(), **drawn):
    values = {f"r{n}": said(*row[1:]) for n, row in enumerate(RAW)}
    values |= {f"c{order}": said(*row) if cleaned else "not built" for order, row in clean.items()}
    values["day"] = f"€{revenue}" if added else "not built"
    hidden = [wire for wire, there in (("clean", cleaned), ("add", added)) if not there]
    step(say, s.draw(values=values, filled={part: 1 for part in lit}, hidden=hidden, **drawn))


show("Two of Monday's orders as loaded, goods + delivery: 5201 **twice**, `de` in small letters in 5202.", lit=["r0", "r1", "r2"])
show("**Clean**: keep one row for each order, and write every country the same way.", cleaned=True, lit=["c5201", "c5202"], moves=[go("clean", tag="2 orders")])
show(
    "**Model**: add up the two orders. Delivery doesn't count at Quillby, so €20 + €39 = **€59**.",
    cleaned=True, added=True, lit=["day"], moves=[go("add", tag="€59")],
)
show(
    "The raw rows stay as they came. When a rule turns out wrong, change it and **build again** from them.",
    cleaned=True, added=True, lit=["r0", "r1", "r2"],
)

"""One batch job: ten machines read a year of clicks, swap rows, and write a small table."""

from visuals import at, go, scene, step

BYTES, MACHINES, READS, PRODUCTS = 1.6e12, 10, 1e9, 5_000  # a year of clicks, and bytes a second for one machine
assert BYTES / READS == 1_600 and round(1_600 / 60) == 27
assert PRODUCTS / MACHINES == 500 and BYTES / MACHINES / READS == 160 and BYTES / MACHINES == 160e9

s = scene(wide=(680, 290), narrow=(340, 450))
s.part("clicks", "file", (56, 140), at(170, 40, beside=True), name="Clicks", note="a year, 1.6 TB")
s.part("table", "table", at(526, 140, badge=(0, -48)), at(170, 332, badge=(96, 0)), name="Result")
Y, X = [48, 144, 240], [56, 170, 284]
for i, name in enumerate(("machine 1", "machine 2", "8 more")):
    s.part(f"m{i}", "block", at(290, Y[i], size=(170, 58)), at(X[i], 178, size=(108, 58)), name=name)
    s.wire(
        f"read{i}", "clicks", f"m{i}",
        points=[(92, 140 + i * 4), (146, 140 + i * 4), (146, Y[i]), (198, Y[i])] if i != 1 else [(92, 144), (198, 144)],
        narrow={"points": [(170, 80), (170, 142)] if i == 1 else [(150 + i * 20, 80), (150 + i * 20, 112), (X[i], 112), (X[i], 142)]},
    )
    s.wire(
        f"put{i}", f"m{i}", "table",
        points=[(382, 144), (486, 144)] if i == 1 else [(382, Y[i]), (436, Y[i]), (436, 132 + i * 12), (486, 132 + i * 12)],
        narrow={"points": [(170, 214), (170, 296)] if i == 1 else [(X[i], 214), (X[i], 262), (150 + i * 20, 262), (150 + i * 20, 296)]},
    )
for i in range(2):  # the rows go both ways
    y, x = Y[i] + 34, X[i]
    s.wire(f"down{i}", f"m{i}", f"m{i + 1}", points=[(270, y), (270, y + 28)], narrow={"points": [(x + 12, 214), (x + 12, 246), (x + 102, 246), (x + 102, 214)]})
    s.wire(f"up{i}", f"m{i + 1}", f"m{i}", points=[(310, y + 28), (310, y)], narrow={"points": [(x + 86, 214), (x + 86, 230), (x + 28, 230), (x + 28, 214)]})
s.part("report", "browser", at(630, 140, 0.9), at(286, 400, 0.9), name="Report")
s.wire("show", "table", "report", points=[(562, 144), (592, 144)], narrow={"points": [(206, 346), (286, 346), (286, 364)]})
WIRES = {"read0", "read1", "read2", "down0", "down1", "up0", "up1", "put0", "put1", "put2", "show"}
READ, SWAP, PUT = ["read0", "read1", "read2"], ["down0", "down1", "up0", "up1"], ["put0", "put1", "put2"]


def show(say, values, on=(), badges={"table": "empty"}, **drawn):
    values = dict(zip(("m0", "m1", "m2"), values))
    step(say, s.draw(values=values, filled={} if values["m0"] == "ready" else {m: 1 for m in values}, now=list(on), badges=badges, hidden=sorted(WIRES - set(on)), **drawn))


show("How often was each product opened in a year? One machine needs **27 minutes** just to read it.", ["ready"] * 3)
show(
    "**Ten machines** read a tenth each, at the same time. That takes under 3 minutes.",
    ["160 GB", "160 GB", "8 × 160 GB"], READ, moves=[go(wire, ms=1600) for wire in READ],
)
show("Each has clicks on every product. They **swap rows**, and each ends up with about 500 products.", ["about 500"] * 2 + ["8 × about 500"], SWAP, moves=[go(wire, ms=1600) for wire in SWAP])
show("The answer is small: a row for each of the **5,000 products**, for a report to show.", ["done"] * 3, [*PUT, "show"], badges={"table": ("5,000 rows", "done")}, moves=[go(wire) for wire in PUT])

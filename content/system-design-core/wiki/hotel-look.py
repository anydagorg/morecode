"""Ines asks for three nights: a row for each night, the smallest count, and the sum of the prices."""

from visuals import at, go, scene, step

NIGHTS = {"Thu 4": (5, 110), "Fri 5": (1, 140), "Sat 6": (3, 140)}
rooms = min(left for left, _ in NIGHTS.values())
price = sum(price for _, price in NIGHTS.values())
assert (rooms, price) == (1, 390)

s = scene(wide=(680, 262), narrow=(340, 312))
s.part("ines", "browser", at(66, 126, value=(0, 72)), at(62, 60, value=(0, 72)), name="Ines")
s.part("api", "server", at(300, 126, badge=(0, -54)), at(170, 60, badge=(78, 0)), name="Server")
for i, night in enumerate(NIGHTS):
    s.part(f"n{i}", "block", at(570, 40 + i * 88, size=(150, 60)), at(57 + i * 113, 262, size=(105, 60)), name=night)
s.wire("ask", "ines", "api", narrow={})
for i in range(3):
    y, x, small, start = 40 + i * 88, 57 + i * 113, 122 + (i - 1) * 12, 158 + i * 12
    way = [(334, 128), (487, 128)] if i == 1 else [(334, small + 6), (410, small + 6), (410, y), (487, y)]
    s.wire(f"r{i}", "api", f"n{i}", points=way, narrow={"points": [(170, 120), (170, 224)] if i == 1 else [(start, 120), (start, 172), (x, 172), (x, 224)]})

reads = ["r0", "r1", "r2"]
counts = {f"n{i}": f"{left} left, €{cost}" for i, (left, cost) in enumerate(NIGHTS.values())}
step(
    "Ines asks for a garden double from the 4th to the 7th. That is **three nights**.",
    s.draw(now="ask", values=counts, moves=[go("ask", tag="4 to 7 March", ms=1600)]),
)
step(
    "The server reads **one row for each night**. The day she leaves has none.",
    s.draw(now=reads, back=reads, values=counts, moves=[go(f"-r{i}", ms=1600) for i in range(3)]),
)
step(
    "The **smallest count decides**. Friday has 1, so the whole stay has 1.",
    s.draw(now="n1", filled={"n1": 1}, values=counts, badges={"api": ("1 room", "done")}),
)
step(
    f"The prices add up to €{price}. **Counts take the smallest, prices the sum.**",
    s.draw(now="ask", back="ask", filled={"n1": 1}, values=counts | {"ines": (f"1 left, €{price}", "now")}, moves=[go("-ask", tag=f"€{price}")]),
)

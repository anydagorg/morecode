"""A full copy every night, while the table grows. A block is the orders of 200 days."""

from visuals import at, go, scene, step

A_DAY, ROW, BLOCK, BLOCKS = 40_000, 250, 200, 5
million, gb = A_DAY * BLOCK // 1_000_000, A_DAY * BLOCK * ROW / 1e9
assert (million, gb) == (8, 2)
assert A_DAY * 3 * ROW == 30e6

s = scene(wide=(680, 232), narrow=(340, 366))
for i in range(BLOCKS):
    y = 44 + i * 62
    s.part(
        f"b{i}", "block", at(68 + i * 136, 34, size=(126, 56), badge=(0, 42)), at(82, y, size=(150, 54), badge=(0, 0)),
        name=f"days {i * BLOCK + 1}–{(i + 1) * BLOCK:,}",
    )
s.part("copy", "block", at(340, 188, size=(670, 56), badge=(-68, -44)), at(278, 168, size=(116, 302), badge=(-14, 174)), name="Warehouse")
for i in range(BLOCKS):
    y = 44 + i * 62
    s.wire(f"w{i}", f"b{i}", "copy", points=[(68 + i * 136, 66), (68 + i * 136, 156)], narrow={"points": [(161, y), (216, y)]})


def night(n, say, **drawn):
    full = n // BLOCK
    wires = [f"w{i}" for i in range(full)]
    step(
        say,
        s.draw(
            now=wires, hidden=[f"w{i}" for i in range(full, BLOCKS)], filled={f"b{i}": 1 for i in range(full)},
            values={f"b{i}": f"{million}M orders" if i < full else "still to come" for i in range(BLOCKS)} | {"copy": f"{full * million}M orders"},
            badges={"copy": f"{full * gb:g} GB read"}, moves=[go(wire, ms=1400) for wire in wires],
        ),
    )


night(200, "After 200 days, a full copy reads 8 million orders: **2 GB** a night.")
night(600, "After 600 days it reads **6 GB**, and most of it is the same as last night.")
night(1_000, "After 1,000 days it is **10 GB** every night, out of the shop's own database.")
last = [f"b{i}" for i in range(BLOCKS)]
step(
    "Only 120,000 orders changed that day, all of them recent: **30 MB** of the 10 GB.",
    s.draw(
        hidden=[f"w{i}" for i in range(BLOCKS)], now=last[-1], filled={last[-1]: 1},
        values={id: f"{million}M orders" for id in last} | {"copy": "40M orders"}, badges={"copy": ("30 MB was new", "done")},
    ),
)

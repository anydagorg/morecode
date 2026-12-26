"""A report over every sale runs on the shop's database while customers check out. The times are
assumptions."""

from visuals import at, go, scene, step

SALES, COLUMNS, VALUE, DISK = 100_000_000, 20, 8, 1_000_000_000  # bytes a second
GB = SALES * COLUMNS * VALUE / 1e9
assert (GB, GB * 1e9 / DISK) == (16, 16)

s = scene(wide=(680, 276), narrow=(340, 406))
s.part("buyers", "phone", at(70, 74, value=(0, 74), badge=(36, -34)), at(62, 46, value=(0, 72), badge=(34, -34)), name="Customers")
s.part("boss", "person", at(70, 214, badge=(34, -34)), at(280, 46, badge=(-34, -34)), name="Finance")
s.part("db", "database", at(350, 132, 1.3, badge=(0, -62), value=(0, 82)), at(170, 196, 1.3, badge=(80, -36), value=(0, 82)), name="Shop's database")
s.part("disk", "block", at(580, 132, size=(160, 76), badge=(0, -60)), at(170, 364, size=(230, 68), badge=(84, -46)), name="Disk")
s.wire("pay", "buyers", "db", points=[(112, 74), (210, 74), (210, 118), (308, 118)], narrow={"points": [(62, 144), (62, 182), (126, 182)]})
s.wire("ask", "boss", "db", points=[(112, 214), (210, 214), (210, 150), (308, 150)], narrow={"points": [(280, 108), (280, 182), (214, 182)]})
s.wire("read", "db", "disk", points=[(392, 132), (492, 132)], narrow={"points": [(170, 290), (170, 322)]})


def show(say, ms, disk, on=(), **drawn):
    step(say, s.draw(values={"buyers": ms, "disk": disk}, hidden=[w for w in ("pay", "ask", "read") if w not in on], **drawn))


show("A customer pays. The database reads and writes a few rows, in **50\u00a0ms**.", "50 ms", "a few rows", ["pay", "read"], now=["pay", "read"], moves=[go("pay", tag="pay")])
show(
    "Last day of the month: finance asks for **revenue by country, month by month**, since the start.",
    "50 ms", "idle", ["pay", "ask"], now="ask", badges={"boss": "report"}, moves=[go("ask", tag="report")],
)
show(
    "It needs every sale, so the database **reads all 16 GB**: 16 seconds at 1 GB a second.",
    "50 ms", "16 GB to read", ["ask", "read"], now=["read", "disk"], filled={"disk": 1}, badges={"disk": "busy"}, moves=[go("read", tag="all", ms=1600)],
)
show(
    "Customers pay during those seconds. Their rows **wait for the same disk**: 900\u00a0ms.",
    "900 ms", "busy 16 s", ["pay", "ask", "read"], bad=["pay", "buyers"], filled={"disk": 1}, badges={"buyers": ("slow", "bad")}, moves=[go("pay", tag="pay", ms=2400)],
)
show("The report ends and checkouts are **quick again**, until someone asks another question.", "50 ms", "a few rows", ["pay", "read"], now=["pay", "read"], moves=[go("pay", tag="pay")])

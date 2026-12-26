"""The whole design: movements every hour, a snapshot every night, and old evenings folded into ranges."""

from visuals import at, column, scene, still

MOVES, ROWS = 500_000, 2_015_000
assert MOVES * 1_000 == 500_000_000 and round(ROWS * 100 / 1e6) == 202

s = scene(wide=(690, 320), narrow=(340, 462))
s.part("system", "database", at(54, 48), at(170, 42), name="Stock system")
s.part("count", "person", at(54, 210), at(54, 42), name="Shelf counts")
s.part("pipe", "server", at(206, 48), at(286, 42), name="Hourly load")
for i, (id, name) in enumerate([("moves", "stock_moves"), ("evenings", "stock_evenings"), ("ranges", "stock_ranges")]):
    s.part(id, "block", at(410, 48 + i * 112, size=(200, 64)), at(112, 176 + i * 112, size=(200, 64)), name=name)
s.part("report", "browser", at(628, 160), at(292, 288), name="Reports")
s.wire("read", "system", "pipe")
s.wire("found", "count", "system", points=[(54, 172), (54, 112)], narrow={"points": [(79, 42), (132, 42)]})
s.wire("load", "pipe", "moves", narrow={"points": [(286, 100), (286, 118), (112, 118), (112, 136)]})
s.wire("night", "moves", "evenings", label="every night", points=[(410, 88), (410, 120)], narrow={"points": [(112, 216), (112, 248)]})
s.wire("fold", "evenings", "ranges", label="after 100 days", points=[(410, 200), (410, 232)], narrow={"points": [(112, 328), (112, 360)]})
s.wire("why", "moves", "report", points=[(518, 48), (628, 48), (628, 126)], narrow={"points": [(220, 176), (292, 176), (292, 254)]})
s.wire("now", "evenings", "report", narrow={"points": [(220, 288), (250, 288)]})
s.wire("past", "ranges", "report", points=[(518, 272), (628, 272), (628, 218)], narrow={"points": [(220, 400), (292, 400), (292, 346)]})
still(
    "Movements are the truth. The evenings are made from them every night, and old evenings are folded into ranges.",
    column(
        s.draw(
            now=["read", "load", "night", "fold"], filled={"moves": 1},
            values={"moves": "500M rows", "evenings": "last 100 days", "ranges": "900 days before"},
        )
    ),
)

"""The five stages at Quillby, and who owns each."""

from visuals import at, column, scene, still

s = scene(wide=(712, 214), narrow=(340, 354))
STAGES = [
    ("src", "Sources", "shop, courier"),
    ("in", "Ingestion", "copy at 02:00"),
    ("keep", "Storage", "warehouse"),
    ("make", "Transformation", "clean, join"),
    ("serve", "Serving", "tables, charts"),
]
for i, (id, name, value) in enumerate(STAGES):
    s.part(id, "block", at(66 + i * 145, 40, size=(126, 62)), at(82, 36 + i * 70, size=(150, 58)), name=name)
    if i:
        s.wire(
            f"w{i}", STAGES[i - 1][0], id, points=[(66 + i * 145 - 80, 40), (66 + i * 145 - 65, 40)],
            narrow={"points": [(82, 36 + i * 70 - 39), (82, 36 + i * 70 - 31)]},
        )
s.part("apps", "block", at(66, 156, size=(126, 62)), at(258, 36, size=(150, 58)), name="App team")
s.part("de", "block", at(356, 156, size=(416, 62)), at(258, 176, size=(150, 198)), name="Data engineers")
s.part("readers", "block", at(646, 156, size=(126, 62)), at(258, 316, size=(150, 58)), name="Analysts")
OWNS = [("apps", ["src"]), ("de", ["in", "keep", "make"]), ("readers", ["serve"])]
for owner, stages in OWNS:
    for stage in stages:
        x = 66 + [id for id, *_ in STAGES].index(stage) * 145
        y = 36 + [id for id, *_ in STAGES].index(stage) * 70
        s.wire(f"own{stage}", owner, stage, plain=True, points=[(x, 122), (x, 74)], narrow={"points": [(180, y), (160, y)]})
assert [stage for _, stages in OWNS for stage in stages] == [id for id, *_ in STAGES]

still(
    "Five stages, left to right or top to bottom. At Quillby the app team owns the sources, the data engineers the middle three, and analysts work from what is served.",
    column(
        s.draw(
            filled={"de": 1},
            values={id: value for id, _, value in STAGES} | {"apps": "makes data", "de": "move and keep it", "readers": "use it"},
        )
    ),
)

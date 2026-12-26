"""A warehouse, a lake and a lakehouse: what each keeps, when a schema holds, and who bills you."""

from visuals import at, column, scene, still

STORES = [
    ("wh", "database", "Warehouse", "tables", "on write", "one service"),
    ("lake", "file", "Lake", "any file", "on read", "store + engines"),
    ("house", "table", "Lakehouse", "files + a log", "on write", "store + engines"),
]

s = scene(wide=(680, 264), narrow=(340, 438))
for i, (id, icon, name, kept, schema, pay) in enumerate(STORES):
    x, y = 112 + i * 228, i * 150
    s.part(id, icon, at(x, 40), at(58, y + 48, 0.85), name=name, note=kept)
    s.part(f"{id}s", "block", at(x, 154, size=(204, 56)), at(232, y + 34, size=(200, 56)), name="schema")
    s.part(f"{id}p", "block", at(x, 224, size=(204, 56)), at(232, y + 100, size=(200, 56)), name="billed by")

still(
    "A warehouse keeps tables, a lake any file, a lakehouse files with a log that makes them tables.",
    column(
        s.draw(
            values={f"{id}s": schema for id, _, _, _, schema, _ in STORES} | {f"{id}p": pay for id, *_, pay in STORES},
        )
    ),
)

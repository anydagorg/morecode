"""The five database models: what each one holds, and what it is for."""

from visuals import at, column, scene, still

MODELS = [
    ("Relational", "the default", "rows + joins", "table"),
    ("Document", "varying shapes", "nested JSON", "file"),
    ("Key-value", "exact lookups", "key → value", "key"),
    ("Wide-column", "many writes", "user + time", "clock"),
    ("Graph", "following links", "nodes + edges", "person"),
]
s = scene(wide=(690, 180), narrow=(340, 440))
for i, (name, note, _, icon) in enumerate(MODELS):
    s.part(
        f"m{i}", icon,
        at(69 + i * 138, 64, value=(0, 92), badge=(0, -48)),
        at(48, 46 + i * 86, 0.86, beside=True, value=(230, 12 if i in (0, 4) else 0), badge=(230, -16)),
        name=name, note=note,
    )
still(
    "What each database model holds, and what it is for.",
    column(
        s.draw(
            now="m0",
            values={f"m{i}": holds for i, (_, _, holds, _) in enumerate(MODELS)},
            badges={"m0": ("pick first", "done"), "m4": ("avoid", "bad")},
        )
    ),
)

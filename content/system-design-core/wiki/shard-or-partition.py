"""The same three pieces of a table: in one machine, and each in a machine of its own."""

from visuals import at, column, scene, still

PIECES = ["1–1M", "1M–2M", "2M–3M"]
X = [56, 160, 264]


def pieces(title, note, machines):
    s = scene(wide=(320, 316))
    s.part("app", "server", at(160, 36, 0.86, beside=True), name="Server")
    if len(machines) == 1:
        s.part("m0", "database", at(160, 142, beside=True), name=machines[0])
        s.wire("w0", "app", "m0", points=[(160, 72), (160, 103)])
    else:
        for i, name in enumerate(machines):
            s.part(f"m{i}", "database", at(X[i], 142), name=name)
            s.wire(f"w{i}", "app", f"m{i}", points=[(160 + (i - 1) * 14, 72), (X[i], 103)])
    for i, name in enumerate(PIECES):
        s.part(f"t{i}", "table", at(X[i], 252, 0.9), name=name)
        of = i if len(machines) > 1 else 0
        start = (X[i], 204) if len(machines) > 1 else (160 + (i - 1) * 14, 181)
        s.wire(f"p{i}", f"m{of}", f"t{i}", plain=True, points=[start, (X[i], 224)])
    return column(s.draw(now=[f"m{i}" for i in range(len(machines))]), title=title, note=note)


still(
    "The same users table in three pieces, by user ID.",
    pieces("Partitioning", "Fewer rows to scan, but one machine still does all the work.", ["One machine"]),
    pieces("Sharding", "Each shard has its own CPU, memory, storage and connections.", ["Shard 1", "Shard 2", "Shard 3"]),
)

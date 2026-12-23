"""What each choice makes you pick: how data is copied, and which databases fit."""

from visuals import at, column, scene, still


def choice(title, note, tools, later):
    s = scene(wide=(300, 262))
    s.part("app", "server", at(32, 84, 0.8), name="Server")
    if later:
        s.part("db", "database", at(150, 84, 0.8), name="Primary")
        s.part("r1", "database", at(270, 34, 0.7), name="Copy")
        s.part("r2", "database", at(270, 126, 0.7), name="Copy")
        s.wire("w", "app", "db", label="write", label_at=(71, 72))
        s.wire("l1", "db", "r1", shift=-8, bend=212, label="later", label_at=(198, 20))
        s.wire("l2", "db", "r2", shift=8, bend=212)
        marks = {"now": "w", "open": ["l1", "l2"]}
    else:
        s.part("r1", "database", at(270, 34, 0.7), name="Node 1")
        s.part("r2", "database", at(270, 126, 0.7), name="Node 2")
        s.wire("w1", "app", "r1", shift=-8, bend=86, label="both", label_at=(140, 26))
        s.wire("w2", "app", "r2", shift=8, bend=86, label="or neither", label_at=(120, 146))
        marks = {"now": ["w1", "w2"]}
    for i, (name, x, more) in enumerate(tools):
        s.part(f"t{i}", "database", at(x, 206, 0.5), name=name, note=more)
    return column(s.draw(**marks), title=title, note=note)


still(
    "The choice decides how a write is copied, and which databases fit.",
    choice(
        "Consistency",
        "Two-phase commit, or a single database. Writes take longer.",
        [
            ("PostgreSQL", 42, None),
            ("MySQL", 118, None),
            ("Spanner", 186, "Google"),
            ("DynamoDB", 262, "strong"),
        ],
        later=False,
    ),
    choice(
        "Availability",
        "Replicas or change data capture. Reads may be a little old.",
        [("Cassandra", 48, None), ("Redis", 142, "clusters"), ("DynamoDB", 240, "several zones")],
        later=True,
    ),
)

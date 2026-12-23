"""What to put on the board about the data, in order."""

from visuals import at, column, scene, still

BOARD = [
    ("Model", "PostgreSQL", "database"),
    ("Entities", "users, posts", "table"),
    ("Keys", "id, user_id", "key"),
    ("Indexes", "user_id + time", "clock"),
    ("Copies", "like count", "file"),
    ("Shards", "if it must", "server"),
]
s = scene(wide=(690, 126), narrow=(340, 366))
for i, (name, note, icon) in enumerate(BOARD):
    s.part(
        f"b{i}", icon,
        at(60 + i * 114, 40, 0.82), at(88 + i % 2 * 164, 40 + i // 2 * 126, 0.82),
        name=name, note=note, number=i + 1,
    )
for i in range(1, len(BOARD)):
    s.wire(f"w{i}", f"b{i - 1}", f"b{i}", plain=True, narrow=False)
still("What to put on the board, in order. Shards come last, and only if the volume needs them.", column(s.draw()))

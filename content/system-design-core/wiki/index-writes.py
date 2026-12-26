"""One insert into a table with three indexes: four writes."""

from visuals import at, go, scene, step

ana = {"id": "351", "email": "ana@mail.com", "age": "29"}
s = scene(wide=(680, 262), narrow=(340, 436))
s.part("app", "server", (56, 131), at(60, 38, 0.86, beside=True), name="Server")
s.part("users", "table", at(262, 131, 1.3, badge=(0, -56)), at(60, 180, 1.1, badge=(0, -44)), name="users", note="the table")
INDEXES = [("id", 40), ("email", 131), ("age", 222)]
for i, (column, y) in enumerate(INDEXES):
    s.part(
        column, "block", at(560, y, size=(170, 56)), at(248, 176 + i * 100, size=(156, 56)), name=f"index on {column}"
    )
s.wire("insert", "app", "users", narrow={"points": [(60, 74), (60, 112)]})
for i, (column, y) in enumerate(INDEXES):
    s.wire(
        f"to_{column}", "users", column, points=[(312, 131 + (i - 1) * 14), (400, 131 + (i - 1) * 14), (400, y), (467, y)],
        narrow={"points": [(103, 172 + i * 10), (146 - i * 12, 172 + i * 10), (146 - i * 12, 172 + i * 100), (162, 172 + i * 100)]},
    )
step(
    "The table `users` has three indexes: on `id`, on `email` and on `age`.",
    s.draw(),
)
step(
    "**Ana signs up.** Her row goes into the table: 1 write.",
    s.draw(now=["insert", "users"], badges={"users": "1 write"}, moves=[go("insert", tag="INSERT Ana")]),
)
held, n = {}, 1
for column, say in [
    ("id", "The index on `id` needs her too: 2 writes."),
    ("email", "So does the index on `email`: 3 writes."),
    ("age", "And the index on `age`. One insert became **4 writes**."),
]:
    n += 1
    held[column] = ana[column]
    assert f"{n} writes" in say
    last = n == 1 + len(INDEXES)
    step(
        say,
        s.draw(
            now=[f"to_{column}", column],
            values=held,
            filled={column: 1},
            badges={"users": (f"{n} writes", "bad") if last else f"{n} writes"},
            moves=[go(f"to_{column}", tag=ana[column])],
        ),
    )

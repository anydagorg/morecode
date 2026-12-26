"""A read that misses the cache: a scene, stepped through without code."""

from visuals import at, go, scene, step

s = scene(wide=(680, 250), narrow=(340, 330))
s.part("app", "server", (120, 120), (170, 50), name="Server")
s.part("cache", "cache", at(520, 54), at(76, 230), name="Cache", note="1 ms")
s.part("db", "database", at(520, 180, value=(80, 0)), at(264, 230, value=(0, 70)), name="Database")
s.wire("ask", "app", "cache", shift=-10, narrow={"shift": -14, "bend": 146})
s.wire("read", "app", "db", shift=10, narrow={"shift": 14, "bend": 146})

step("The server needs a row, and nothing has asked for it before.", s.draw(values={"db": "row 7"}))
step(
    "It asks the cache first: a **miss**.",
    s.draw(
        bad="ask",
        badges={"cache": ("miss", "bad")},
        values={"db": "row 7"},
        moves=[go("ask", tag="row 7?")],
    ),
)
step(
    "So it reads the database, and leaves a copy in the cache.",
    s.draw(
        now=["read", "ask"],
        back="read",
        filled={"cache": 1},
        values={"db": "row 7"},
        moves=[go("-read", "ask", tag="row 7")],
    ),
)

"""Cache-aside: a miss that fills the cache, then a hit."""

from visuals import go, scene, step

s = scene(wide=(680, 268), narrow=(340, 326))
s.part("browser", "browser", (66, 128), (58, 58), name="Browser")
s.part("app", "server", (262, 128), (270, 58), name="Server")
s.part("cache", "cache", (560, 58), (70, 238), name="Cache · 1 ms")
s.part("db", "database", (560, 192), (270, 238), name="Database · 50 ms")
s.wire("ask", "browser", "app")
s.wire("cached", "app", "cache", shift=-10, bend=410, narrow={"shift": -14, "bend": 150})
s.wire("stored", "app", "db", shift=10, bend=410, narrow={"shift": (10, 10)})

step(
    "Someone opens a profile. The server needs **user 42**.",
    s.draw(now="ask", moves=[go("ask", tag="GET user 42")]),
)
step(
    "It asks the cache first. Not there: a **miss**.",
    s.draw(bad="cached", badges={"cache": ("miss", "bad")}, moves=[go("cached", tag="user 42?")]),
)
step(
    "So it reads the database, which takes about **50 ms**.",
    s.draw(now="stored", moves=[go("stored", tag="user 42", round=True, ms=2400)]),
)
step(
    "It leaves a **copy in the cache** on the way out.",
    s.draw(now="cached", filled={"cache": 1}, moves=[go("cached", tag="copy")]),
)
step(
    "The next person opens the same profile.",
    s.draw(now="ask", filled={"cache": 1}, moves=[go("ask", tag="GET user 42")]),
)
step(
    "A **hit**, in about 1 ms. The database never hears about it.",
    s.draw(
        now="cached",
        filled={"cache": 1},
        badges={"cache": ("hit", "done")},
        moves=[go("cached", tag="user 42", round=True, ms=1000)],
    ),
)

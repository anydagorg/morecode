"""A popular key expires, everyone misses at once, and one request rebuilds it."""

from visuals import at, go, scene, step

N = 6
s = scene(wide=(680, 226), narrow=(340, 330))
s.part("cache", "block", at(315, 113, size=(98, 210)), at(170, 146, size=(308, 68), badge=(0, 12)), name="Cache")
s.part(
    "db", "database", at(604, 113, badge=(0, -50)), at(170, 280, beside=True, badge=(100, -26)), name="Database"
)
for i in range(N):
    y, x = 24 + i * 35.6, 30 + i * 56
    s.part(f"p{i}", "person", at(48, y, 0.46), at(x, 30, 0.46))
    s.wire(f"in{i}", f"p{i}", "cache", points=[(74, y), (264, y)], narrow={"points": [(x, 52), (x, 110)]})
    end = 113 + (i - 2.5) * 9, 170 + (i - 2.5) * 9
    s.wire(
        f"miss{i}", f"p{i}", "db", through=["cache"],
        points=[(74, y), (430, y), (570, end[0])],
        narrow={"points": [(x, 52), (x, 206), (end[1], 241)]},
    )
s.wire("one", "cache", "db")
asks = [f"in{i}" for i in range(N)]
misses = [f"miss{i}" for i in range(N)]

step(
    "The homepage feed is cached for 60 seconds. Everyone reads the copy.",
    s.draw(now=asks, filled={"cache": 1}, values={"cache": "feed"}, hidden=misses, moves=[go(w) for w in asks]),
)
step("At 12:01:00 it **expires**.", s.draw(badges={"cache": ("expired", "bad")}, hidden=misses))
step(
    "Every request misses, and all of them hit the database **at once**.",
    s.draw(
        bad=[*misses, "db"],
        badges={"cache": ("expired", "bad"), "db": ("overload", "bad")},
        hidden=[*asks, "one"],
        moves=[go(w) for w in misses],
    ),
)
step(
    "The fix: **one** request rebuilds the copy while the others wait.",
    s.draw(
        now=["in2", "one"],
        open=[w for w in asks if w != "in2"],
        filled={"cache": 1},
        values={"cache": "feed"},
        hidden=misses,
        moves=[go("one", round=True, ms=1800)],
    ),
)

"""The three limits that justify sharding, and what to try before it."""

from visuals import at, column, scene, still

users, kb = 500_000_000, 5
assert users * kb * 1000 == 2.5e12  # bytes: 2.5 TB, which one Postgres holds
assert users * kb * 1000 * 1000 == 2.5e15  # 1000 times as much: 2.5 PB

s = scene(wide=(680, 236), narrow=(340, 446))
LIMITS = [
    ("storage", "database", "2.5 PB", "of data to store", 40),
    ("writes", "file", "50K", "writes a second", 278),
    ("reads", "person", "100M", "people reading a day", 488),
]
for i, (id, icon, name, note, x) in enumerate(LIMITS):
    s.part(id, icon, at(x, 42, beside=True), at(76, 40 + i * 74, 0.9, beside=True), name=name, note=note, big=True)
s.part("first", "none", at(74, 128), at(74, 254), name="Try these first")
TRY = [
    ("up", "server", "Scale up", (62, 180), (57, 300)),
    ("replicas", "database", "Read replicas", (200, 180), (170, 300)),
    ("cache", "cache", "Cache", (338, 180), (283, 300)),
    ("query", "table", "Query fixes", (476, 180), (96, 392)),
    ("shard", "database", "Then shard", (618, 180), (244, 392)),
]
for id, icon, name, wide, narrow in TRY:
    s.part(id, icon, at(*wide, 0.86), at(*narrow, 0.86), name=name)
s.wire("then", "query", "shard")
still(
    "Three numbers too big for one database, and what to try before you shard.",
    column(s.draw(now=["then", "shard"], filled={"cache": 2})),
)

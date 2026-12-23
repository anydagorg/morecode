"""100 events and their venues: 101 trips to the database, then 2."""

from visuals import at, go, scene, step

EVENTS, LANES = 100, 6
one_by_one, batched = 1 + EVENTS, 1 + 1
assert (one_by_one, batched) == (101, 2)

s = scene(wide=(680, 226), narrow=(340, 392))
s.part("api", "server", (70, 104), at(170, 44, beside=True), name="Server")
s.part("db", "database", at(590, 104, value=(0, 76)), at(170, 338, beside=True, value=(-90, 0)), name="Database")


def lane(id, i):
    """One of the lanes side by side: they fan out from the server and meet at the database."""
    o = (i - LANES / 2) * 8
    y, x = 104 + (i - LANES / 2) * 28, 170 + (i - LANES / 2) * 44
    s.wire(
        id, "api", "db",
        points=[(104, 104 + o), (170, y), (490, y), (556, 104 + o)],
        narrow={"points": [(170 + o, 84), (x, 134), (x, 248), (170 + o, 299)]},
    )


lane("events", 0)
venues = [f"venue{i}" for i in range(1, LANES + 1)]
for i, id in enumerate(venues, 1):
    lane(id, i)
rest, batch = venues[1:], venues[2]

step(
    "A query wants 100 events and their venues. First, the **100 events**.",
    s.draw(now="events", hidden=venues, values={"db": "1 trip"}, moves=[go("events", tag="100 events", round=True, ms=1800)]),
)
step(
    "Then the venue of event 1, in a query **of its own**.",
    s.draw(now=venues[0], hidden=rest, values={"db": "2 trips"}, moves=[go(venues[0], tag="venue of event 1", round=True, ms=1800)]),
)
step(
    "And so on, up to event 100: one query each, **101 trips** in all.",
    s.draw(bad=venues, values={"db": (f"{one_by_one} trips", "bad")}, moves=[go(w, round=True, ms=1800) for w in venues]),
)
step(
    "Now with **batching**. The 100 events still take one trip.",
    s.draw(now="events", hidden=venues, values={"db": "1 trip"}, moves=[go("events", tag="100 events", round=True, ms=1800)]),
)
step(
    "One query then brings the venues of all 100 events: **2 trips**.",
    s.draw(
        now=batch, hidden=[w for w in venues if w != batch], values={"db": (f"{batched} trips", "done")},
        moves=[go(batch, tag="all the venues", round=True, ms=1800)],
    ),
)

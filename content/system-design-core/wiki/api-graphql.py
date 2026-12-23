"""One screen filled with three REST requests, then with one GraphQL query."""

from visuals import at, go, scene, step

FIELDS = {"event": "name, date", "venue": "name", "tickets": "section, price"}
s = scene(wide=(680, 262), narrow=(340, 372))
for i, (id, x, w) in enumerate([("event", 58, 92), ("venue", 154, 76), ("tickets", 266, 124)]):
    s.part(id, "block", at(76, 53 + i * 78, size=(132, 62)), at(x, 43, size=(w, 62)), name=id)
s.part("phone", "phone", (218, 124), at(170, 144, beside=True), name="Phone")
s.part("rest", "server", at(520, 52, value=(84, 0)), at(76, 268, value=(0, 76)), name="REST")
s.part("graphql", "server", at(520, 192, value=(84, 0)), at(264, 268, value=(0, 76)), name="GraphQL")
s.wire("get", "phone", "rest", shift=-10, bend=360, narrow={"shift": -8, "bend": 206})
s.wire("query", "phone", "graphql", shift=10, bend=360, narrow={"shift": 8, "bend": 206})


def trips(n):
    return f"{n} trip" + ("s" if n > 1 else "")


def screen(*parts):
    return {"filled": {id: 1 for id in parts}, "values": {id: FIELDS[id] for id in parts}}


def rest(say, path, *parts):
    has = screen(*parts)
    has["values"]["rest"] = trips(len(parts)) if len(parts) < 3 else (trips(3), "bad")
    step(say, s.draw(now="get", **has, moves=[go("get", tag=path, round=True, ms=2000)]))


rest("A screen shows one event. With REST, the phone asks for the **event**.", "/events/123", "event")
rest("The event names its venue, so it asks for the **venue** next.", "/venues/7", "event", "venue")
rest("Then the **tickets**. Three trips for one screen.", "/123/tickets", "event", "venue", "tickets")
step(
    "With GraphQL, it sends **one query** that lists the fields it wants.",
    s.draw(now="query", values={"rest": (trips(3), "bad")}, moves=[go("query", tag="POST query")]),
)
full = screen(*FIELDS)
step(
    "One answer fills the whole screen, with nothing extra: **one trip**.",
    s.draw(
        now="query", back="query", filled=full["filled"],
        values=full["values"] | {"rest": (trips(3), "bad"), "graphql": (trips(1), "done")},
        moves=[go("-query", tag="all fields")],
    ),
)

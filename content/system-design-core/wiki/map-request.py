"""The map of the topic: one call goes through a system, and each stop names the parts about it."""

from visuals import at, go, scene, step

s = scene(wide=(680, 288), narrow=(340, 424))
s.part("browser", "browser", at(56, 132, value=(0, 72), badge=(0, -44)), at(50, 50, 0.8, value=(0, 64), badge=(0, -38)), name="Browser")
s.part("lb", "balancer", at(172, 132, value=(0, 72)), at(158, 50, 0.8, value=(0, 64)), name="Load balancer")
s.part("app", "server", at(288, 132, value=(0, 72)), at(266, 50, 0.8, value=(0, 64)), name="Server")
s.part("cache", "cache", at(424, 66, badge=(0, -48)), at(52, 202, 0.8, badge=(66, -36)), name="Cache")
s.part("db", "database", at(424, 200), at(52, 318, 0.8), name="Database")
s.wire("call", "browser", "lb")
s.wire("pick", "lb", "app")
s.wire("ask", "app", "cache", shift=-10, bend=354, narrow={"points": [(295, 44), (335, 44), (335, 146), (52, 146), (52, 170)]})
s.wire("read", "app", "db", shift=10, bend=354, narrow={"points": [(295, 56), (322, 56), (322, 136), (8, 136), (8, 318), (22, 318)]})

# What a stop has to settle, and the part of the topic about it.
TOPICS = {}


def topic(id, name, tag, wide, narrow):
    """A line of words, with room beside it for the part's name once the call gets there."""
    across = len(tag) * 7.8 + 14
    places = [at(x, y, beside=True, value=(value - x + across / 2, 0)) for x, y, value in (wide, narrow)]
    s.part(id, "none", *places, name=name)
    TOPICS[id] = tag


for i, (id, name, tag) in enumerate([("copy", "a copy", "Caching"), ("node", "which node", "Hash ring")]):
    topic(id, name, tag, (464, 54 + i * 28, 561), (88, 192 + i * 28, 185))
ABOUT_DATA = [
    ("tables", "the tables", "Data modeling"),
    ("find", "find a row", "Indexing"),
    ("more", "more data", "Sharding"),
    ("split", "a split", "CAP theorem"),
]
for i, (id, name, tag) in enumerate(ABOUT_DATA):
    topic(id, name, tag, (464, 158 + i * 28, 561), (88, 276 + i * 28, 185))
topic("whole", "the interview", "Interview guide", (2, 264, 132), (2, 404, 132))
TOPICS |= {"browser": "API design", "lb": "Networking", "app": "Estimation"}
assert len(TOPICS) == 10

seen = {}


def stop(say, *reached, **picture):
    seen.update({id: TOPICS[id] for id in reached})
    step(say, s.draw(values=seen, **picture))


stop(
    "The browser sends `GET /events/42`. **API design** decides what that call is.",
    "browser", now="call", moves=[go("call", tag="GET /events/42")],
)
stop(
    "**Networking** carries it, and a load balancer picks a server.",
    "lb", now="pick", moves=[go("pick", tag="GET /events/42")],
)
stop("**Estimation** tells you how many servers like this one you need.", "app", now="app")
stop(
    "The cache has no copy yet. **Consistent hashing** says which node to ask.",
    "copy", "node", now="ask", badges={"cache": ("miss", "bad")}, moves=[go("ask", tag="event 42?")],
)
assert len(ABOUT_DATA) == 4
stop(
    "The **database** has event 42. Four parts are about keeping and finding data.",
    *(id for id, *_ in ABOUT_DATA), now="read", moves=[go("read", tag="event 42?")],
)
stop(
    "The page opens. The **interview guide** shows how to spend your time on all this.",
    "whole", now=["read", "pick", "call"], back=["read", "pick", "call"],
    badges={"browser": ("event 42", "done")}, moves=[go("-read", "-pick", "-call", tag="event 42")],
)

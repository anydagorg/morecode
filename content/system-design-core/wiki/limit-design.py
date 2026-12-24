"""The whole rate limiter, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(690, 330), narrow=(340, 466))
s.part("clients", "phone", (44, 74), (56, 44), name="Clients")
s.part("balancer", "balancer", (184, 74), (170, 44), name="Balancer")
s.part("gates", "shield", (350, 74), (170, 176), name="Gateways", note="check here")
s.part("api", "server", (610, 74), (276, 176), name="Forecast API", note="only what passed")
s.part("team", "person", (44, 236), (56, 376), name="Our team")
s.part("rules", "database", (184, 236), (56, 236), name="Rules", note="read every 10 s")
s.part("counts", "cache", (350, 236), (170, 366), name="Counts", note="4 nodes")
s.part("copies", "cache", (520, 236), (284, 366), name="Copies", note="one for each")
s.wire("in", "clients", "balancer")
s.wire("to", "balancer", "gates")
s.wire("pass", "gates", "api")
s.wire("count", "gates", "counts", leave="bottom", enter="top", narrow={})
s.wire("write", "team", "rules", narrow={"leave": "top", "enter": "bottom"})
s.wire(
    "copy", "rules", "gates", points=[(218, 236), (266, 236), (266, 90), (316, 90)],
    narrow={"points": [(56, 197), (56, 176), (136, 176)]},
)
s.wire("follow", "counts", "copies")
still(
    "The gateway checks, one shared store counts, and rules arrive on their own.",
    column(s.draw(now=["in", "to", "count", "pass"], filled={"counts": 3, "copies": 3})),
)

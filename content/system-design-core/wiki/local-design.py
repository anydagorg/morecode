"""The whole delivery service, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(690, 412), narrow=(340, 460))
s.part("app", "phone", (44, 192), at(170, 40, beside=True), name="App")
s.part("balancer", "balancer", (160, 192), (170, 134), name="Balancer")
s.part("look", "server", (310, 62), (60, 240), name="Look", note="many")
s.part("near", "server", (310, 194), (170, 240), name="Near shops", note="by drive time")
s.part("order", "server", (310, 334), (280, 240), name="Order", note="a few")
s.part("cache", "cache", (470, 62), (60, 380), name="Cache", note="counts")
s.part("copies", "database", (624, 62), (170, 380), name="Copies", note="for misses")
s.part("main", "database", (624, 334), (280, 380), name="West", note="one region")
s.wire("in", "app", "balancer", narrow={})
s.wire("to1", "balancer", "look", points=[(203, 184), (240, 184), (240, 62), (276, 62)], narrow={"points": [(127, 134), (60, 134), (60, 200)]})
s.wire("to2", "balancer", "order", points=[(203, 200), (240, 200), (240, 334), (276, 334)], narrow={"points": [(213, 134), (280, 134), (280, 200)]})
s.wire("near1", "look", "near", points=[(310, 137), (310, 154)], narrow={"points": [(94, 240), (136, 240)]})
s.wire("near2", "order", "near", points=[(310, 294), (310, 271)], narrow={"points": [(246, 240), (204, 240)]})
s.wire("hit", "look", "cache", narrow={})
s.wire("miss", "look", "copies", points=[(310, 22), (310, 8), (624, 8), (624, 23)], narrow={"points": [(80, 318), (80, 330), (170, 330), (170, 341)]})
s.wire("save", "order", "main", narrow={})
s.wire("follow", "main", "copies", points=[(624, 295), (624, 140)], narrow={"points": [(246, 380), (204, 380)]})
still(
    "Looks stop at the cache. Orders go to one main database for each region.",
    column(s.draw(now=["to2", "save", "near2"], filled={"cache": 3})),
)

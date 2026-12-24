"""The whole ride hailing service, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(690, 450), narrow=(340, 474))
s.part("drivers", "phone", (56, 56), (60, 36), name="Drivers")
s.part("gate", "server", (220, 56), (60, 150), name="Connections")
s.part("positions", "cache", (460, 56), (60, 272), name="Positions", note="by city")
s.part("riders", "phone", (56, 236), (280, 36), name="Riders")
s.part("rides", "server", (220, 236), (280, 150), name="Ride server")
s.part("queue", "queue", (350, 236), (280, 272), name="Queue", note="rides, notes")
s.part("match", "server", (490, 236), (170, 272), name="Matchers", note="many")
s.part("holds", "cache", (630, 236), (60, 398), name="Holds", note="10 s")
s.part("db", "database", (350, 370), (280, 398), name="Rides", note="the truth")
s.wire("send", "drivers", "gate", narrow={})
s.wire("write", "gate", "positions", narrow={})
s.wire("ask", "riders", "rides", narrow={})
s.wire("put", "rides", "queue", narrow={})
s.wire("take", "queue", "match", narrow={})
s.wire("near", "match", "positions", points=[(524, 222), (556, 222), (556, 56), (498, 56)], narrow={})
s.wire("offer", "match", "gate", points=[(490, 196), (490, 164), (220, 164), (220, 116)], narrow={"points": [(170, 232), (170, 150), (94, 150)]})
s.wire("hold", "match", "holds", narrow={"points": [(156, 350), (156, 398), (98, 398)]})
s.wire("save", "match", "db", points=[(490, 313), (490, 370), (384, 370)], narrow={"points": [(184, 350), (184, 398), (246, 398)]})
s.wire("new", "rides", "db", points=[(220, 296), (220, 370), (316, 370)], narrow={"points": [(314, 150), (330, 150), (330, 398), (314, 398)]})
still(
    "Positions come and go in memory. A ride is written down at each step.",
    column(s.draw(now=["take", "near", "hold", "offer"], filled={"positions": 3, "holds": 1})),
)

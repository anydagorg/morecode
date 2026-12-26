"""The whole design: the log, a topic, every change kept, and two tables made from the changes."""

from visuals import at, column, scene, still

s = scene(wide=(690, 320), narrow=(340, 470))
s.part("shop", "database", at(56, 54), at(52, 42), name="Shop", note="its log")
s.part("reader", "server", at(200, 54), at(160, 42), name="Reader")
s.part("topic", "queue", at(344, 54), at(272, 42), name="Topic", note="7 days")
s.part("check", "shield", at(130, 226), at(60, 296), name="Nightly check")
s.part("changes", "block", at(562, 54, size=(200, 66)), at(228, 170, size=(180, 62)), name="order_changes")
s.part("now", "block", at(562, 164, size=(200, 66)), at(228, 280, size=(180, 62)), name="orders_now")
s.part("versions", "block", at(562, 274, size=(200, 66)), at(228, 390, size=(180, 62)), name="order_versions")
s.part("desk", "phone", at(344, 190), at(60, 404), name="Readers")
s.wire("follow", "shop", "reader")
s.wire("send", "reader", "topic")
s.wire("load", "topic", "changes", label="5 min", narrow={"points": [(306, 60), (314, 60), (314, 135)], "label_at": (262, 126)})
s.wire("last", "changes", "now", points=[(562, 89), (562, 128)], narrow={"points": [(228, 203), (228, 246)]})
s.wire("each", "changes", "versions", points=[(664, 54), (680, 54), (680, 274), (666, 274)], narrow={"points": [(320, 170), (332, 170), (332, 390), (322, 390)]})
s.wire("read", "now", "desk", points=[(460, 176), (420, 176), (420, 190), (378, 190)], narrow={"points": [(136, 300), (120, 300), (120, 390), (92, 390)]})
s.wire("past", "versions", "desk", points=[(460, 274), (420, 274), (420, 208), (378, 208)], narrow={"points": [(136, 410), (92, 410)]})
s.wire("count", "shop", "check", points=[(56, 134), (56, 220), (96, 220)], narrow={"points": [(52, 124), (52, 258)]})
s.wire("same", "now", "check", points=[(460, 146), (260, 146), (260, 220), (164, 220)], narrow={"points": [(136, 274), (94, 274)]})
still(
    "Every change is kept as it came, and the two tables people read are made from those.",
    column(
        s.draw(
            now=["follow", "send", "load", "last", "each"], filled={"changes": 1},
            values={"changes": "all, by position", "now": "deletes marked", "versions": "every state"},
        )
    ),
)

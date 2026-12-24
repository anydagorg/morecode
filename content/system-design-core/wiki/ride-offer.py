"""One ride offered to one driver at a time: Sana says nothing for 10 seconds, Viktor says yes."""

from visuals import at, go, scene, step

s = scene(wide=(680, 324), narrow=(340, 440))
s.part("clara", "phone", at(56, 70, badge=(0, -48)), at(56, 56, badge=(4, 68)), name="Clara")
s.part("match", "server", at(270, 70, value=(0, 72)), at(170, 176, value=(-98, 0)), name="Server")
s.part("sana", "phone", at(540, 70, badge=(78, 0)), at(66, 340, badge=(0, 72)), name="Sana")
s.part("viktor", "phone", at(540, 226, badge=(78, 0)), at(274, 340, badge=(0, 72)), name="Viktor")
s.part("ride", "database", at(270, 240, value=(0, 72)), at(268, 56, value=(0, 72)), name="Clara's ride")
s.wire("ask", "clara", "match", narrow={"points": [(90, 56), (158, 56), (158, 136)]})
s.wire("save", "match", "ride", points=[(270, 156), (270, 201)], narrow={"points": [(204, 176), (268, 176), (268, 146)]})
s.wire("to_sana", "match", "sana", points=[(304, 62), (515, 62)], narrow={"points": [(158, 234), (158, 262), (66, 262), (66, 301)]})
s.wire("to_viktor", "match", "viktor", points=[(304, 80), (430, 80), (430, 226), (515, 226)], narrow={"points": [(182, 234), (182, 262), (274, 262), (274, 301)]})

step(
    "22:40:00. Clara asks, and the ride is **stored first**, so it can't be forgotten.",
    s.draw(now=["ask", "save"], values={"match": "22:40:00", "ride": ("searching", "now")}, moves=[go("ask", "save", tag="POST /v1/rides", ms=2000)]),
)
step(
    "Sana is the closest. The ride is offered **to her alone**, for 10 seconds.",
    s.draw(now="to_sana", values={"match": "22:40:00", "ride": "offer 1: Sana"}, badges={"sana": "10 s left"}, moves=[go("to_sana", tag="offer 1")]),
)
step(
    "Her phone is in her bag. The 10 seconds run out.",
    s.draw(bad="to_sana", values={"match": "22:40:10", "ride": "offer 1: Sana"}, badges={"sana": ("no answer", "bad")}),
)
step(
    "The offer **moves on to Viktor**, the next on the list. He gets his own 10 s.",
    s.draw(now="to_viktor", values={"match": "22:40:10", "ride": "offer 2: Viktor"}, badges={"viktor": "10 s left"}, moves=[go("to_viktor", tag="offer 2")]),
)
step(
    "Viktor says yes after 5 seconds. The ride is his, and **that is saved**.",
    s.draw(
        now=["to_viktor", "save"], back="to_viktor", values={"match": "22:40:15", "ride": ("Viktor's", "now")}, badges={"viktor": ("yes", "done")},
        moves=[go("-to_viktor", tag="yes", ms=1600), go("save", ms=1600)],
    ),
)
assert 60 // 10 == 6
step(
    "Clara hears after 15 s. **One silent driver costs her 10 seconds, no more.**",
    s.draw(now="ask", back="ask", values={"match": "22:40:15", "ride": "Viktor's"}, badges={"clara": ("4 min away", "done")}, moves=[go("-ask", tag="Viktor, 4 min")]),
)

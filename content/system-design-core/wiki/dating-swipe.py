"""Maya's yes: it goes into the pair's row, comes back as a match, and a push tells Jonas."""

from visuals import at, go, scene, step

s = scene(wide=(680, 270), narrow=(340, 414))
s.part("maya", "phone", at(56, 126, badge=(0, -46)), at(76, 60, badge=(0, -44)), name="Maya")
s.part("api", "server", (270, 126), (76, 204), name="Server")
s.part("row", "block", at(560, 54, size=(180, 62)), at(250, 204, size=(150, 62)), name="Jonas and Maya")
s.part("push", "queue", (440, 200), (76, 350), name="Push service")
s.part("jonas", "phone", at(620, 200, badge=(0, -46)), at(276, 344, badge=(0, -44)), name="Jonas")
s.wire("ask", "maya", "api")
s.wire("save", "api", "row", shift=-10, bend=360, narrow={})
s.wire("send", "api", "push", shift=10, bend=360, narrow={})
s.wire("ring", "push", "jonas", narrow={"points": [(120, 344), (251, 344)]})

later = ["send", "ring"]
step(
    "On Tuesday Jonas said yes. It is in the row, and **nobody was told**.",
    s.draw(values={"row": "yes, –"}),
)
step(
    "On Sunday at 20:14, Maya says yes to Jonas.",
    s.draw(now="ask", values={"row": "yes, –"}, moves=[go("ask", tag="PUT: yes")]),
)
step(
    "The server writes her answer, and **gets both answers back**.",
    s.draw(now="save", filled={"row": 1}, values={"row": "yes, yes"}, moves=[go("save", tag="yes", round=True, ms=2000)]),
)
step(
    "Two yeses are a match, so the reply to Maya says so.",
    s.draw(now="ask", back="ask", filled={"row": 1}, values={"row": "yes, yes"}, badges={"maya": ("match", "done")}, moves=[go("-ask", tag="match")]),
)
step(
    "Jonas's app is closed, so a push tells him. **Now both know.**",
    s.draw(
        now=later, filled={"row": 1}, values={"row": "yes, yes"}, badges={"maya": ("match", "done"), "jonas": ("match", "done")},
        moves=[go("send", "ring", tag="match", ms=2200)],
    ),
)

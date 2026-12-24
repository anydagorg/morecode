"""Mira submits, gets a number at once, and her page asks until the verdict is there."""

from visuals import at, go, scene, step

s = scene(wide=(690, 312), narrow=(340, 472))
s.part("mira", "browser", at(56, 140, badge=(0, -48)), at(70, 62, badge=(0, -40)), name="Mira's page")
s.part("api", "server", at(232, 140, badge=(0, -54)), at(270, 62), name="Server")
s.part("rows", "database", at(430, 56, value=(0, 72)), at(84, 232, value=(0, 72)), name="Submissions")
s.part("line", "queue", at(430, 224, value=(0, 72)), at(270, 232, value=(0, 72)), name="Queue")
s.part("worker", "server", at(630, 140, badge=(0, -54)), at(170, 398, badge=(98, 0)), name="Worker", note="has the box")
s.wire("ask", "mira", "api", narrow={})
s.wire("save", "api", "rows", points=[(266, 126), (330, 126), (330, 56), (396, 56)], narrow={"points": [(256, 121), (256, 148), (84, 148), (84, 193)]})
s.wire("put", "api", "line", points=[(266, 154), (330, 154), (330, 224), (386, 224)], narrow={"points": [(284, 121), (284, 208)]})
s.wire("take", "line", "worker", points=[(474, 224), (540, 224), (540, 154), (596, 154)], narrow={"points": [(270, 318), (270, 342), (190, 342), (190, 358)]})
s.wire("tell", "worker", "rows", points=[(596, 126), (540, 126), (540, 56), (464, 56)], narrow={"points": [(150, 358), (150, 342), (84, 342), (84, 318)]})

step(
    "Mira submits. The server **saves her code** as `s81`.",
    s.draw(now=["ask", "save"], values={"rows": ("s81 queued", "now"), "line": "empty"}, moves=[go("ask", "save", tag="code", ms=2200)]),
)
step(
    "It puts the number `s81` in the **queue**, for whichever worker is free.",
    s.draw(now="put", values={"rows": "s81 queued", "line": ("s81", "now")}, moves=[go("put", tag="s81", ms=1400)]),
)
step(
    "It answers at once. Mira has **no verdict yet**, only the number to ask with.",
    s.draw(now="ask", back="ask", values={"rows": "s81 queued", "line": "s81"}, badges={"mira": "s81, queued"}, moves=[go("-ask", tag="202, s81", ms=1400)]),
)
step(
    "A free worker **takes** `s81` and runs the code in a box.",
    s.draw(now="take", values={"rows": "s81 running", "line": "empty"}, badges={"mira": "s81, queued", "worker": "running s81"}, moves=[go("take", tag="s81", ms=1400)]),
)
step(
    "Her page asks **once a second**. The server only has to read one row.",
    s.draw(now=["ask", "save"], values={"rows": "s81 running", "line": "empty"}, badges={"mira": "running", "worker": "running s81"}, moves=[go("ask", "save", tag="s81?", round=True, ms=2600)]),
)
step(
    "The worker writes the verdict, and the next ask finds it. **No call had to wait.**",
    s.draw(
        now=["tell", "ask"], back="ask", values={"rows": ("s81 accepted", "done"), "line": "empty"}, badges={"mira": ("accepted", "done")},
        moves=[go("tell", tag="40 of 40", ms=1600)],
    ),
)

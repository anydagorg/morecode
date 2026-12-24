"""Omar scans the poster: the code, its row, the redirect, and the museum's page."""

from visuals import at, go, scene, step

s = scene(wide=(680, 270), narrow=(340, 400))
s.part("omar", "phone", at(70, 74, badge=(66, -40)), at(76, 60, badge=(0, -44)), name="Omar")
s.part("api", "server", (330, 74), (264, 60), name="Server")
s.part("links", "database", at(570, 74, value=(0, 72)), at(264, 250, value=(0, 72)), name="Links")
s.part("museum", "browser", at(330, 206), at(76, 250), name="museum.example")
s.wire("ask", "omar", "api")
s.wire("find", "api", "links")
s.wire("visit", "omar", "museum", points=[(70, 134), (70, 206), (284, 206)], narrow={})

row = {"links": "15G4DT"}
step(
    "Omar scans the poster, and his phone asks for `15G4DT`.",
    s.draw(now="ask", hidden="visit", values=row, moves=[go("ask", tag="GET /15G4DT")]),
)
step(
    "The server **looks up the code**, one row by its key.",
    s.draw(now="find", hidden="visit", values={"links": ("15G4DT", "now")}, moves=[go("find", tag="15G4DT?", round=True, ms=1800)]),
)
step(
    "It sends back `302 Found` and the museum's address.",
    s.draw(now="ask", back="ask", hidden="visit", values=row, moves=[go("-ask", tag="302 Found")]),
)
step(
    "The phone goes there **by itself**. The page never passes through us.",
    s.draw(now="visit", values=row, badges={"omar": ("open", "done")}, moves=[go("visit", tag="GET", round=True, ms=2200)]),
)

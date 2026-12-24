"""Ines taps an ad: the click goes into the log, and only then comes the redirect."""

from visuals import at, go, scene, step

s = scene(wide=(680, 280), narrow=(340, 404))
s.part("ines", "phone", at(60, 74, badge=(62, -44)), at(70, 60, badge=(0, -46)), name="Ines")
s.part("api", "server", (240, 74), (264, 60), name="Click server")
s.part("log", "queue", at(430, 74, value=(0, 72)), at(264, 186, value=(0, 72)), name="Log")
s.part("counter", "server", at(610, 74), at(264, 340), name="Counter")
s.part("shop", "browser", at(240, 214), at(70, 214), name="pedal.example")
s.wire("ask", "ines", "api")
s.wire("save", "api", "log")
s.wire("read", "log", "counter", narrow={"points": [(264, 272), (264, 300)]})
s.wire("visit", "ines", "shop", points=[(60, 134), (60, 214), (198, 214)], narrow={})

hide = ["visit", "read"]
step(
    "Ines taps the bike shop's ad. This one showing of the ad is **view 81**.",
    s.draw(now="ask", hidden=hide, moves=[go("ask", tag="GET /go/81")]),
)
step(
    "The server **writes the click down first**, with its time: 14:05:12.",
    s.draw(now="save", hidden=hide, moves=[go("save", tag="view 81")]),
)
step(
    "The log answers once the click is on three machines, a few ms later.",
    s.draw(now="save", back="save", hidden=hide, values={"log": ("3 copies", "done")}, moves=[go("-save", tag="saved")]),
)
step(
    "Only then the server answers `302`, with the address of the shop.",
    s.draw(now="ask", back="ask", hidden=hide, values={"log": "3 copies"}, moves=[go("-ask", tag="302 Found")]),
)
step(
    "Ines is in the shop, and **counting starts now**. Nobody waits for it.",
    s.draw(
        now=["visit", "read"], values={"log": "3 copies"}, badges={"ines": ("open", "done")},
        moves=[go("visit", tag="GET", ms=1800), go("read", tag="view 81", ms=1800)],
    ),
)

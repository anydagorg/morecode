"""Who may talk first: the server with SSE, both sides with WebSocket, two browsers with WebRTC."""

from visuals import at, go, scene, step

s = scene(wide=(680, 262), narrow=(340, 340))
s.part("ana", "browser", at(90, 190, badge=(250, 44)), at(60, 258, badge=(110, 44)), name="Ana")
s.part("server", "server", at(340, 44, badge=(0, 76)), at(170, 44, badge=(0, 76)), name="Server")
s.part("ben", "browser", (590, 190), (280, 258), name="Ben")
s.wire("up", "ana", "server", points=[(76, 156), (76, 32), (306, 32)], narrow={"points": [(46, 224), (46, 32), (136, 32)]})
s.wire("down", "server", "ana", points=[(306, 56), (104, 56), (104, 156)], narrow={"points": [(136, 56), (74, 56), (74, 224)]})
s.wire("meet", "ben", "server", points=[(590, 156), (590, 44), (374, 44)], narrow={"points": [(280, 224), (280, 44), (204, 44)]})
s.wire("there", "ana", "ben", points=[(134, 180), (546, 180)], narrow={"points": [(104, 248), (236, 248)]})
s.wire("back", "ben", "ana", points=[(546, 204), (134, 204)], narrow={"points": [(236, 272), (104, 272)]})
direct = ["there", "back"]

step(
    "**SSE**: Ana asks once, with a plain HTTP request.",
    s.draw(now="up", badges={"server": "SSE"}, hidden=["down", "meet", *direct], moves=[go("up", tag="GET /stream")]),
)
step(
    "The server **keeps talking** in that one response. Ana only listens.",
    s.draw(
        now="down", badges={"server": "SSE"}, hidden=["up", "meet", *direct],
        moves=[go("down", ms=1100), go("down", ms=1900), go("down", ms=2700, tag="data: {...}")],
    ),
)
step(
    "**WebSocket**: one upgrade, then **both** talk whenever they want.",
    s.draw(
        now=["up", "down"], badges={"server": "WebSocket"}, hidden=["meet", *direct],
        moves=[go("up", ms=1700), go("down", ms=1700), go("up", ms=2600), go("down", ms=2600)],
    ),
)
step(
    "**WebRTC**: Ana and Ben first find each other through a server.",
    s.draw(now=["up", "meet"], badges={"server": "signaling"}, hidden=["down", *direct], moves=[go("up"), go("meet")]),
)
step(
    "Then they talk **directly**, over UDP. Keep this one for calls.",
    s.draw(
        now=direct, badges={"ana": "WebRTC"}, hidden=["up", "down", "meet"],
        moves=[go("there", tag="video", ms=2000), go("back", ms=2000)],
    ),
)

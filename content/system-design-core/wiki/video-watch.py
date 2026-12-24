"""Jonas presses play: one question to us, then the list and the segments from the CDN."""

from visuals import at, go, scene, step

s = scene(wide=(680, 312), narrow=(340, 460))
s.part("jonas", "phone", at(60, 146, badge=(0, -50)), at(170, 46, badge=(0, 76)), name="Jonas")
s.part("api", "server", (330, 60), (70, 196), name="Server")
s.part("videos", "database", at(580, 60, value=(0, 72)), at(70, 354, value=(0, 72)), name="Videos")
s.part("cdn", "cdn", at(330, 218, value=(0, 72)), at(264, 196, value=(0, 72)), name="CDN")
s.part("store", "block", at(580, 218, size=(150, 60)), at(264, 372, size=(140, 60)), name="Storage")
s.wire("ask", "jonas", "api", points=[(85, 134), (190, 134), (190, 60), (296, 60)], narrow={"points": [(145, 46), (70, 46), (70, 156)]})
s.wire("find", "api", "videos", narrow={})
s.wire("get", "jonas", "cdn", points=[(85, 158), (190, 158), (190, 218), (294, 218)], narrow={"points": [(195, 46), (264, 46), (264, 160)]})
s.wire("fill", "store", "cdn", points=[(497, 218), (366, 218)], narrow={"points": [(264, 334), (264, 288)]})

row = {"videos": "v31, ready", "store": "all segments"}
full = {"filled": {"store": 1}}
step(
    "Jonas opens the film on a train. The app asks our server for `v31`.",
    s.draw(now=["ask", "find"], values=row | {"cdn": "list, segments"}, moves=[go("ask", "find", tag="v31?", ms=2200)], **full),
)
step(
    "The answer is a title and **the address of a list**. No video yet.",
    s.draw(now="ask", back="ask", values=row | {"cdn": "list, segments"}, moves=[go("-ask", tag="list address")], **full),
)
step(
    "The app reads the list from the CDN: three sizes, 100 segments each.",
    s.draw(now="get", back="get", values=row | {"cdn": "list, segments"}, moves=[go("-get", tag="the list", ms=1800)], **full),
)
step(
    "It takes segment 1 and starts to play. **The other 594 seconds can wait.**",
    s.draw(now="get", back="get", values=row | {"cdn": "list, segments"}, badges={"jonas": ("playing", "done")}, moves=[go("-get", tag="segment 1", ms=1800)], **full),
)
assert 600 - 6 == 594
step(
    "The next ones come the same way. **Our server is not asked again.**",
    s.draw(now="get", back="get", values=row | {"cdn": "list, segments"}, badges={"jonas": ("playing", "done")}, moves=[go("-get", tag="segment 2", ms=1800)], **full),
)

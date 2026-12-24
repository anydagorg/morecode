"""The whole click counter, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(690, 324), narrow=(340, 412))
s.part("clicks", "phone", (44, 64), (54, 40), name="Clicks")
s.part("take", "server", (180, 64), (168, 40), name="Click servers", note="redirect")
s.part("log", "queue", (340, 64), (284, 40), name="Log", note="30 parts")
s.part("counters", "server", (500, 64), (168, 180), name="Counters", note="10 of them")
s.part("counts", "database", (636, 136), (168, 320), name="Counts", note="3 sizes")
s.part("raw", "file", (340, 208), (284, 180), name="Raw clicks", note="every hour")
s.part("recount", "server", (500, 208), (284, 320), name="Recount", note="every night")
s.part("advertiser", "browser", (44, 208), (54, 180), name="Advertiser")
s.part("chart", "server", (180, 208), (54, 320), name="Chart servers", note="a few")
s.wire("in", "clicks", "take", narrow={})
s.wire("save", "take", "log", narrow={})
s.wire("read", "log", "counters", narrow={"points": [(276, 114), (276, 128), (168, 128), (168, 140)]})
s.wire("write", "counters", "counts", points=[(534, 64), (568, 64), (568, 126), (602, 126)], narrow={})
s.wire("copy", "log", "raw", narrow={"points": [(292, 114), (292, 144)]})
s.wire("again", "raw", "recount", narrow={})
s.wire("fix", "recount", "counts", points=[(534, 208), (568, 208), (568, 146), (602, 146)], narrow={})
s.wire("look", "advertiser", "chart", narrow={})
s.wire("ask", "chart", "counts", points=[(180, 283), (180, 306), (636, 306), (636, 211)], narrow={})
still(
    "The counters are quick, and the recount is right. Both write the same counts.",
    column(s.draw(now=["in", "save", "read", "write"])),
)
